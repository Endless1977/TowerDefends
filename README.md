# TowerDefends 🎮

**Game · tower defense · multiplayer · browser game (HTML5)**

TowerDefends is een **game**: alle tower defenses in één HTML5-spel, solo of online multiplayer met maximaal 4 spelers. Speel coöp tegen golven vijanden of versus in Line Wars, direct in je browser — niets installeren.

![TowerDefends — Klassiek](screenshots/klassiek.png)

**Spelen:** https://endless1977.github.io/TowerDefends/
**Upgrade-studio:** https://endless1977.github.io/TowerDefends/editor.html

## Spelstijlen
| Modus | Gebaseerd op | Wat is anders |
|---|---|---|
| 🏰 Klassiek | Kingdom Rush / Bloons | Vast pad, 4 niveaus per toren, goudmijnen |
| 🔥 Element TD | Element TD | Doolhof bouwen, elke 3 golven een element kiezen, 15 duo-torens, golven hebben een element |
| 🌊 Tidal TD | Tidal TD | Doolhof aan zee, eb (torens sneller) en vloed (vijanden sneller), draaikolk, vuurtoren, kraken |
| 💎 Gem TD | Gem TD | Elke ronde 5 willekeurige edelstenen, 1 houden, de rest wordt rots; combineren voor betere kwaliteit |
| ⚔️ Line Wars | Line Tower Wars / Legion TD | Versus, eigen baan per speler, vijanden sturen voor inkomen |

<p>
<img src="screenshots/element.png" width="49%" alt="Element TD">
<img src="screenshots/tidal.png" width="49%" alt="Tidal TD">
<img src="screenshots/gem.png" width="49%" alt="Gem TD">
<img src="screenshots/linewars.png" width="49%" alt="Line Wars multiplayer">
</p>

Iedere speler heeft ook een **held** (Ridder, Woudloper, Magiër, Ingenieur) die je met rechtsklik laat lopen, die levelt en een speciale vaardigheid heeft (Q).

## Online spelen
Klik **Online hosten**, geef de 5-letterige code aan je vrienden, zij klikken **Meedoen**. Verbinding via PeerJS (WebRTC), de host draait de simulatie.

## Upgrade-studio (`editor.html`)
Pas per niveau het uiterlijk aan van elke toren, held en vijand: vorm, kleuren, lopen, pinnen, ringen, gloed, animatie, embleem of een eigen PNG.
Wijzigingen worden opgeslagen in je browser en zijn meteen zichtbaar in het spel. Klik **Exporteer** en vervang `looks.json` in de repo om ze voor iedereen te laten gelden.

![Upgrade-studio](screenshots/studio.png)

## Bestanden
- `js/data.js` — modi, torens, vijanden, helden, kaarten (balans aanpassen gebeurt hier)
- `js/game.js` — simulatie
- `js/looks.js` — tekenen van alles + standaard-uiterlijk
- `js/main.js` — menu, lobby, besturing, UI
- `js/net.js` — PeerJS
- `music/theme.mp3` — optionele muziek

Topics: `game` `tower-defense` `html5-game` `browser-game` `multiplayer` `co-op` `strategy` `2d`

Lead designer: Joris Zuijdervliet (Endless)
