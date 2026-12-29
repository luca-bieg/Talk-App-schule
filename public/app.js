'use strict';
const $ = id => document.getElementById(id);
const socket = io({ autoConnect: true });
let me = null, members = [], localStream = null, peers = new Map(), muted = false;
const rtcConfig = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
$('role').addEventListener('change', () => { const foh = $('role').value === 'foh'; $('fohWrap').classList.toggle('hidden', !foh); $('positionWrap').classList.toggle('hidden', foh); });
$('joinBtn').addEventListener('click', join);
$('name').addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
async function join(){
  $('loginError').textContent = '';
  const role = $('role').value, name = $('name').value.trim(), roomCode = $('roomCode').value.trim(), position = role === 'foh' ? 'FOH' : $('position').value.trim();
  if (!name || !roomCode || (role === 'foh' && !$('fohCode').value)) { $('loginError').textContent = 'Bitte fülle alle erforderlichen Felder aus.'; return; }
  $('joinBtn').disabled = true; $('joinBtn').textContent = 'Verbinde …';
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
  } catch(e) { $('loginError').textContent = 'Mikrofonzugriff fehlt. Bitte erlaube den Zugriff und versuche es erneut.'; $('joinBtn').disabled = false; $('joinBtn').textContent = 'Verbinden'; return; }
  socket.emit('join', { role, name, position, roomCode, fohCode: $('fohCode').value }, async result => {
    if (!result?.ok) { $('loginError').textContent = result?.error || 'Verbindung fehlgeschlagen.'; localStream.getTracks().forEach(t=>t.stop()); localStream=null; $('joinBtn').disabled=false; $('joinBtn').textContent='Verbinden'; return; }
    me = result.self; members = result.members;
    // FOH startet grundsätzlich stumm und sendet nur während Push-to-Talk.
    muted = me.role === 'foh';
    localStream.getAudioTracks().forEach(t => { t.enabled = !muted; });
    $('muteBtn').classList.toggle('hidden', me.role === 'foh');
    $('fohPttBtn').classList.toggle('hidden', me.role !== 'foh');
    if (me.role === 'foh') {
      $('fohPttBtn').textContent = '🎙 Zum Sprechen gedrückt halten';
      $('fohPttBtn').classList.remove('pttActive');
      socket.emit('set-muted', true);
    }
    $('login').classList.add('hidden'); $('app').classList.remove('hidden'); $('hello').textContent = `Hallo, ${me.name}`; $('modeLabel').textContent = me.role === 'foh' ? 'FOH-KONTROLLZENTRALE' : 'TECHNIKER'; $('status').textContent='Verbunden'; $('status').classList.replace('offline','online'); renderMembers();
    for (const m of members) if (m.id !== me.id) await makePeer(m.id, me.id < m.id);
  });
}
async function makePeer(id, initiator){
  if (peers.has(id) || !localStream) return;
  const pc = new RTCPeerConnection(rtcConfig); peers.set(id, pc);
  localStream.getTracks().forEach(track=>pc.addTrack(track, localStream));
  pc.onicecandidate = e => { if(e.candidate) socket.emit('signal',{to:id,data:{candidate:e.candidate}}); };
  pc.ontrack = e => { let audio = document.getElementById('audio-'+id); if(!audio){audio=document.createElement('audio');audio.id='audio-'+id;audio.autoplay=true;audio.playsInline=true;document.body.appendChild(audio);} audio.srcObject=e.streams[0]; audio.play().catch(()=>{}); };
  pc.onconnectionstatechange = () => { if(['failed','closed','disconnected'].includes(pc.connectionState)) { /* Keep entry visible; network may recover. */ } };
  if(initiator){const offer=await pc.createOffer();await pc.setLocalDescription(offer);socket.emit('signal',{to:id,data:{description:pc.localDescription}});}
}
socket.on('peer-joined', async m => { if(me && m.id !== me.id) await makePeer(m.id, me.id < m.id); });
socket.on('signal', async ({from,data}) => {
  if(!me) return;
  let pc=peers.get(from); if(!pc) { await makePeer(from,false); pc=peers.get(from); }
  try { if(data.description){await pc.setRemoteDescription(data.description);if(data.description.type==='offer'){const answer=await pc.createAnswer();await pc.setLocalDescription(answer);socket.emit('signal',{to:from,data:{description:pc.localDescription}});}} else if(data.candidate){await pc.addIceCandidate(data.candidate);} } catch(err){console.warn('WebRTC signaling:',err);}
});
socket.on('peer-left', ({id}) => { const pc=peers.get(id);if(pc)pc.close();peers.delete(id);const a=document.getElementById('audio-'+id);if(a)a.remove(); });
socket.on('members', list => {members=list;renderMembers();});
socket.on('chat', msg => { const line=document.createElement('div');line.className='bubble';const b=document.createElement('b');b.textContent=msg.fromName;const span=document.createElement('span');span.textContent=' '+msg.text;const time=document.createElement('time');time.textContent=new Date(msg.at).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});line.append(b,span,time);$('chatLog').append(line);$('chatLog').scrollTop=$('chatLog').scrollHeight; });
function renderMembers(){ $('count').textContent=members.length; $('members').replaceChildren();$('recipient').replaceChildren();const all=document.createElement('option');all.value='all';all.textContent='An alle';$('recipient').append(all);for(const m of members){const row=document.createElement('div');row.className='member';const avatar=document.createElement('div');avatar.className='avatar';avatar.textContent=(m.name[0]||'?').toUpperCase();const info=document.createElement('div');info.className='memberInfo';const strong=document.createElement('strong');strong.textContent=m.name+(m.id===me?.id?' (Du)':'');const small=document.createElement('small');small.textContent=m.position;info.append(strong,small);const tag=document.createElement('span');tag.className='roleTag';tag.textContent=m.role==='foh'?'FOH':(m.muted?'Stumm':'TECH');row.append(avatar,info,tag);$('members').append(row);if(m.id!==me?.id){const opt=document.createElement('option');opt.value=m.id;opt.textContent=m.name+' · '+m.position;$('recipient').append(opt);}}}
$('muteBtn').addEventListener('click',()=>{if(!localStream)return;muted=!muted;localStream.getAudioTracks().forEach(t=>t.enabled=!muted);$('muteBtn').textContent=muted?'🔇 Mikrofon aktivieren':'🎙 Mikrofon stummschalten';$('muteBtn').classList.toggle('isMuted',muted);socket.emit('set-muted',muted);});

