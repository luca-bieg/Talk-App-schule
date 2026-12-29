# TECH COM – Schulversion 1.2

Private WebRTC intercom for a small school tech team. The browser audio is peer-to-peer where the network allows it; the Node.js server handles login checks, room membership, chat and WebRTC signaling.

## Render setup
Create a Node Web Service connected to this repository.
- Build command: `npm install`
- Start command: `npm start`
- Environment variables (required):
  - `ROOM_CODE`: shared event access code for all users
  - `FOH_CODE`: separate secret code for the FOH control center

Use long, unique codes. Do not put codes into source files or share the FOH code with technicians. The server refuses to start if either variable is missing.

## Notes / limitations
- HTTPS is required for microphone access; Render provides HTTPS.
- Audio uses WebRTC mesh with a public STUN server. Some networks require a TURN relay; without TURN, some devices may fail to connect.
- Mesh audio scales poorly as participant count grows. Test with your actual devices and Wi-Fi before relying on it.
- iOS may suspend browser audio when the app is backgrounded or the screen locks. Keep the page in the foreground and prevent auto-lock during use.
- This is a prototype, not safety-critical professional intercom equipment. Keep a backup communication method.
