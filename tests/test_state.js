/* Unit test skutečného aplikačního skriptu v Node VM.
 * DOM a vykreslování jsou nahrazené malou testovací atrapou. Tento test
 * neověřuje rozvržení, skutečný browser, Pointer Events ani Fullscreen API.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const source = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const nodes = new Map(), listeners = new Map();
let clock = 1000;
let pads = [];
const metrics = {canvasRedraws:0, scoreboardWrites:0};
const context2d = new Proxy({}, {get: (target, prop) => {
  if (prop in target) return target[prop];
  if (prop === 'clearRect') return () => {metrics.canvasRedraws++;};
  if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({addColorStop(){}});
  return () => {};
}, set:(target,prop,value)=>{target[prop]=value;return true;}});
class Element {
  constructor(id='', tag='div', classes='') {
    this.id=id;this.tagName=tag.toUpperCase();this.value='';this.textContent='';this.dataset={};this.attrs={};
    this.parentNode=null;this.nextSibling=null;this.offsetWidth=1100;this.offsetHeight=680;this.offsetTop=0;this.offsetLeft=0;
    this.style={setProperty(){},removeProperty(){}};this.listeners={};
    const c=new Set(classes.split(/\s+/).filter(Boolean));
    this.classList={contains:k=>c.has(k),add:(...ks)=>ks.forEach(k=>c.add(k)),remove:(...ks)=>ks.forEach(k=>c.delete(k)),toggle:(k,force)=>{const on=force===undefined?!c.has(k):force;if(on)c.add(k);else c.delete(k);return on;}};
  }
  set innerHTML(value) {
    if(this.id==='scoreboard')metrics.scoreboardWrites++;
    this._html=value;
    for (const match of value.matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/g)) {
      const attrs=match[2], id=attrs.match(/\bid="([^"]+)"/)?.[1];
      if(id) nodes.set('#'+id,new Element(id,match[1],attrs.match(/class="([^"]*)"/)?.[1]||''));
      const data=attrs.match(/data-(workshop-(?:mode|scenario|action))="([^"]+)"/);
      if(data){const el=new Element('',match[1]);el.dataset[data[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=data[2];nodes.set(`[data-${data[1]}="${data[2]}"]`,el);}
    }
  }
  get innerHTML(){return this._html||'';}
  setAttribute(k,v){this.attrs[k]=String(v);}
  getAttribute(k){return this.attrs[k]??null;}
  removeAttribute(k){delete this.attrs[k];}
  addEventListener(k,fn){(this.listeners[k]??=[]).push(fn);}
  click(){for(const fn of this.listeners.click||[])fn({target:this,preventDefault(){}});}
  focus(){document.activeElement=this;}
  scrollIntoView(){}
  matches(selector){
    return selector.split(',').some(part=>{
      const s=part.trim();
      if(s.startsWith('#'))return this.id===s.slice(1);
      const m=s.match(/^([a-z][a-z0-9]*)?(?:\[([a-z-]+)(?:=["']?([^\]"']+)["']?)?\])?$/i);
      if(!m)return false;
      if(m[1]&&this.tagName!==m[1].toUpperCase())return false;
      if(!m[2])return Boolean(m[1]);
      if(m[2]==='open')return this.open===true;
      const value=this.getAttribute(m[2]);
      return m[3]===undefined?value!==null:value===m[3];
    });
  }
  closest(selector){for(let node=this;node;node=node.parentNode)if(node.matches(selector))return node;return null;}
  contains(other){for(let node=other;node;node=node.parentNode)if(node===this)return true;return false;}
  getContext(){return context2d;}
  getBoundingClientRect(){return {x:0,y:0,top:0,left:0,right:1100,bottom:680,width:1100,height:680};}
  appendChild(el){el.parentNode=this;}
  insertBefore(el){el.parentNode=this;}
  showModal(){this.open=true;}
  close(){this.open=false;}
  hasPointerCapture(){return false;}
  setPointerCapture(){}
  releasePointerCapture(){}
}
for(const match of html.slice(0,html.indexOf('<script>')).matchAll(/<([a-z][a-z0-9]*)\b([^>]*\bid="([^"]+)"[^>]*)>/g)) {
  nodes.set('#'+match[3],new Element(match[3],match[1],match[2].match(/class="([^"]*)"/)?.[1]||''));
}
const document={
  body:new Element('body'),documentElement:new Element('html'),fullscreenElement:null,fullscreenEnabled:false,hidden:false,
  querySelector(selector){const n=nodes.get(selector);if(!n)throw new Error('Neznámý selektor v testovací atrapě: '+selector);return n;},
  addEventListener(k,fn){(listeners.get('document:'+k)||listeners.set('document:'+k,[]).get('document:'+k)).push(fn);}
};
nodes.get('#gameFrame').parentNode=new Element('arena','section','play-area');
nodes.get('#humanCount').value='1';nodes.get('#difficultySelect').value='easy';
const sandbox={document,Element,Math,Number,String,Boolean,Object,Array,Set,Map,JSON,console,
  navigator:{maxTouchPoints:0,userAgent:'Unit test',getGamepads:()=>pads},
  performance:{now:()=>clock},innerWidth:1360,innerHeight:980,scrollY:0,
  matchMedia:()=>({matches:false}),requestAnimationFrame(){},scrollTo(){},print(){},
  addEventListener(k,fn){(listeners.get('window:'+k)||listeners.set('window:'+k,[]).get('window:'+k)).push(fn);}
};
sandbox.window=sandbox;
vm.createContext(sandbox);vm.runInContext(source,sandbox);
const run=code=>vm.runInContext(code,sandbox);
const el=id=>nodes.get('#'+id);
const click=id=>el(id).click();
function action(name){for(const fn of el('workshopContent').listeners.click)fn({target:nodes.get(`[data-workshop-action="${name}"]`)});}
function choose(kind,value){for(const fn of el('workshopContent').listeners.click)fn({target:nodes.get(`[data-workshop-${kind}="${value}"]`)});}
function tick(ms=17){clock+=ms;run(`loop(${clock})`);}
function dispatchKey(type,code,target=el('gameCanvas'),extra={}){
  const event={target,code,repeat:false,ctrlKey:false,altKey:false,metaKey:false,isComposing:false,prevented:false,
    preventDefault(){this.prevented=true;},stopPropagation(){},...extra};
  for(const handler of listeners.get('window:'+type)||[])handler(event);
  return event;
}
function mockPad(index,{x=0,y=0,action=false}={}){return {index,connected:true,axes:[x,y],buttons:Array.from({length:8},(_,i)=>({pressed:i===0&&action}))};}
function begin(){if(run('game.phase')==='tutorial')click('skipTutorialButton');run('game.countdown=.01');tick();assert.equal(run('game.phase'),'playing');assert.equal(run('game.remaining'),90);}
async function finish(){run('game.remaining=.001');tick(35);await Promise.resolve();await Promise.resolve();assert.equal(run('started'),false);}
const checks=[];
async function auditRegressions(){
  // Nehybný průvodce nesmí na pozadí stále malovat neviditelnou arénu.
  await run("switchExperience('workshop')");
  let draws=metrics.canvasRedraws,writes=metrics.scoreboardWrites;
  for(let i=0;i<60;i++)tick(17);
  assert.equal(metrics.canvasRedraws,draws,'Úvod dílny zbytečně překresluje skrytý canvas');
  assert.equal(metrics.scoreboardWrites,writes,'Úvod dílny zbytečně přestavuje skryté skóre');
  run("workshopState.stage='story';renderWorkshop(false)");
  draws=metrics.canvasRedraws;writes=metrics.scoreboardWrites;
  for(let i=0;i<20;i++)tick(17);
  assert.equal(metrics.canvasRedraws,draws,'Tvoření na papíře zbytečně překresluje canvas');
  assert.equal(metrics.scoreboardWrites,writes);
  checks.push('Úvod a tvorba nevyvolávají překreslení skryté arény ani přestavbu jejího skóre');

  // List musí fungovat i po odložení zařízení, v obou jazykových variantách.
  await run("switchExperience('workshop')");
  const taskCases=[
    ['perspectives','family','vyprávějte za dvě různé postavy','Jak by stejnou chvíli popsaly'],
    ['perspectives','solo','vyprávěj za dvě různé postavy','Jak by stejnou chvíli popsaly'],
    ['ending','family','Pomoc si vymýšlíte pro příběh','Co kdyby si postavy pomohly'],
    ['ending','solo','Pomoc si vymýšlíš pro příběh','Co kdyby si postavy pomohly'],
    ['mood','family','jednou jako komedii a podruhé napínavě','Co udělá hlas, tempo a pauza'],
    ['mood','solo','jednou jako komedii a podruhé napínavě','Co udělá hlas, tempo a pauza']
  ];
  for(const [scenario,mode,task,question] of taskCases){
    choose('scenario',scenario);choose('mode',mode);
    assert.ok(el('printTask').textContent.includes(task),`Tisku chybí zadání ${scenario}/${mode}`);
    assert.ok(el('printQuestion').textContent.includes(question),`Tisku chybí otázka ${scenario}/${mode}`);
  }
  checks.push('Pracovní list obsahuje konkrétní zadání a otázku všech tří výzev pro rodinu i jednotlivce');

  const movement=JSON.parse(run(`JSON.stringify((()=>{
    function probe(x,y){const g=createGame(),p=g.players[0];for(let i=0;i<12;i++)movePlayer(g,p,{x,y,action:false},1/60);return Math.hypot(p.vx,p.vy);}
    const noise=gamepadInput({axes:[.02,0],buttons:[]});
    return {full:probe(1,0),gentle:probe(.2,0),diagonal:probe(1,1),noise:probe(noise.x,noise.y)};
  })())`));
  assert.ok(movement.gentle>0&&movement.gentle<movement.full*.5,'Jemné vychýlení musí být pomalejší než plný směr');
  assert.ok(movement.diagonal<=movement.full*1.01,'Diagonální vstup nesmí přidat rychlost');
  assert.equal(movement.noise,0,'Malý šum vstupu nesmí rozhýbat postavu');
  checks.push('Jemný analogový pohyb je pomalejší, diagonála nepřidává rychlost a šum pod prahem nehýbe postavou');

  const collision=JSON.parse(run(`JSON.stringify((()=>{
    const a=createPlayer(0,2),b=createPlayer(1,2);a.x=b.x=550;a.y=b.y=340;
    circleCollision(a,b);return {distance:distance(a,b),radii:a.r+b.r,values:[a.x,a.y,a.vx,a.vy,b.x,b.y,b.vx,b.vy]};
  })())`));
  assert.ok(collision.distance>=collision.radii-.001,'Postavy přesně ve stejném bodě musí být oddělené');
  assert.ok(collision.values.every(Number.isFinite));
  checks.push('Kolize postav v úplně stejném bodě je oddělí bez NaN nebo nekonečných rychlostí');

  await run("switchExperience('free')");
  // Kontrola skutečné registrace událostí; pohyb nevkládáme přímo do keys.
  pads=[];el('humanCount').value='1';click('startButton');begin();
  const startX=run('game.players[0].x');
  dispatchKey('keydown','ArrowRight');for(let i=0;i<8;i++)tick();
  dispatchKey('keyup','ArrowRight',el('humanCount'));
  assert.ok(run('game.players[0].x')>startX);
  assert.equal(run("keys.has('ArrowRight')"),false,'Uvolnění klávesy po změně focusu musí vyčistit vstup');
  for(const target of [el('humanCount'),el('pauseButton')]){
    for(const code of ['Space','ArrowRight']){
      assert.equal(dispatchKey('keydown',code,target).prevented,false,'Formulář nebo tlačítko musí zachovat vlastní klávesy');
      assert.equal(run(`keys.has('${code}')`),false);
    }
  }
  const child=new Element('inside-button','span');child.parentNode=el('pauseButton');
  assert.equal(run('isTextField')(child),true,'Klávesnice musí respektovat i potomka tlačítka');
  const editor=new Element('editor');editor.setAttribute('contenteditable','true');
  assert.equal(run('isTextField')(editor),true);
  checks.push('Skutečné keydown/keyup ovládají arénu a respektují select, tlačítko, jeho potomka i textový editor');

  click('pauseButton');assert.equal(run('paused'),true);
  assert.equal(dispatchKey('keydown','Escape',el('pauseButton')).prevented,true);
  assert.equal(run('paused'),false,'Escape musí obnovit hru i po kliknutí na tlačítko Pauza');
  assert.equal(dispatchKey('keydown','Escape',el('humanCount')).prevented,false);
  assert.equal(run('paused'),false,'Escape ve selectu nesmí měnit stav hry');
  click('workshopTab');assert.equal(el('switchDialog').open,true);assert.equal(run('paused'),true);
  assert.equal(dispatchKey('keydown','Escape',el('cancelSwitch')).prevented,false);
  assert.equal(run('paused'),true,'Herní Escape nesmí obejít otevřený potvrzovací dialog');
  click('cancelSwitch');assert.equal(run('paused'),false);
  checks.push('Escape obnoví pauzu z tlačítka, ale nepřebírá ovládání selectu ani otevřeného dialogu');

  click('helpButton');assert.equal(run('game.phase'),'tutorial');
  run('game.players[0].charges=1;game.players[0].x=tutorialStart.x+60;progressTutorial()');
  assert.equal(run('tutorialStage'),1);
  run('game.players[0].charge=.5;game.players[0].actionWasDown=true;game.players[0].attached=-1;game.players[0].cooldown=0;progressTutorial()');
  assert.equal(run('tutorialStage'),2);
  assert.equal(run('game.phase'),'tutorial','Dřívější výstřel nesmí dokončit nový krok nabití');
  run('progressTutorial()');assert.equal(run('game.phase'),'tutorial');
  run('movePlayer(game,game.players[0],{x:0,y:0,action:false},1/60);progressTutorial()');
  assert.equal(run('game.phase'),'countdown');
  click('helpButton');el('skipTutorialButton').focus();click('skipTutorialButton');
  assert.equal(document.activeElement,el('gameCanvas'),'Přeskočení nácviku musí vrátit ovládání do arény');
  checks.push('Nácvik čeká na nový výstřel po nabití a jeho přeskočení vrací zaměření do arény');

  // Požadavek na více lidí bez zařízení nesmí vytvořit neovladatelné postavy.
  for(const available of [0,1,2,3]){
    pads=Array.from({length:available},(_,i)=>mockPad(i));
    el('humanCount').value='4';click('startButton');begin();
    assert.equal(run('game.players.filter(p=>p.human).length'),1+available);
    const assigned=JSON.parse(run('JSON.stringify(Object.values(padSlots).filter(v=>v!==null))'));
    assert.equal(new Set(assigned).size,assigned.length,'Gamepad musí ovládat jen jednu postavu');
  }
  checks.push('Počet lidských hráčů odpovídá 0–3 dostupným gamepadům; chybějící místa jsou boti bez sdílení ovladače');

  pads=[mockPad(0),mockPad(1),mockPad(2)];el('humanCount').value='4';click('startButton');begin();tick();
  run('game.players.forEach(p=>{p.charge=.8;p.actionWasDown=true;p.attached=0;p.charges=0;p.cooldown=0})');
  click('pauseButton');
  assert.equal(run('game.players.every(p=>p.charge===0&&!p.actionWasDown&&p.attached===-1)'),true,'Pauza musí zrušit nabití všech hráčů');
  click('resumeButton');tick();
  assert.equal(run('game.players.every(p=>p.charges===0)'),true,'Po obnovení nesmí vzniknout samovolný výstřel');
  checks.push('Pauza zruší nabití všech čtyř hráčů a návrat nevytvoří samovolný výstřel');

  pads=[mockPad(0)];el('humanCount').value='2';click('startButton');begin();tick();
  pads[0]=mockPad(0,{action:true});for(let i=0;i<38;i++)tick();
  assert.ok(run('game.players[1].charge')>.4);
  const launchesBeforeDisconnect=run('game.players[1].charges');
  pads[0]=null;for(const fn of listeners.get('window:gamepaddisconnected')||[])fn();tick();
  assert.equal(run('game.players[1].charges'),launchesBeforeDisconnect,'Odpojení gamepadu nesmí vystřelit uloženou sílu');
  assert.ok(run('controlLabel(game.players[1])').includes('ODPOJENO'));
  pads[0]=mockPad(0,{x:1});for(const fn of listeners.get('window:gamepadconnected')||[])fn();
  assert.equal(run('pollInputs()[1].x'),1);
  assert.equal(run('controlLabel(game.players[1])'),'OVLADAČ');
  assert.equal(run('game.players[1].charges'),launchesBeforeDisconnect);
  checks.push('Odpojení nabitého gamepadu nevystřelí; znovupřipojený ovladač převezme původní postavu');

  // Jeden gamepad může ovládat i P1: puštění A v neutrálu je platný výstřel.
  pads=[mockPad(0)];el('humanCount').value='1';click('startButton');begin();tick();
  pads[0]=mockPad(0,{action:true});for(let i=0;i<38;i++)tick();
  const launchesBeforeRelease=run('game.players[0].charges');
  pads[0]=mockPad(0);tick();
  assert.equal(run('game.players[0].charges'),launchesBeforeRelease+1,'Neutrální gamepad po uvolnění A musí dokončit výstřel P1');
  checks.push('P1 s gamepadem správně vystřelí po puštění A i bez pohybu páčky');

  pads=[];await run("switchExperience('free')");click('startButton');begin();
  draws=metrics.canvasRedraws;tick();assert.ok(metrics.canvasRedraws>draws,'Viditelná aktivní aréna se musí vykreslovat');
  run('renderHUD()');writes=metrics.scoreboardWrites;
  run('renderHUD();renderHUD()');assert.equal(metrics.scoreboardWrites,writes,'Stejné skóre nesmí znovu přestavět DOM');
  run('game.players[0].score=7;renderHUD()');assert.equal(metrics.scoreboardWrites,writes+1);
  assert.ok(el('scoreboard').innerHTML.includes('7'));
  checks.push('Aktivní aréna se vykresluje; nezměněné skóre nepřepisuje DOM a skutečná změna bodů se zobrazí');

  // Opožděné ukončení fullscreen ze starého kola nesmí přepsat novou aktivitu.
  await run("switchExperience('workshop')");action('briefing');action('round');begin();
  run("game.phase='ended';game.remaining=0");
  const resolvers=[];
  document.fullscreenElement=el('gameFrame');
  document.exitFullscreen=()=>new Promise(resolve=>resolvers.push(resolve));
  const finishing=run('finishWorkshopRound()');
  assert.equal(resolvers.length,1);
  const switching=run("switchExperience('free')");
  assert.equal(resolvers.length,2);
  document.fullscreenElement=null;resolvers[1]();await switching;
  resolvers[0]();await finishing;
  assert.equal(run('experience'),'free');
  assert.equal(run('workshopState.stage'),'setup','Pozdní dokončení nesmí přepsat novou aktivitu na swap');
  assert.equal(run('workshopState.results.length'),0);
  assert.equal(el('gameLayout').classList.contains('hidden'),false);
  document.exitFullscreen=async()=>{document.fullscreenElement=null;};
  checks.push('Opožděný konec starého kola nepřepíše nově zvolenou volnou hru ani její stav');

  el('difficultySelect').value='hard';
  for(const fn of listeners.get('window:pageshow')||[])fn();
  assert.equal(run('game.difficulty'),'hard');
  assert.ok(el('difficultyDescription').textContent.startsWith('Těžká:'));
  click('startButton');begin();
  el('difficultySelect').value='easy';
  for(const fn of listeners.get('window:pageshow')||[])fn();
  assert.equal(run('game.difficulty'),'hard','Obnova formuláře nesmí samovolně změnit obtížnost rozehrané hry');
  assert.equal(el('difficultySelect').value,'hard');
  assert.ok(el('difficultyDescription').textContent.startsWith('Těžká:'));
  checks.push('Obnovený select a popis obtížnosti jsou konzistentní; pageshow nemění obtížnost rozehraného kola');
}
async function main(){
  assert.equal(run('experience'),'workshop');assert.equal(run('workshopState.stage'),'setup');
  assert.equal(el('gameLayout').classList.contains('hidden'),true);
  assert.equal(run('WORKSHOP_SCENARIOS.length'),3);
  checks.push('Výchozí dílna má tři scénáře a skrytou arénu');
  run('startFromControl()');assert.equal(run('started'),false);
  checks.push('Start starým ovládáním nemůže přeskočit zadání');

  action('briefing');action('round');begin();
  assert.equal(run('game.players.filter(p=>p.human).length'),1);
  const x=run('game.players[0].x');run("keys.add('ArrowRight')");for(let i=0;i<15;i++)tick();run('keys.clear()');
  assert.ok(run('game.players[0].x')>x);
  checks.push('První kolo běží 90 sekund s jedním člověkem a původní pohybovou fyzikou');
  run("keys.add('Space')");for(let i=0;i<42;i++)tick();run('keys.clear()');tick();
  assert.ok(run('game.players[0].charges')>=1);
  checks.push('Zachované nabíjení a výstřel v herní logice');

  for(const fn of listeners.get('window:blur'))fn();assert.equal(run('paused'),true);
  const remaining=run('game.remaining');for(let i=0;i<10;i++)tick();assert.equal(run('game.remaining'),remaining);
  click('resumeButton');assert.equal(run('paused'),false);
  checks.push('Obsluha blur pozastaví čas a pokračování jej obnoví');
  click('startButton');begin();assert.equal(run('workshopState.round'),1);
  checks.push('Restart opakuje aktuální kolo bez posunu průvodce');
  assert.equal(run('workshopState.results.length'),0);
  run('game.players.forEach((p,i)=>p.score=[5,5,2,0][i]);renderHUD()');
  const hud=el('scoreboard').innerHTML;
  assert.equal((hud.match(/class="player-stat\b/g)||[]).length,4);
  for(const label of JSON.parse(run('JSON.stringify(game.players.map(playerLabel))')))assert.ok(hud.includes(label));
  const ranks=JSON.parse(run('JSON.stringify(rankedPlayers(game.players).map(p=>p.rank))'));
  assert.deepEqual(ranks,[1,1,3,4]);
  assert.deepEqual(JSON.parse(run('JSON.stringify(game.players.map(p=>p.id))')),[0,1,2,3]);
  assert.deepEqual(JSON.parse(run('JSON.stringify(rankedPlayers(game.players.map(p=>({...p,score:0}))).map(p=>p.rank))')),[1,1,1,1]);
  checks.push('Živé skóre má čtyři stabilní identity; remízy mají pořadí 1,1,3,4 a 1,1,1,1 bez přeuspořádání hráčů');
  await finish();assert.equal(run('workshopState.stage'),'swap');
  assert.ok(el('workshopContent').innerHTML.includes('Teď si vyměňte role'));
  checks.push('První konec kola vede k výměně rolí');
  assert.equal(run('workshopState.results.length'),1);
  assert.equal(run('workshopState.results[0].round'),1);
  assert.deepEqual(JSON.parse(run('JSON.stringify(workshopState.results[0].players.map(p=>p.score))')),[5,5,2,0]);
  const firstResult=run('JSON.stringify(workshopState.results[0])');
  click('freePlayTab');assert.equal(el('switchDialog').open,true);click('cancelSwitch');
  assert.equal(run('experience'),'workshop');
  assert.equal(run('JSON.stringify(workshopState.results[0])'),firstResult);
  run('game.players[0].score=999;renderWorkshop(false)');
  assert.equal(run('JSON.stringify(workshopState.results[0])'),firstResult);
  assert.ok(!el('workshopContent').innerHTML.includes('999'));
  checks.push('Výsledek prvního kola je samostatná kopie; změna živých hráčů ani zrušené přepnutí jej nezmění');
  action('round2');begin();assert.equal(run('workshopState.round'),2);
  assert.equal(run('game.players.every(p=>p.score===0)'),true);
  run('game.players[0].score=8');click('startButton');begin();
  assert.equal(run('workshopState.round'),2);
  assert.equal(run('game.players.every(p=>p.score===0)'),true);
  assert.equal(run('workshopState.results.length'),1);
  assert.equal(run('JSON.stringify(workshopState.results[0])'),firstResult);
  checks.push('Druhé kolo i jeho restart začínají od nuly a zachovávají pouze hotové první kolo');
  run('game.players.forEach((p,i)=>p.score=[1,4,4,2][i]);renderHUD()');
  await finish();assert.equal(run('workshopState.stage'),'reflect');
  assert.equal(run('workshopState.results.length'),2);
  assert.equal(run('workshopState.results[1].round'),2);
  assert.deepEqual(JSON.parse(run('JSON.stringify(workshopState.results[1].players.map(p=>p.score))')),[1,4,4,2]);
  assert.equal(run('JSON.stringify(workshopState.results[0])'),firstResult);
  const bothResults=run('JSON.stringify(workshopState.results)');
  const bothMarkup=run('workshopResultsMarkup()');
  assert.ok(el('workshopContent').innerHTML.includes(bothMarkup));
  for(const q of ['Co postava chtěla?','Co se stalo?','Co by mohla udělat jinak?'])assert.ok(el('workshopContent').innerHTML.includes(q));
  action('story');assert.equal(run('workshopState.stage'),'story');
  assert.ok(el('workshopContent').innerHTML.includes(bothMarkup));
  assert.equal((el('workshopContent').innerHTML.match(/class="story-panel"/g)||[]).length,3);
  action('reflect');assert.equal(run('workshopState.stage'),'reflect');action('story');action('done');assert.equal(run('workshopState.stage'),'done');
  assert.equal(run('JSON.stringify(workshopState.results)'),bothResults);
  assert.ok(el('workshopContent').innerHTML.includes(bothMarkup));
  checks.push('Obě samostatná kola zůstávají viditelná při reflexi, tvorbě i dokončení bez sčítání hráčů');
  checks.push('Druhé kolo vede do tří otázek, tvorby tří scén a dokončení; návrat k otázkám funguje');
  for(const scenario of ['ending','mood']){
    action('new');await Promise.resolve();await Promise.resolve();choose('mode','solo');choose('scenario',scenario);
    assert.equal(run('workshopState.results.length'),0);
    action('briefing');action('round');begin();await finish();
    assert.ok(el('workshopContent').innerHTML.includes('Druhý pokus s novým plánem'));
    action('round2');begin();await finish();action('story');
    assert.ok(el('workshopContent').innerHTML.includes('Nakresli'));
    action('done');assert.equal(run('workshopState.stage'),'done');
  }
  checks.push('Sólo průchod oběma dalšími scénáři až do dokončení');
  action('free');await Promise.resolve();await Promise.resolve();assert.equal(run('experience'),'free');
  assert.equal(run('workshopState.results.length'),0);
  checks.push('Nová výzva a přepnutí na volnou hru vyčistí předchozí výsledky');
  el('difficultySelect').value='hard';click('startButton');begin();assert.equal(run('game.difficulty'),'hard');
  run("game.players.forEach((p,i)=>p.score=[5,5,2,0][i]);game.remaining=.001");tick(35);
  assert.equal(run('game.phase'),'ended');
  assert.ok(el('winnerTitle').textContent.includes('REMÍZA'));
  const freeRanking=el('resultRanking').innerHTML;
  assert.equal((freeRanking.match(/class="champion"/g)||[]).length,2);
  checks.push('Výsledková karta volné hry správně označí oba vítěze při remíze');
  click('playAgainButton');
  assert.equal(run('game.phase'),'countdown');
  tick(2000);assert.equal(run('game.phase'),'countdown');
  assert.ok(run('game.countdown')>1&&run('game.countdown')<1.2);
  tick(1200);assert.equal(run('game.phase'),'playing');assert.equal(run('game.remaining'),90);
  const simulationStart=run('game.t');tick(1000);
  assert.equal(run('game.remaining'),89);
  assert.ok(run('game.t')-simulationStart<.1,'Fyzika musí zachovat limit kroků také při 1 FPS');
  run('pauseToggle(true)');clock+=30000;click('resumeButton');tick(1000);
  assert.equal(run('game.remaining'),88,'Třicet sekund bez RAF během pauzy nesmí ubrat čas kola');
  checks.push('Návrat po 30 sekundách pauzy bez RAF neodečte pauzu z časomíry');
  for(let i=0;i<87;i++)tick(1000);
  assert.equal(run('game.phase'),'playing');assert.equal(run('game.remaining'),1);
  tick(1000);assert.equal(run('game.phase'),'ended');assert.equal(run('game.remaining'),0);
  checks.push('Při 1 FPS běží odpočet skutečným časem a zápas skončí po 90 aktivních sekundách; fyzika má původní limit kroků');
  click('playAgainButton');begin();
  click('workshopTab');assert.equal(el('switchDialog').open,true);click('cancelSwitch');assert.equal(run('experience'),'free');assert.equal(run('paused'),false);
  click('workshopTab');click('confirmSwitch');await Promise.resolve();await Promise.resolve();assert.equal(run('experience'),'workshop');assert.equal(run('started'),false);
  checks.push('Volná hra zachová obtížnost; přepnutí lze zrušit nebo potvrdit');
  document.fullscreenElement=el('gameFrame');let exited=false;document.exitFullscreen=async()=>{exited=true;document.fullscreenElement=null;};
  assert.equal(run('immersiveMode'),false);await run('exitImmersive()');assert.equal(exited,true);
  checks.push('Logika zavření zavolá exitFullscreen také bez mobilního překryvu (atrapa API)');
  const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'..','manifest.webmanifest'),'utf8'));
  assert.equal(manifest.orientation,'any');
  checks.push('Manifest nevnucuje orientaci landscape během čtení pokynů');
  await auditRegressions();
  const results={type:'Node VM / jednotkové testy s atrapou DOM',passed:checks.length,checks,
    limitations:['Neověřuje skutečný prohlížeč, CSS ani vstupní zařízení.','Gamepad API a DOM jsou atrapy; fyzické ovladače, mobilní zařízení a stránkování tisku vyžadují samostatné ověření.']};
  fs.mkdirSync(path.join(__dirname,'..','qa'),{recursive:true});
  fs.writeFileSync(path.join(__dirname,'..','qa','unit_results.json'),JSON.stringify(results,null,2));
  console.log(JSON.stringify(results,null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
