# Terv: Claude kövesse a projekt konvencióit

## Cél és ok

Claude a fejlesztés során nem mindig követte a projekt szabályait: az issue-k és PR-ek eltértek a
sablonoktól, Claude session URL, `Co-Authored-By` sorok és checkboxos tesztlépések kerültek beléjük.
A `README.md` és a `CLAUDE.md` is részben elavult. A munka egyben ismerkedés a skillekkel és a
hookokkal.

## Célok

1. A `README.md`, a `CLAUDE.md` és a `.github/CONTRIBUTING.md` megegyezik a kóddal.
2. Issue és PR a repó sablonjai szerint készül, plusz szekciók és checkboxok nélkül.
3. Claude-attribúció sehol nincs: PR-ben, issue-ban és commit üzenetben sem.

## Nem célok

- MCP szerverek (külön, későbbi kör; jelöltek: Angular CLI MCP, Electront vezérlő Playwright MCP).
- További skillek (qBittorrent híd-metódus, fordítás/toast, komponens-sablon).
- Régi commitok, PR-ek és issue-k átírása.
- Az issue és PR sablonok vagy a CI workflow-k módosítása.
- Termékkód módosítása.
- Az OpenCode beállítása és a vele való kompatibilitás ellenőrzése.

## Anti-cél

Az ellenőrzés nem tilthatja le a szabályos tartalmat. Egy PR vagy issue szólhat Claude-ról (például
"Add Claude Code skill"); csak az attribúció tilos.

## Korlátok

- Windowson (PowerShell és Git Bash) és Linuxon is működnie kell. A szkriptek Node-ban készülnek,
  új függőség nélkül.
- A `.claude/settings.local.json` a gitből kizárt, és változatlan marad.
- `-` (kötőjel) használandó, `—` nem.
- A `docs/` mappa nem kerülhet a mainre.
- Issue, branch, commit és PR csak a tulajdonos jóváhagyásával készül.
- A `.claude/` új fájljait commit előtt meg kell mutatni a tulajdonosnak.

## Megközelítések

|                    | Tartalom                 | Kompromisszum                                                         |
| ------------------ | ------------------------ | --------------------------------------------------------------------- |
| A                  | Beállítás és `CLAUDE.md` | A legkisebb munka, de a sablonkövetés csak Claude figyelmén múlik     |
| B                  | A + skill                | Megtanítja a menetet, de nem kényszeríti ki                           |
| **C (választott)** | B + ellenőrző hookok     | Kikényszeríti a lefedett parancsoknál, cserébe karbantartandó szkript |

A tulajdonos a C-t választotta.

## 1. rész: dokumentáció (elsőként)

Mindhárom fájl minden tényállítását össze kell vetni a kóddal. Az alábbiak a már ismert hibák, a lista
nem teljes.

**README.md**

- Kompatibilitás: támogatott a qBittorrent v4.1.0 - v5.1.4. Az 5.1.4-et a tulajdonos valódi
  szerveren hibátlanul használja. A tartalomjegyzék és a többi hivatkozás maradjon konzisztens.
- Node követelmény: a telepített Angular CLI `^22.22.3 || ^24.15.0 || >=26.0.0` verziót kér, az
  `.nvmrc` értéke `24`.
- Az "SQLite v13.0.3" jelvény a `better-sqlite3` csomag verziója, ennek megfelelően kell jelölni.
- A funkciólista egészüljön ki a meglévő, de nem említett funkciókkal (például export/import,
  témák). Csak a kódban igazolt funkció kerülhet bele.

**CLAUDE.md**

- Parancskezelő szolgáltatások: a lista az `app.ts` tényleges `.start()` hívásait kövesse.
- A `window.bitbutler` névterek a `preload.ts` alapján.
- A nyelvváltás IPC csatornája `i18n:language-changed`.
- Az attribúciós szabály: sehol nincs Claude-attribúció (PR, issue, commit). A "commit trailerek
  külön konvenció" mondat törlendő.

**CONTRIBUTING.md**

- A README szerint leírja egy új nyelv beküldését, de nincs benne ilyen rész. Pótolni kell a kód
  alapján. A nyelvfájl másolása valószínűleg nem elég: nyelvfüggő kód van például az `app.ts`,
  a `general-settings.model.ts` és a `grid.lib.ts` fájlban.

## 2. rész: attribúció kikapcsolása

Új, commitolt `.claude/settings.json`: az `attribution` objektumban `commit: ""`, `pr: ""`,
`sessionUrl: false`. A pontos formátumot megvalósításkor a hivatalos dokumentációval ellenőrizni
kell (eddig csak kivonatolt forrásból ismert). Ugyanez a fájl regisztrálja a hookot.

## 3. rész: `bb-issue-pr` skill

