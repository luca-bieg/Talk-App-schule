# TECH COM – Windows Companion

Diese Version ergänzt TECH COM um einen Windows-Companion mit Infobereichsymbol (Tray) und einem ersten Stream-Deck-Modul.

## Enthalten
- bestehende TECH-COM-Web-App (Intercom, Feedback Radar, Patchplan, Werkzeuge)
- Stream-Deck-Seite mit freigegebenen Programmstarts und Tastenkürzeln
- Windows-Companion mit Tray-Symbol; Fenster schließen/minimieren blendet es nur aus
- Companion startet den lokalen TECH-COM-Server automatisch, wenn die Serveradresse `http://localhost:3000` ist
- nur angemeldete FOH-Sockets können Stream-Deck-Aktionen anfordern; der Windows-Companion akzeptiert nur fest definierte Aktionen

## Einmaliger Start aus dem Projektordner (Windows)
1. Installiere Node.js LTS.
2. Entpacke das ZIP in einen festen Ordner.
3. Öffne dort PowerShell oder Terminal und führe aus:
   ```powershell
   npm install
   npm run companion
   ```
4. Beim ersten Start öffnet sich die Companion-Einstellung. Serveradresse auf `http://localhost:3000` lassen und Veranstaltungs-Code sowie FOH-Admin-Code eintragen. Das sind dieselben Codes, die du für TECH COM verwendest.
5. Speichern. Der Companion startet den TECH-COM-Server automatisch. Windows kann beim ersten Start eine Firewall-Freigabe für Node/Electron anfragen; erlaube private Netzwerke.
6. iPad und Samsung müssen im selben lokalen Netzwerk sein. Öffne dort `http://IP-DES-WINDOWS-PC:3000` im Browser und melde dich mit dem Veranstaltungs-Code an. Das Samsung/FOH-Gerät muss den FOH-Modus und FOH-Code verwenden.

## Windows-Installer bauen
Auf einem Windows-PC mit Node.js im Projektordner:
```powershell
npm install
npm run dist
```
Der Installer liegt anschließend unter `dist/TECH-COM-Companion-Setup-1.1.0.exe`.

## Hinweise
- Der Companion muss laufen, damit PC-Aktionen ausgeführt werden.
- Das Schließen des Fensters blendet es in den Infobereich aus. Rechtsklick auf das Tray-Symbol > Beenden stoppt es.
- Der lokale Server verwendet Port 3000. Falls dieser belegt ist, muss der Port vorerst in `electron/main.js` und in der Serveradresse konsistent geändert werden.
- Die Stream-Deck-Aktionen sind bewusst begrenzt (Editor, Rechner, Explorer, Standardbrowser und ausgewählte Tastenkürzel). Beliebige Shell-Befehle oder frei übertragene Dateipfade werden nicht ausgeführt.
- Dies ist ein erster funktionsfähiger Grundausbau. Benutzerdefinierte Seiten/Buttons und ein sauberer Installer-Download sind mögliche nächste Ausbaustufen.
