# Mobile-first átalakítás, 6. rész: mit csináltam és miért (2026-12-24)

Terv: `docs/superpowers/plans/2026-12-24-mobile-first-6-open-minors.md`. Branch: `397-mobile-first-redesign`.
Ez a fájl a specekhez és tervekhez hasonlóan nem kerülhet a `main` ágra.

## Eredmény

Mind a 10 feladat elkészült. A záró futásban 2950 app és 759 electron teszt ment át, a lint figyelmeztetés nélkül futott.

Egy dolog nincs megerősítve: a 19-es minort (`AG Grid: error #4`) valódi appban, valódi szerverrel még nem próbálta ki senki.

## Hogyan dolgoztam

- A tervet magam hajtottam végre, feladatonként, alügynökök nélkül. A terv az alügynökös módot ajánlotta, de az egyben végrehajtást is megengedte, és alügynököt nem kértél.
- Minden javításhoz előbb megírtam a tesztet, megnéztem, hogy elbukik, és csak utána írtam a kódot.
- Minden feladat után lefutott a teljes tesztcsomag.
- Ahol a jsdom nem mond igazat (kattintások, fókusz, pozicionálás, görgetés), Electronban, xvfb alatt külön próbát futtattam.

## Mit változtattam

| Minor | Változás                                                                                                       | Miért                                                                                        |
| ----- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 4     | A Selection widget kártyanézetben a szűrt kártyákat számolja.                                                  | A számot csak a grid írta, ezért kártyanézetben elavult maradt.                              |
| 7     | Egyetlen `settings` útvonal komponens nélküli gyerekekkel; a shell megjegyzi a menü görgetését.                | A két testvér útvonal miatt az oldal újraépült, és újra lekérte a qBittorrent beállításokat. |
| 8     | Szervert kattintás vagy Enter vált, a nyilak és a szóköz csak kijelölnek.                                      | A nyílbillentyű is `click` eseményt küld, ezért böngészés közben váltott és bezárt.          |
| 9     | Mappás hozzáadásnál átmegy a hash; magnet linkenként külön job; név nélküli duplikátumnál "Nothing was added." | Hash nélkül nem volt "Open Details", név nélkül pedig üres volt az üzenet.                   |
| 12    | Ha a menü egyik oldalon sem fér el, a bővebb oldalon nyílik.                                                   | A Popper a kért oldalon hagyta, akkor is, ha ott alig volt hely.                             |
| 15    | A telefonos lábléc tesztje ki is nyitja a More lapot.                                                          | A teszt neve ígérte, de a teszt nem csinálta.                                                |
| 16    | A rendezési teszt határa 500 ms.                                                                               | Az 50 ms lassú CI gépen hamis hibát adhatott; a teszt csak a négyzetes lassulást keresi.     |
| 17    | A szerverkezelő maga tölti be a szerverlistát.                                                                 | Addig csak a login és a fő oldal töltötte be.                                                |
| 19    | A grid az `init`-ben kap sorokat, és a tranzakció elviseli a hiányzó sorokat.                                  | Egy korai delta üres gridre futhatott.                                                       |

A 6. feladat csak ellenőrzés volt: szándékosan elrontottam a kódot a 2. terv 5. és a 3. terv 1-2. feladatának tesztjei alatt. Minden megnevezett teszt elbukott, ezért nem kellett javítani és commitolni.

## Döntéseim

### Eltérések a tervtől

1. **Az Enter `preventDefault`-ot is hív a szerverválasztóban.**
   Miért: Electronban kipróbáltam, hogy enélkül ugyanaz az Enter megnyomja azt a gombot, amelyre a fókusz visszakerül. A választó tehát rögtön újranyílna. Kockázat: nincs ismert.
2. **Két régi dropdown-teszt mintaadatát módosítottam.**
   Miért: az adatuk szerint a túloldalon jóval több volt a hely, így az új viselkedés ott helyesen oldalt váltott. Az elvárások változatlanok. Kockázat: nincs ismert.
3. **A záró átnézést a 10. feladat elé vettem, és magam végeztem.**
   Miért: így a döntési fájl már az átnézés eredményét rögzíti; alügynököt pedig nem kértél. Kockázat: a saját kódomban a saját vakfoltjaim maradhatnak. Ha kéred, merge előtt indítok friss szemű reviewert.

### Amit ellenőriztem, mielőtt elfogadtam a tervet

- **Dropdown:** arra gyanakodtam, hogy a második pozicionálásnál a menü visszaugrik a szűk oldalra. Valódi Popperrel kiderült, hogy tévedtem: négy `update` után is a helyén maradt. A magassága korábban 54 px, most 404 px.
- **Szerverválasztó:** Chromiumban a feliratra kattintás `detail: 1`, a nyílbillentyű `detail: 0`, ahogy a terv feltételezte.
- **Beállítások útvonala:** a terv tesztjei mockolt routerrel dolgoztak, ezért egy ideiglenes teszttel valódi routerrel is megnéztem. Az oldal megmarad és követi a panelt, a `qb-settings` átirányítással együtt. Az ideiglenes tesztet töröltem.

### Elhalasztott apróságok

- Ha egy mappás hozzáadásban két `.torrent` fájlnak azonos a hash-e, a sor összevonja őket. A második nem kap értesítést, és a fájlja megmarad. Ez a hash átadásának (9-es minor) mellékhatása.
- Képernyőolvasóval egy szerversor "aktiválása" csak kijelöli a sort, a váltáshoz Enter kell.
- A menü görgetésének mentése valószínűleg felesleges: a próbámban a Chromium elrejtés után is megtartotta a pozíciót. A terv kérte, és nem árt, ezért benne maradt.

### Ami szándékosan kimaradt

- A 14-es minor és a `viewport-fit=cover`: a te döntésed szerint a későbbi Capacitor feladathoz tartoznak.
- A `docs/` mappa törlése és a PR: a terv szerint ez még nem ennek a körnek a része.
- A `packages/docs/` mappa: a #351-ben eltávolított dokumentációs oldal ottmaradt build-kimenete. Nem commitoltam, mert visszatenné a repóba a törölt oldalt. Nem is töröltem.

## Commitok

- `#397: selection widget counts the cards in cards view`
- `#397: server picker switches on click or Enter, not on arrow keys`
- `#397: open details and a message for folder and magnet duplicates`
- `#397: servers manager loads the server list itself`
- `#397: test the phone More sheet labels, relax the sort timing test`
- `#397: settings keeps its page and menu scroll between menu and pane`
- `#397: dropdowns open on the roomier side when neither side fits`
- `#397: seed the grid rows at once and tolerate missing rows in transactions`
- `#397: record part 6 outcome`

## Teendőd

1. A valódi appban: torrentlista, Beállítások, vissza, nyitott konzollal. Az `AG Grid: error #4` nem jelenhet meg.
2. Ha elfogadod a munkát: a `docs/` törlése külön commitban, majd a PR.
