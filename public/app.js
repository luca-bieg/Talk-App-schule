const socket = io();
const $ = id => document.getElementById(id);
let self = null, localStream = null, muted = false;
const peers = new Map();
const audioEls = new Map();
const rtcConfig = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

function setStatus(ok, text) {
  $("status").className = "status " + (ok ? "online" : "offline");
  $("status").innerHTML = `<i></i>${text}`;
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

$("joinForm").addEventListener("submit", async e => {
  e.preventDefault();
  const name = $("name").value.trim(), position = $("position").value.trim(), room = $("room").value.trim();
  if (!name || !position || !room) return;
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation:true, noiseSuppression:true, autoGainControl:true }, video:false });
  } catch (err) {
    alert("Mikrofonzugriff nicht möglich. Bitte erlaube den Mikrofonzugriff und öffne TECH COM über HTTPS.");
    return;
  }
  self = { name, position, room, role: $("role").value };
  $("joinScreen").hidden = true; $("mainScreen").hidden = false; $("roomLabel").textContent = room;
  setStatus(true, "Verbinde…");
  socket.emit("join-room", self);
});

socket.on("connect", () => { if (self) socket.emit("join-room", self); });
socket.on("room-peers", async list => {
  for (const p of list) await makePeer(p.id, true);
  setStatus(true, "Verbunden");
});
socket.on("peer-joined", async p => { await makePeer(p.id, false); });
socket.on("peer-left", id => {
  if (peers.has(id)) { peers.get(id).close(); peers.delete(id); }
  if (audioEls.has(id)) { audioEls.get(id).remove(); audioEls.delete(id); }
  renderMembers(lastMembers.filter(m => m.id !== id));
});
socket.on("member-list", list => { lastMembers = list; renderMembers(list); setStatus(true, "Verbunden"); });
let lastMembers = [];

async function makePeer(id, initiator) {
  if (peers.has(id) || !localStream) return;
  const pc = new RTCPeerConnection(rtcConfig); peers.set(id, pc);
  localStream.getTracks().forEach(t => pc.addTrack(t, localStream));
  pc.onicecandidate = e => { if (e.candidate) socket.emit("ice-candidate", { to:id, data:e.candidate }); };
  pc.ontrack = e => {
    let audio = audioEls.get(id);
    if (!audio) { audio = document.createElement("audio"); audio.autoplay = true; audio.playsInline = true; document.body.appendChild(audio); audioEls.set(id,audio); }
    audio.srcObject = e.streams[0]; audio.play().catch(()=>{});
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "failed") setStatus(false, "Audioverbindung fehlgeschlagen");
  };
  if (initiator) {
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
    socket.emit("offer", { to:id, data:pc.localDescription });
  }
}
socket.on("offer", async ({from,data}) => {
  if (!peers.has(from)) await makePeer(from,false);
  const pc = peers.get(from); if (!pc) return;
  await pc.setRemoteDescription(data);
  const answer = await pc.createAnswer(); await pc.setLocalDescription(answer);
  socket.emit("answer", {to:from,data:pc.localDescription});
});
socket.on("answer", async ({from,data}) => { const pc=peers.get(from); if(pc) await pc.setRemoteDescription(data); });
socket.on("ice-candidate", async ({from,data}) => {
  const pc=peers.get(from); if(pc) { try { await pc.addIceCandidate(data); } catch(e) { console.warn(e); } }
});

function renderMembers(list) {
  $("count").textContent = `${list.length} online`;
  $("members").innerHTML = "";
  $("chatTo").innerHTML = '<option value="">An alle</option>';
  list.forEach(m => {
    const isMe = m.id === socket.id;
    const btn = document.createElement("button");
    btn.className = "member" + (isMe ? " active" : "");
    btn.innerHTML = `<div class="avatar">${escapeHtml((m.name||"?").slice(0,1).toUpperCase())}</div><div class="member-info"><div class="member-name">${escapeHtml(m.name)}${isMe?" (Du)":""}</div><div class="member-position">${escapeHtml(m.position)}</div></div><span class="tag">${m.role==="foh"?"FOH":"TECH"}</span>`;
    if (!isMe) btn.addEventListener("click", () => {
      $("chatTo").value = m.id;
      $("chatInput").focus();
      $("callBanner").hidden = false;
      $("callBanner").textContent = `Direktverbindung zu ${m.name} · Audio läuft im Conference-Modus weiterhin für alle.`;
      setTimeout(() => $("callBanner").hidden = true, 3500);
    });
    $("members").appendChild(btn);
    if (!isMe) { const opt=document.createElement("option"); opt.value=m.id; opt.textContent=`${m.name} · ${m.position}`; $("chatTo").appendChild(opt); }
  });
}

$("muteBtn").addEventListener("click", () => {
  muted = !muted;
  localStream?.getAudioTracks().forEach(t => t.enabled = !muted);
  $("muteBtn").textContent = muted ? "Mikrofon aktivieren" : "Mikrofon stummschalten";
  $("muteBtn").classList.toggle("muted", muted);
});
$("chatForm").addEventListener("submit", e => {
  e.preventDefault(); const message=$("chatInput").value.trim(); if(!message) return;
  socket.emit("chat-message", { to:$("chatTo").value || null, message }); $("chatInput").value="";
});
socket.on("chat-message", msg => {
  const el=document.createElement("div"); el.className="message"+(msg.own?" own":"");
  const time=new Date(msg.time).toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"});
  el.innerHTML=`<strong>${escapeHtml(msg.name)} · ${escapeHtml(msg.position)}</strong><p>${escapeHtml(msg.message)}</p><time>${time}</time>`;
  $("messages").appendChild(el); $("messages").scrollTop=$("messages").scrollHeight;
});
$("leaveBtn").addEventListener("click", () => {
  socket.disconnect(); peers.forEach(p=>p.close()); peers.clear();
  localStream?.getTracks().forEach(t=>t.stop()); audioEls.forEach(a=>a.remove()); audioEls.clear();
  self=null; $("mainScreen").hidden=true; $("joinScreen").hidden=false; setStatus(false,"Nicht verbunden");
});
if ("serviceWorker" in navigator) window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
