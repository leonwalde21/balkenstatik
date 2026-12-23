# Balkenstatik

Web-App für gerade Balken: Schnittgrößen, Verformungen, Lastkombinationen, Einflusslinien, Querschnittswerte,
Nachweise nach Eurocode und PDF-Bericht. Läuft im Browser, ohne Build-Schritt und nach dem ersten Öffnen auch offline.

## Funktionen

- **System:** Festlager, Loslager, Einspannung, Gelenke, statisch bestimmt und unbestimmt, schräge Lasten mit Normalkraft
- **Lastfälle:** beliebig viele, einzeln schaltbar (automatische Kombinationen mit bis zu 8 veränderlichen), eigene Kombinationen, Hüllkurven, Vergleich
- **Eurocode:** Kombinationen nach EN 1990, Querschnittsnachweise für Stahl, Holz und Stahlbeton, Durchbiegung
- **Einflusslinien:** Auflagerkräfte, Q, M, N mit fahrender Last
- **Querschnitt:** Schwerpunkt, Iy, Iz, Iyz, Hauptachsen, Wel, Wpl, Spannungsverlauf, Vergleich
- **Bericht:** PDF mit Skizzen, Diagrammen, Nachweisen und Kontrollen

## Starten

`index.html` im Browser öffnen. Für den Offline-Modus einen Webserver oder GitHub Pages verwenden.

## Als App am Handy

Über GitHub Pages veröffentlichen (Settings → Pages → Branch `main`, Ordner `/ (root)`),
dann die Adresse am iPhone in Safari öffnen und „Teilen → Zum Home-Bildschirm“ wählen.

## Testen

    node --test

Verglichen wird mit Lehrbuchformeln und Profiltabellen, dazu laufen Kontrollen an 500 Zufallssystemen.

## Aufbau

| Datei | Inhalt |
|---|---|
| `solver.js` | Rechenkern (Weggrößenverfahren, Euler-Bernoulli), Einflusslinien, Kontrollen |
| `section.js` | Querschnittswerte und Spannungen, Profiltabellen |
| `eurocode.js` | Einwirkungen, Kombinationen, Nachweise |
| `app.js`, `index.html` | Oberfläche |
| `report.js` | PDF-Bericht |
| `vendor/` | jsPDF (MIT) und Schrift DejaVu Sans, lokal für den Offline-Betrieb |
| `sw.js`, `manifest.webmanifest`, `icons/` | App-Icon und Offline-Modus |
| `test*.js` | Tests |

## Grenzen

Nicht enthalten sind Biegedrillknicken und Kippen, Knicken, Beulen, Auflagerpressung, Schwingungen, Brand und Erdbeben,
Anschlüsse sowie die feldweise Laststellung innerhalb eines Lastfalls. Vereinfachte Nachweise sind im Programm gekennzeichnet.
Es gelten die empfohlenen Werte der Eurocodes, nationale Anhänge können abweichen.
EI ist konstant, gerechnet wird linear und ohne Schubverformung. Ersetzt keine Prüfung durch eine Fachperson.
