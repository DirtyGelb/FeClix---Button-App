# FeClix

Ein großer roter Knopf. Jeder Druck löst eine langsame, federnde Animation mit Lichtringen und einem satten Klick-Ton aus und wird gezählt.

- Die Klickzahl steht in Weiß direkt auf dem Knopf (Schrift: Russo One)
- Zähler von 0 bis 9999, danach springt er auf 0 (mit kleiner goldener Feier)
- Der Stand bleibt auf dem Gerät gespeichert, auch über Tage und nach Neustarts
- Helles und dunkles Design, folgt automatisch der Einstellung des Handys
- 8 Klänge zur Auswahl (oben rechts): Standard, Nasser Schwamm, Kippschalter, Metallfeder, Schiffshorn, Spaßhupe, Türklingel, Rennauto. Die Auswahl bleibt gespeichert.
- Alle Klänge werden live erzeugt (keine Audiodateien); der Ton lässt sich oben rechts ausschalten
- Leichte Vibration beim Drücken (Android)
- Funktioniert offline

## Installieren

Mit GitHub Pages (Settings → Pages → „Deploy from a branch“, Ordner `/ (root)`) ist die App unter `https://dirtygelb.github.io/FeClix---Button-App/` erreichbar. Mit einem kostenlosen GitHub-Konto muss das Repository dafür öffentlich sein.

- **Android (Chrome):** Seite öffnen → Menü ⋮ → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“
- **iPhone/iPad (Safari):** Seite öffnen → Teilen-Symbol → „Zum Home-Bildschirm“

Hinweis für iPhone: Mit eingeschaltetem Stummschalter ist der Ton aus. Die Klicks bitte aus der installierten App heraus machen, nicht im normalen Safari-Tab: Safari löscht Daten von Webseiten, die länger als 7 Tage nicht besucht wurden, bei installierten Apps passiert das nicht.

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html` | Aufbau |
| `style.css` | Aussehen, helles und dunkles Design |
| `app.js` | Zähler, Speichern, Animation, Ton |
| `sw.js` | Offline-Cache (bei Änderungen `CACHE` erhöhen) |
| `manifest.webmanifest`, `icons/` | Installierbare App |
| `fonts/` | Schrift Russo One (SIL Open Font License, siehe `fonts/OFL.txt`) |
