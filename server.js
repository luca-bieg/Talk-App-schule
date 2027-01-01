'use strict';
const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: false }, maxHttpBufferSize: 1e6 });
const PORT = process.env.PORT || 3000;
const ROOM_CODE = process.env.ROOM_CODE;
const FOH_CODE = process.env.FOH_CODE;
if (!ROOM_CODE || !FOH_CODE) {
  console.error('Bitte ROOM_CODE und FOH_CODE als Umgebungsvariablen setzen.');
  process.exit(1);
}

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
app.get('/health', (_req, res) => res.json({ ok: true, service: 'TECH COM' }));
const members = new Map();
const companions = new Set();
const ROOM = 'tech-com-main';
const safeText = (value, max = 80) => String(value || '').trim().replace(/[<>]/g, '').slice(0, max);
function publicMember(m) { return { id: m.id, name: m.name, position: m.position, role: m.role, muted: !!m.muted, joinedAt: m.joinedAt }; }
function broadcastMembers() { io.to(ROOM).emit('members', [...members.values()].map(publicMember)); }

io.on('connection', socket => {
  // Windows Companion registriert sich separat mit dem FOH-Code.
  socket.on('companion:register', (payload = {}, ack = () => {}) => {
    if (String(payload.fohCode || '') !== FOH_CODE) return ack({ ok: false, error: 'FOH-Code falsch.' });
    socket.data.companion = true;
    companions.add(socket.id);
    ack({ ok: true });
    io.to(ROOM).emit('companion:status', { online: true });
  });
  socket.on('streamdeck:action', (payload = {}, ack = () => {}) => {
    if (!socket.data.joined || socket.data.role !== 'foh') return ack({ ok: false, error: 'Nur FOH darf PC-Aktionen auslösen.' });
    const allowed = ['notepad','calculator','explorer','browser','hotkey'];
    if (!allowed.includes(payload.type)) return ack({ ok: false, error: 'Aktion nicht erlaubt.' });
    if (payload.type === 'hotkey' && !['ctrl+s','ctrl+z','ctrl+shift+s','alt+tab','win+e','ctrl+f','ctrl+p'].includes(payload.key)) return ack({ ok: false, error: 'Tastenkombination nicht freigegeben.' });
    const targets = [...companions];
    if (!targets.length) return ack({ ok: false, error: 'Windows Companion ist nicht verbunden.' });
    targets.forEach(id => io.to(id).emit('companion:execute', { type: payload.type, key: payload.key }));
    ack({ ok: true });
  });
  socket.on('join', (payload = {}, ack = () => {}) => {
    if (socket.data.joined) return ack({ ok: false, error: 'Du bist bereits verbunden.' });
    const roomCode = String(payload.roomCode || '');
    const role = payload.role === 'foh' ? 'foh' : 'tech';
    const name = safeText(payload.name, 28);
    const position = safeText(payload.position, 32);
    if (roomCode !== ROOM_CODE) return ack({ ok: false, error: 'Der Veranstaltungs-Code ist falsch.' });
    if (!name) return ack({ ok: false, error: 'Bitte gib einen Namen ein.' });
    if (role === 'foh' && String(payload.fohCode || '') !== FOH_CODE) return ack({ ok: false, error: 'Der FOH-Code ist falsch.' });
    socket.data.joined = true;
    socket.data.role = role;
    socket.data.name = name;
    socket.join(ROOM);
    const member = { id: socket.id, name, position: position || (role === 'foh' ? 'FOH' : 'Technik'), role, muted: false, joinedAt: Date.now() };
    members.set(socket.id, member);
    ack({ ok: true, self: publicMember(member), members: [...members.values()].map(publicMember) });
    socket.emit('companion:status', { online: companions.size > 0 });
    socket.to(ROOM).emit('peer-joined', publicMember(member));
    broadcastMembers();
  });

  socket.on('signal', ({ to, data } = {}) => {
    if (!socket.data.joined || typeof to !== 'string' || !members.has(to)) return;
    io.to(to).emit('signal', { from: socket.id, data });
  });
  socket.on('chat', ({ to, text } = {}) => {
    if (!socket.data.joined) return;
    const body = safeText(text, 500);
    if (!body) return;
    const msg = { from: socket.id, fromName: socket.data.name, text: body, at: Date.now() };
    if (to === 'all') io.to(ROOM).emit('chat', msg);
    else if (members.has(to)) io.to(to).emit('chat', msg);
  });
  socket.on('set-muted', muted => {
    const m = members.get(socket.id);
    if (!m) return;
    m.muted = !!muted;
    broadcastMembers();
  });
  socket.on('disconnect', () => {
    if (companions.has(socket.id)) { companions.delete(socket.id); io.to(ROOM).emit('companion:status', { online: companions.size > 0 }); }
    if (!members.has(socket.id)) return;
    members.delete(socket.id);
    socket.to(ROOM).emit('peer-left', { id: socket.id });
    broadcastMembers();
  });
});

server.listen(PORT, () => console.log(`TECH COM läuft auf Port ${PORT}`));