Helye: `.claude/skills/bb-issue-pr/SKILL.md`. A leírása alapján akkor töltődjön be, amikor issue,
branch, commit vagy PR készül vagy módosul ebben a repóban.

Ez lesz a teljes forrása a `CLAUDE.md` "Commit & PR conventions" és "Git workflow" fejezetében lévő
szabályoknak. Egy szabály sem veszhet el. Ezen felül leírja:

- A sablont minden alkalommal a fájlból kell beolvasni, nem emlékezetből.
- Issue: a megfelelő YAML sablon kiválasztása; minden mező `label` értéke `### <label>` címsor; a
  kötelező mezők nem maradhatnak el; a sablon címkéje `--label` kapcsolóval megadva.
- PR: pontosan a `pull_request_template.md` címsorai.
- A szöveg fájlba kerül, és `--body-file` kapcsolóval adódik át.
- Tilos: checkbox, tesztterv, plusz címsor, attribúció.
- A `/commit-push-pr` parancs ebben a repóban nem használandó.

A `CLAUDE.md`-ben a két fejezet helyén rövid utalás marad a skillre, valamint az attribúció tilalma.

## 4. rész: ellenőrzés

### Claude Code hook

`PreToolUse` hook, Node szkript a `.claude/hooks/` mappában. A **Bash és a PowerShell** eszközt is
figyeli. Elutasításkor megakadályozza a parancsot, és megírja Claude-nak, melyik szabály sérült és
hogyan javítható.

Vizsgált parancsok: `gh pr create`, `gh pr edit`, `gh issue create`, `gh issue edit`.

| Ellenőrzés                                             | PR             | Issue |
| ------------------------------------------------------ | -------------- | ----- |
| Nincs attribúció a címben és a szövegben               | igen           | igen  |
| Nincs markdown checkbox                                | igen           | igen  |
| Csak a sablon címsorai szerepelnek, bármely szinten    | igen           | igen  |
| `Fixes #<szám>` a szövegben                            | igen           | -     |
| A címben nincs issue ID                                | igen           | -     |
| A címben nincs `[TYPE]:` előtag                        | -              | igen  |
| Létrehozáskor van `--label`, és egyezik egy sablonéval | -              | igen  |
| A kötelező mezők szerepelnek                           | mindkét címsor | igen  |
| PR-hez nem adnak kézzel címkét                         | igen           | -     |

- A szabályok forrása a `.github/` sablonfájlok, a címsorok nincsenek a szkriptbe beégetve.
- Szöveg csak `--body-file` kapcsolóval adható át. A beágyazott `--body` és az interaktív változatok
  el vannak utasítva, mert nem ellenőrizhetők megbízhatóan.
- Szerkesztésnél csak a ténylegesen átadott mezőket kell ellenőrizni. Ha az issue típusa nem derül ki
  a parancsból, a szöveg címsorainak valamelyik sablonhoz kell illeszkedniük.
- Ha a hook egy vizsgált parancsot nem tud értelmezni, elutasítja. Más parancsokat nem akadályoz.
- A GitHub MCP issue- és PR-író eszközeit a hook elutasítja, és a `gh`-hoz irányít.

Attribúciónak számít: `claude.ai` session link, "Generated with [Claude Code]",
`Co-Authored-By:` sor Claude-dal vagy `@anthropic.com` címmel, `Claude-Session:` sor.

### Git `commit-msg` hook

A meglévő `.husky/commit-msg` ugyanezeket az attribúciós mintákat is elutasítja. Más társszerzők
`Co-Authored-By` sora megengedett. A meglévő formátum-ellenőrzés és a `Merge*` / `Release v*`
kivétel változatlan. A mintáknak egyetlen közös helyük legyen.

### Ismert határok

A hook nem biztonsági korlát. Nem fedi le a `gh api` hívásokat, a webes felületet és a más
szkriptekből indított parancsokat. A cél a véletlen eltérés megfogása.

## Kész, ha

- A hook logikájára automata tesztek vannak (`node --test`, `npm run test:hooks` paranccsal): minden
  táblázatbeli szabályra elfogadott és elutasított eset, beleértve a Claude-ról szóló, de attribúció
  nélküli szöveget.
- Egy új Claude Code munkamenetben kipróbálva: hibás `gh` parancs elakad Bashből és PowerShellből is,
  és a skill betöltődik issue/PR kérésre. A próba nem hozhat létre valódi issue-t vagy PR-t.
- A `commit-msg` hook elutasítja az attribúciós trailert, és átengedi a szabályos üzenetet.
- Az `npm run lint` és az `npm test` sikeres.

## A megvalósítóra bízva

A szkriptek felbontása és neve, a parancsértelmezés módja, a hibaüzenetek szövege, a dokumentumok
pontos megfogalmazása (a meglévő nyelven, angolul).
