# Nidan Lernhub als Web-App

Diese Notiz ist für jede Claude-Sitzung, die hier Updates macht, und für Robert.

## Was das ist
Der Nidan Lernhub (GLCI Lean Experte Stufe 2) als installierbare Web-App mit Offline-Funktion.
Live unter GitHub Pages: `https://roberthake-nwfw.github.io/knowledge/nidan/`

Die Vorlage ist das Claude-Artefakt „Nidan Lernhub“ (Slug `df2e2a4c-631b-4f2c-9a1e-3d6f43d93249`).
Das Artefakt hat zusätzlich einen Abgleich über das Claude-Konto (db). Hier läuft dieser Code ins Leere
und fällt sauber auf „speichert dieser Browser“ zurück. Das ist gewollt.

## Dateien
- `index.html`: die ganze App (Inhalte, Quiz, Karten, Player). Der Fortschritt liegt im localStorage, Schlüssel `nh.*`.
- `audio/*.mp3`: die 13 Podcast-Folgen.
- `sw.js`: der Service Worker. Er legt Seite, Icons und alle Audios offline ab und beantwortet die Range-Anfragen für Audio, die das iPhone stellt.
- `manifest.webmanifest`, `icons/`: Name, Farben und Icon für den Home-Bildschirm (zwei Balken, 二).
- `robots.txt` und das `noindex`-Meta-Tag halten Suchmaschinen draußen. Öffentlich erreichbar ist die App trotzdem.

## Bei jedem Update
1. Ändern, testen (lokal mit `python3 -m http.server`, dann offline neu laden).
2. **`VERSION` in `sw.js` hochzählen** (`nidan-v1` wird `nidan-v2` …). Sonst behalten installierte Geräte alte Dateien.
3. Neue oder umbenannte Dateien in die Liste `CORE` in `sw.js` eintragen und `TOTAL` im Skript am Ende von `index.html` anpassen.
   `TOTAL` ist die Anzahl der Einträge in `CORE`, im Moment 20. Bei einer neuen Version auch `nidan-v1` im Skript am Ende von `index.html` mitändern.
4. Die Schlüssel `nh.*` im localStorage nicht umbenennen, sonst geht der Fortschritt der Leute verloren.
5. Auf `main` hochladen. GitHub Pages baut die Seite in ein, zwei Minuten neu.
   Auf dem Telefon die App einmal mit Internet öffnen, manchmal zweimal.

## Zwei Kopien
Artefakt und App sind getrennte Kopien. Eine Änderung im Artefakt muss hier von Hand nachgezogen werden und umgekehrt.
Welche Kopie die führende ist, entscheidet Robert nach der Prüfung (10.12.2026).
