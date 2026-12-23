# Balkenstatik

Web-Rechner für gerade Balken: Auflagerkräfte, Querkraft, Moment und Biegelinie.
Statisch bestimmte und unbestimmte Systeme, Gelenke, Einzel-, Strecken- (auch trapezförmig) und Momentenlasten.

## Starten

`index.html` im Browser öffnen. Es gibt keinen Build-Schritt.

## Als App am Handy

Über GitHub Pages veröffentlichen (Settings → Pages → Branch `main`, Ordner `/ (root)`),
dann die Adresse am iPhone in Safari öffnen und „Teilen → Zum Home-Bildschirm“ wählen.
Nach dem ersten Öffnen funktioniert die App auch offline.

## Testen

    node --test

Die Tests vergleichen mit Lehrbuchformeln und prüfen das Gleichgewicht an 200 Zufallssystemen.

## Aufbau

- `solver.js`: Rechenkern (Weggrößenverfahren, Euler-Bernoulli), ohne Abhängigkeiten
- `index.html`: Eingabe und Zeichnung
- `test.js`: Tests
- `manifest.webmanifest`, `sw.js`, `icons/`: App-Icon, Vollbild und Offline-Modus

## Vorzeichen

- Moment positiv: Zug an der Unterseite
- Durchbiegung positiv nach unten

## Annahmen

- EI ist über die Länge konstant
- Keine Horizontallasten, kein Eigengewicht, keine Schubverformung
- Lineare Theorie, kleine Verformungen