// FOH Push-to-Talk: Mikrofon nur solange die Taste gehalten wird.
function setFohTalking(talking) {
  if (!me || me.role !== 'foh' || !localStream) return;
  const active = Boolean(talking);
  muted = !active;
  localStream.getAudioTracks().forEach(track => { track.enabled = active; });
  $('fohPttBtn').textContent = active ? '🔴 Du sprichst – loslassen zum Stummschalten' : '🎙 Zum Sprechen gedrückt halten';
  $('fohPttBtn').classList.toggle('pttActive', active);
  socket.emit('set-muted', !active);
}
const fohPttBtn = $('fohPttBtn');
fohPttBtn.addEventListener('pointerdown', e => {
  if (me?.role !== 'foh') return;
  e.preventDefault();
  try { fohPttBtn.setPointerCapture(e.pointerId); } catch (_) {}
  setFohTalking(true);
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(eventName => {
  fohPttBtn.addEventListener(eventName, () => setFohTalking(false));
});
window.addEventListener('blur', () => setFohTalking(false));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) setFohTalking(false);
});
function sendMessage(){const text=$('message').value.trim();if(!text)return;socket.emit('chat',{to:$('recipient').value,text});$('message').value='';}
$('sendBtn').addEventListener('click',sendMessage);$('message').addEventListener('keydown',e=>{if(e.key==='Enter')sendMessage();});
$('leaveBtn').addEventListener('click',()=>{for(const pc of peers.values())pc.close();peers.clear();if(localStream)localStream.getTracks().forEach(t=>t.stop());location.reload();});
