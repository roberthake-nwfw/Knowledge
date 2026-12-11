# Svenska på Resa als Web-App

Diese Notiz ist für jede Claude-Sitzung, die hier Updates macht, und für Robert.

## Was das ist
Der Schwedisch-Hub „Svenska på Resa“ als installierbare Web-App mit Offline-Funktion.
Live unter GitHub Pages: `https://roberthake-nwfw.github.io/knowledge/svenska/`

Die Vorlage ist das Claude-Artefakt „Svenska på Resa“ (Slug `b91b0084-1b22-4812-a2d3-e696e0e7df7e`).
Das Artefakt nutzt dort Claude selbst: Stimme (tts), Diktat, Rollenspiel und Rückmeldung (sample) und den Abgleich über das Konto (db).
Hier gibt es `window.claude` nicht. Der Code fällt dann von selbst zurück: Browser-Stimme nur für Texte ohne Aufnahme,
Tastatur-Diktat statt Mikro-Knopf, ein Hinweis statt Rollenspiel, Fortschritt nur im localStorage. Das ist gewollt.

## Dateien
- `index.html`: Seite und Styles. Am Ende ein kleines Skript, das den Service Worker anmeldet und den Offline-Stand zählt.
- `app.js`: die ganze App. Fortschritt im localStorage, Schlüssel `svenska-hub-v2`.
  Gegenüber dem Artefakt geändert: drei Hinweistexte zu Claude und die Karte „App und offline“ (`offlineCard`) unter Wissen.
- `data*.js`: Stationen, Wörter, Grammatik, Kultur.
- `audio/*.mp3` und `audio/index.json`: alle Aufnahmen in drei Tempi (s, n, f), rund 50 MB.
- `sw.js`: Service Worker. Code liegt im Speicher `svenska-vN`, Aufnahmen getrennt in `svenska-audio-N`.
- `sw-files.json`: die Liste aller Dateien, die offline liegen sollen. Der Zähler auf der Seite vergleicht damit.
- `manifest.webmanifest`, `icons/`: Name, Farben und Icon (rotes Häuschen am See) für den Home-Bildschirm.
- Das `noindex`-Meta-Tag hält Suchmaschinen draußen. Öffentlich erreichbar ist die App trotzdem.

## Bei jedem Update
1. Ändern, testen (lokal im Repo-Ordner `python3 -m http.server`, dann `/svenska/` öffnen und offline neu laden).
2. **`VERSION` in `sw.js` hochzählen** (`svenska-v1` wird `svenska-v2` …). Sonst behalten installierte Geräte alte Dateien.
3. `AUDIO` in `sw.js` nur hochzählen, wenn sich Aufnahmen geändert haben. Sonst lädt jedes Gerät alle Audios neu.
4. Neue oder umbenannte Dateien in `sw-files.json` eintragen.
5. Den Schlüssel `svenska-hub-v2` im localStorage nicht umbenennen, sonst geht der Fortschritt verloren.
6. Auf `main` hochladen. GitHub Pages baut die Seite in ein, zwei Minuten neu.
   Auf dem Telefon die App einmal mit Internet öffnen, manchmal zweimal.

## Zwei Kopien
Artefakt und App sind getrennte Kopien. Eine Änderung im Artefakt muss hier von Hand nachgezogen werden und umgekehrt.
