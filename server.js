const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
const PORT = process.env.PORT || 3000;

app.use(express.static("public"));
app.get("/health", (_req, res) => res.json({ ok: true }));

// Der Server vermittelt nur Signalisierungsdaten. Audio läuft per WebRTC direkt
// zwischen den Endgeräten, soweit deren Netzwerke das zulassen.
io.on("connection", (socket) => {
  socket.on("join-room", ({ room, name, position, role }) => {
    room = String(room || "").trim().slice(0, 32);
    name = String(name || "").trim().slice(0, 32);
    position = String(position || "").trim().slice(0, 40);
    role = role === "foh" ? "foh" : "tech";
    if (!room || !name || !position) return;

    socket.data = { room, name, position, role };
    socket.join(room);

    const peers = [...(io.sockets.adapter.rooms.get(room) || [])]
      .filter(id => id !== socket.id)
      .map(id => {
        const s = io.sockets.sockets.get(id);
        return s ? { id, name: s.data.name, position: s.data.position, role: s.data.role } : null;
      }).filter(Boolean);

    socket.emit("room-peers", peers);
    socket.to(room).emit("peer-joined", {
      id: socket.id, name, position, role
    });
    io.to(room).emit("member-list", getMembers(room));
  });

  for (const event of ["offer", "answer", "ice-candidate"]) {
    socket.on(event, ({ to, data }) => {
      if (!socket.data?.room || !to) return;
      const target = io.sockets.sockets.get(to);
      if (!target || target.data?.room !== socket.data.room) return;
      io.to(to).emit(event, { from: socket.id, data });
    });
  }

  socket.on("chat-message", ({ to, message }) => {
    if (!socket.data?.room) return;
    const payload = {
      from: socket.id, name: socket.data.name,
      position: socket.data.position,
      message: String(message || "").trim().slice(0, 500),
      time: new Date().toISOString()
    };
    if (!payload.message) return;
    if (to && io.sockets.sockets.get(to)?.data?.room === socket.data.room) {
      io.to(to).emit("chat-message", payload);
      socket.emit("chat-message", { ...payload, own: true });
    } else {
      io.to(socket.data.room).emit("chat-message", { ...payload, own: socket.id === payload.from });
    }
  });

  socket.on("disconnect", () => {
    const room = socket.data?.room;
    if (room) {
      socket.to(room).emit("peer-left", socket.id);
      io.to(room).emit("member-list", getMembers(room));
    }
  });
});

function getMembers(room) {
  return [...(io.sockets.adapter.rooms.get(room) || [])].map(id => {
    const s = io.sockets.sockets.get(id);
    return s ? { id, name: s.data.name, position: s.data.position, role: s.data.role } : null;
  }).filter(Boolean);
}

server.listen(PORT, () => console.log(`TECH COM läuft auf Port ${PORT}`));