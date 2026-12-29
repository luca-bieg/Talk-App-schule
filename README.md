# TECH COM – Schulversion

Eine kleine Intercom-Web-App für eine einzelne Veranstaltungstechnikgruppe.

## Wie funktioniert die Verbindung?
- Audio läuft über WebRTC direkt zwischen den Geräten (Peer-to-Peer).
- Der Node.js-Server vermittelt nur Signalisierungsdaten (wer verbindet sich mit wem).
- STUN hilft bei der direkten Verbindung. Manche Netzwerke blockieren direkte Verbindungen; dafür wäre später ein TURN-Server nötig.
- Diese Version nutzt ein Mesh: Jedes Gerät baut eine Verbindung zu jedem anderen Gerät auf. Für kleine Teams geeignet, aber nicht für große Gruppen.

## Lokal starten
Voraussetzung: Node.js 18 oder neuer.

```bash
npm install
npm start
```
Dann `http://localhost:3000` öffnen.

**Mikrofonzugriff:** Im Browser funktioniert `getUserMedia` normalerweise nur über HTTPS oder `localhost`. Für mehrere Handys/iPads muss die App daher auf einem HTTPS-fähigen Host laufen.

## Auf dem iPad installieren
1. TECH COM in Safari über die HTTPS-Adresse öffnen.
2. Teilen → „Zum Home-Bildschirm“.
3. Mikrofonzugriff erlauben.
4. Safari/PWA während der Veranstaltung im Vordergrund lassen. iPadOS kann Hintergrund-Web-Apps und deren Audioverbindungen pausieren.

## Wichtige Grenzen
- Nicht ohne Signalisierungsserver: Audio ist direkt, der Verbindungsaufbau benötigt aber einen Server.
- Nur STUN ist enthalten. Bei manchen Mobilfunk-/WLAN-Konstellationen klappt P2P nicht; TURN wäre dann nötig.
- Keine Anmeldung mit Passwort, keine Verschlüsselung der Chat-Nachrichten auf Anwendungsebene, keine Moderations- oder Missbrauchsschutzfunktionen.
- WebRTC verschlüsselt Medienverbindungen transportseitig, trotzdem ist dies ein Prototyp und keine geprüfte sicherheitskritische Intercom-Anlage.
- Mesh-Verbindungen belasten jedes Gerät mit zunehmender Teilnehmerzahl. Für einen kleinen Testkreis verwenden und bei wichtigen Veranstaltungen ein bewährtes Intercom-System als Rückfallebene behalten.

## Deploy
Auf einem Node.js-Host deployen, der WebSocket-Verbindungen unterstützt. HTTPS ist für Mikrofonzugriff erforderlich. Der Dienst muss dauerhaft laufen; ein kostenloser Host mit Schlafmodus kann den Verbindungsaufbau verzögern.
