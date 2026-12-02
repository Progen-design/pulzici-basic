# Audit PULZÍCI 1.2.3 – kontroly před vydáním

Datum: 3. prosince 2026. Výchozí produkční commit: `72832392f2ac76bca12d1a32bd3c272c61584b48` (v1.2.2).

**Prošlo 34/34 skupin stavových testů a 4/4 kontrol integrity.** Prošla syntaxe vloženého JavaScriptu a aktualizovaného Python browserového testu. Python browserový test při tomto auditu spuštěný nebyl. Dvě nezávislé kontroly kódu zkoumaly herní logiku a použitelnost; závěrečná kontrola nenašla reprodukovatelný blokující problém.

## Nalezené a opravené slabiny

| Oblast | Původní problém | Oprava a důkaz |
| --- | --- | --- |
| Spuštění ve zvětšení | Desktopový úvod neměl uvnitř arény dostupný start. | Univerzální tlačítko `touchStartButton`; problém původní verze potvrzen přímo v produkčním Chrome. |
| Klávesnice a fokus | Esc po kliknutí na pauzu nereagoval, skryté tlačítko nácviku zadržovalo fokus. | Skutečné keydown/up testy respektují formulářová pole a dialog, Esc funguje z tlačítek, nácvik i zvětšení zaměří canvas. |
| Analog a dotyk | I téměř nulový vstup vyvolal plné zrychlení. | Zachována síla vstupu, test `.2` proti `1`, diagonála bez zrychlení a mrtvá zóna gamepadu. |
| Pauza a ovladače | P2–P4 si přes pauzu ponechali nabití; odpojení mohlo samo vystřelit. | Reset rozpracované akce všem dotčeným hráčům; test 4 nabitých postav, odpojení/připojení P2 a běžné puštění A u P1. |
| Nácvik a kolize | Starý výstřel mohl dokončit nový krok; přesný překryv středů nešel oddělit. | Po nabití je nutný nový výstřel; stabilní oddělení nulové vzdálenosti bez NaN. |
| Přepínání aktivity | Opožděný konec fullscreen mohl přepsat novou aktivitu. | Generační token, test opačného pořadí vyřešení dvou příslibů `exitFullscreen`. |
| Zbytečné vykreslování | Skrytý canvas se kreslil i při čtení a tvoření. | Setup/story: 0 redraw a 0 přestaveb skóre během simulovaných snímků. Viditelná aktivní aréna se nadále kreslí. |
| Aktualizace skóre | Nezměněné čtyři ukazatele se znovu vytvářely každých 120 ms. | Stejný obsah nevyvolá zápis DOM; změna na 7 bodů provede jednu aktualizaci. |
| Panely a preference pohybu | Panely neměly vlastní limit výšky/rolování; canvas ignoroval omezený pohyb. | Výška podle rámu, vnitřní rolování, kompaktní pravidla. Omezený pohyb potlačí třesení, flash a dekorace. Mobilní layout vyžaduje přístrojové ověření. |
| Tiskové zadání | List obsahoval pouze název výzvy. | Konkrétní zadání a otázka pro 3 scénáře × 2 varianty; šest kombinací ověřeno textovými testy. Skutečné stránkování tisku se tím nepotvrzuje. |
| Obnovení nastavení | Obtížnost a její popis se mohly lišit; po návratu gamepadu zůstávalo hlášení odpojení. | Synchronizace při `pageshow` bez změny rozehrané obtížnosti, odstranění zastaralého hlášení. |
| Kontrola dalších změn | Testy se spouštěly jen ručně. | Workflow `Kontrola hry` pro PR a `main`, pouze `contents: read`, oficiální akce připnuté k ověřeným SHA. |

## Co přesně testy potvrzují

Node VM spouští skutečný skript z `index.html`, DOM, kreslení a Gamepad API nahrazuje testovací atrapou. Původní kontroly skóre, remíz, oddělených výsledků obou kol, všech scénářů, 90sekundové časomíry, přepnutí aktivit a pauzy nadále procházejí. Stub událostí nyní rozpoznává složené selektory `closest()` a testy procházejí skutečné klávesové handlery.

Statická integrita kontroluje platný skript, 60 jedinečných statických ID, existenci odkazovaných místních souborů a manifest s platnými ikonami, start URL a orientací `any`.

Výkonové testy měří počet volání kreslení a zápisů DOM. Nejde o měření spotřeby baterie ani konkrétního FPS na telefonu. Čtyři dodatečné review sondy prošly pro pauzu uprostřed nácviku, změnu ovládání, obrácené asynchronní přechody a omezení pohybu.

## Prohlížeč, nasazení a hranice ověření

V původní produkční v1.2.2 byla v cloudovém desktopovém Chrome reprodukována chyba nedostupného startu ve zvětšení a nesoulad obnovené obtížnosti s popisem. Tento záznam zachycuje kontroly před vydáním v1.2.3. Výsledek následného běhu GitHub Actions, nasazení a ručního ověření veřejné v1.2.3 se zaznamenává v pull requestu tohoto vydání.

