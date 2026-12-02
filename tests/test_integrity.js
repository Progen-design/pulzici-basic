/* Statická integrita distribuované samostatné aplikace. Bez balíčků a sítě. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const checks = [];

const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
assert.equal(scripts.length, 1, 'Samostatná hra musí obsahovat jeden vlastní skript');
assert.ok(!/\bsrc\s*=/i.test(scripts[0][1]), 'Herní skript musí být součástí souboru');
new vm.Script(scripts[0][2], {filename:'index.html'});
checks.push('Aplikační skript je samostatný a syntakticky platný');

const staticHtml = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
const ids = [...staticHtml.matchAll(/<[^>]+\bid\s*=\s*["']([^"']+)["'][^>]*>/gi)].map(m=>m[1]);
assert.equal(ids.length, new Set(ids).size, 'HTML obsahuje duplicitní identifikátor');
for (const id of ['gameFrame','gameCanvas','scoreboard','touchStartButton','printTask','printQuestion']) {
  assert.ok(ids.includes(id), 'Chybí nezbytný prvek '+id);
}
checks.push(`Všech ${ids.length} statických ID je jedinečných a herní i tiskové prvky existují`);

function existingLocalFile(reference) {
  assert.ok(!/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(reference), 'Soubor má být relativní: '+reference);
  const clean = decodeURIComponent(reference.split(/[?#]/)[0]);
  const absolute = path.resolve(root, clean);
  assert.ok(absolute.startsWith(root+path.sep), 'Odkaz nesmí opustit složku aplikace: '+reference);
  assert.ok(fs.statSync(absolute).isFile(), 'Chybí soubor '+reference);
  return absolute;
}
const links = [...staticHtml.matchAll(/<(?:link|script|img)\b[^>]*\b(?:src|href)=["']([^"']+)["'][^>]*>/gi)].map(m=>m[1]);
for (const reference of links)existingLocalFile(reference);
assert.ok(links.includes('manifest.webmanifest'));
checks.push('Všechny lokální HTML odkazy na zdroje míří na existující soubory');

const manifest = JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
assert.ok(typeof manifest.name==='string' && manifest.name.length>0);
assert.ok(typeof manifest.short_name==='string' && manifest.short_name.length>0);
assert.equal(manifest.orientation,'any','Čtení pokynů nesmí vynucovat jednu orientaci');
const base = new URL('https://integrity.invalid/pulzici/');
const start = new URL(manifest.start_url,base), scope = new URL(manifest.scope,base);
assert.equal(start.origin,base.origin);
assert.equal(scope.origin,base.origin);
assert.ok(start.pathname.startsWith(scope.pathname),'Úvodní URL musí být v rozsahu aplikace');
assert.ok(Array.isArray(manifest.icons)&&manifest.icons.length>0);
for (const icon of manifest.icons) {
  assert.ok(typeof icon.src==='string' && typeof icon.type==='string');
  const file=existingLocalFile(icon.src);
  if(icon.type==='image/svg+xml')assert.match(fs.readFileSync(file,'utf8'), /<svg\b/);
}
checks.push('Manifest je platný, start URL patří do scope a deklarované ikony existují');

assert.match(html, /<html\s[^>]*lang=["']cs["']/i);
assert.match(html, /<meta\b[^>]*charset=["']utf-8["']/i);
const report={type:'Statická kontrola distribuovaných souborů',passed:checks.length,checks};
console.log(JSON.stringify(report,null,2));