Připravený `tests/test_workshop.py` navíc kontroluje skóre v aréně, zachování výsledku prvního kola, start z desktop fullscreen, tisková zadání a dostupnost odvety na malém displeji. Volitelná `PULZICI_TEST_URL` testuje zadanou stránku; bez ní se načítá HTML do prázdné stránky. Jeho syntaktická platnost není tvrzením, že proběhl skutečný browserový test.

Neověřeno na fyzickém iPhonu/Safari, Androidu, cílovém Windows a skutečných gamepadech. Neproběhl nový rodinný pilot ani vizuální kontrola stránkování z fyzické tiskárny. Tyto otevřené položky neoznačujeme jako splněné.

## Bezpečnost a data

Ve zkontrolované aplikaci nejsou účty, backend, externí skripty ani zadávání či ukládání dětských jmen a příběhů. Generované HTML vychází z interních konstant a číselných herních dat; při auditu nebyla nalezena konkrétní cesta pro uživatelský HTML vstup. Jde o kontrolu tohoto klientského kódu, nikoli penetrační test infrastruktury GitHubu. Výsledky kola zůstávají jen v paměti aktivity a obnovení stránky je smaže; tento záměr nebyl změněn.

## Opakování automatických kontrol

```bash
node tests/test_integrity.js
node tests/test_state.js
```

Není třeba instalovat balíčky. CI používá Node.js 24 a nemá oprávnění zapisovat do repozitáře. Povinné vynucení kontroly ochranným pravidlem větve není tímto workflow automaticky nastaveno.

---

# Historie: ověření opravy PULZÍCI 1.2.2

Datum: 19. listopadu 2026.

**20/20 skupin Node VM testů a kontrola syntaxe JavaScriptu prošly.** K ověření skóre přibyly dva regresní testy:

- Při jednom animačním snímku za sekundu úvodní odpočet běží podle skutečného času a kolo skončí po 90 sekundách aktivní hry. Fyzikální výpočet za snímek zůstává omezený původním limitem.
- Třicetisekundová pauza bez jediného animačního snímku se po pokračování neodečte ze zbývajícího času.

Při následném testu veřejné verze 1.2.1 byly v cloudovém Chrome vizuálně potvrzeny čtyři čitelné bodové ukazatele pod časovačem v běžné i zvětšené aréně. Skóre při hraní průběžně rostlo. Stejná struktura a CSS jsou zachované ve verzi 1.2.2.

Tento test současně odhalil starší chybu časomíry při nízkém FPS. Oprava odděluje skutečný čas kola od omezeného času fyzikální simulace. Lokální Playwright, skutečné mobilní přístroje a fyzické gamepady tím nejsou ověřené.

Následné nasazení v1.2.2 bylo úspěšné. V produkčním cloudovém Chrome byl dokončen průchod oběma koly: první výsledky BOT 2 = 4, BOT 3 = 2, BOT 4 = 2, P1 = 0 se správným pořadím 1, 2, 2, 4; druhé výsledky BOT 4 = 6, BOT 2 = 4, BOT 3 = 3, P1 = 0. Druhé kolo začalo od nuly, první výsledek se nezměnil a oba přehledy zůstaly zobrazené. Ověření je zaznamenané v PR #7: https://github.com/Progen-design/pulzici-basic/pull/7.

# Ověření opravy PULZÍCI 1.2.1

Datum: 19. listopadu 2026. Níže jsou výsledky kontrol při přípravě opravy zobrazení skóre.

## Automatizované kontroly opravy

**Prošlo 18/18 skupin testů skutečného aplikačního skriptu v Node VM s testovací atrapou DOM. Prošla kontrola syntaxe JavaScriptu a struktury HTML.** V HTML je právě jeden scoreboard a je potomkem gameFrame; všech 58 ID je jedinečných.

Nově se ověřuje:

- Čtyři stabilní identity v živém skóre a sdílené pořadí při remízách 1, 1, 3, 4 i 1, 1, 1, 1.
- Skóre prvního kola 5, 5, 2, 0 se uloží samostatně a nezmění se při změně živých hráčů ani po zrušeném přepnutí aktivity.
- Druhé kolo i jeho restart začínají od nuly a zachovávají pouze dokončené první kolo.
- Skóre druhého kola 1, 4, 4, 2 se uchová odděleně. Oba přehledy se vykreslují při reflexi, tvorbě i dokončení.
- Nová výzva a přepnutí na volnou hru vyčistí výsledky; rozehrané restarty nevytvářejí další položky historie.
- Volná hra při remíze správně označuje všechny postavy na prvním místě.

Původní kontroly průvodce, pohybu, výstřelu, pauzy, restartu a fullscreen logiky nadále procházejí. Testy ověřují aplikační chování; CSS, skutečné dotyky a fyzické ovladače tím nejsou potvrzené.

## Prohlížeč a zařízení

Při předchozím nasazení verze 1.2 byly ve veřejné aplikaci přes cloudový Chrome ověřeny načtení úvodu, příprava výzvy, spuštění nácviku, zvětšení arény a návrat. Původní omezení lokálního Playwright zůstává uvedené níže. Oprava 1.2.1 vyžaduje následnou kontrolu viditelnosti nového HUD a výsledků na veřejné stránce; tento soubor zachycuje stav před jejím nasazením.

Skutečný Safari na iPhonu, Chrome na Androidu, používané gamepady a rodinný pilot zůstávají otevřené přejímací kontroly.

# Historické ověření při přípravě PULZÍCI 1.2

Datum: 19. listopadu 2026.

## Výsledek

**Prošlo 12 skupin jednotkových kontrol skutečného aplikačního skriptu v Node VM s testovací atrapou DOM. Prošla syntaktická kontrola JavaScriptu. Skutečný browserový ani vizuální test se v tomto prostředí nepodařilo spustit.**

Tento report není potvrzením kompatibility s iPhonem, Androidem nebo fyzickými gamepady. Pilot s dětmi a rodinami neproběhl.

## Provedené jednotkové kontroly

| Oblast | Výsledek a rozsah |
| --- | --- |
| Výchozí obrazovka | Tři scénáře dílny, skrytá herní aréna, výchozí rodinná varianta. |
| Ochrana průvodce | Staré startovací ovládání nemůže přeskočit zadání. |
| Herní kolo | 90 sekund, jeden člověk v dílně, zachovaný pohyb podle původní fyziky. |
| Výstřel | Nabíjení a puštění v herní logice vytvoří výpad. |
| Automatická pauza | Obsluha události blur zastaví čas; pokračování obnoví hru. |
| Restart | Opakuje aktuální kolo, neposouvá pořadí v dílně. |
| První dokončení | Rodinná varianta přejde do výměny rolí. |
| Druhé dokončení | Přechod do tří základních otázek, tvorby tří scén a dokončení. Návrat z tvorby k otázkám funguje. |
| Sólo varianta | Oba další scénáře projdou dvěma koly, novým plánem a vlastní tvorbou. |
| Přepínání aktivit | Volná hra zachová nastavenou obtížnost. Zrušení i potvrzení přepnutí rozehrané aktivity mají správný stav. |
| Fullscreen exit | Logika zavření volá exitFullscreen také bez mobilního překryvu. API je v tomto testu atrapou. |
| Manifest | Orientace `any` dovoluje pokyny na výšku. |

Testy spouští skutečné funkce načtené z `index.html`, nikoli přepsanou kopii implementace. DOM, kreslení a API prohlížeče jsou testovací atrapy. Čas je při koncích kol zkrácen, stavový přechod však provádí původní herní smyčka.

## Co je blokované prostředím

Pokus o spuštění Playwright s instalovaným Chromium `/usr/bin/chromium` skončil ještě před načtením stránky systémovou chybou:

```text
socket() failed: Operation not permitted
```

Omezení nebylo obcházeno. Browserový průchod v `tests/test_workshop.py` je připraven, ale není vykázán jako úspěšný. Jeho plánované kontroly zahrnují reálné ovládání, nativní fullscreen, mobilní dotyk, portrét 390 × 844, landscape 844 × 390 a tiskový výstup.

Ověření přes připojený prohlížeč nebylo dostupné, protože chyběl připojený kontext. Cloudový prohlížeč výslovně zakázal otevření lokálního souboru protokolem `file:`. Ani toto omezení nebylo obcházeno. Následná nezávislá kontrola zdrojového kódu potvrdila soulad průvodce s metodikou; nenahrazuje běh v prohlížeči.

## Otevřené přejímací kontroly

1. Spustit připravený browserový test v povoleném prostředí a vizuálně projít všechny obrazovky, včetně tisku.
2. Ověřit dotyk, změnu orientace, rozšířené zobrazení a návrat ke čtení na skutečném iPhonu v Safari a Androidu v Chrome.
3. Ověřit volnou hru a všechny používané ovladače na cílovém Windows PC v Chrome a Edge.
4. Provést jeden pilot s rodinou a jednotlivcem; sledovat srozumitelnost zadání, střídání rolí a dokončení příběhu, upravit souhrn připomínek.

Do dokončení těchto kontrol má být verze vedena jako pracovní návrh k vyzkoušení.

## Opakování kontrol

```bash
node tests/test_state.js
python3 tests/test_workshop.py
```

Jednotkové testy potřebují pouze Node.js. Browserový test navíc Python, Playwright a dostupný Chromium. Generované QA soubory nejsou součástí aplikace.
