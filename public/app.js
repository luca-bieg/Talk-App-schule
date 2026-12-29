'use strict';
const $ = id => document.getElementById(id);
const socket = io({ autoConnect: true });
let me = null, members = [], localStream = null, peers = new Map(), muted = false;
const rtcConfig = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

// Navigation between independent tools
const pages = ['intercom','radar','patch','tools'];
function showPage(page){
  pages.forEach(p => { $('page-'+p).classList.toggle('hidden', p!==page); $('nav-'+p).classList.toggle('active',p===page); });
  if(page==='radar') resizeRadarCanvases();
}
pages.forEach(p=>$('nav-'+p).addEventListener('click',()=>showPage(p)));

$('role').addEventListener('change', () => { const foh = $('role').value === 'foh'; $('fohWrap').classList.toggle('hidden', !foh); $('positionWrap').classList.toggle('hidden', foh); });
$('joinBtn').addEventListener('click', join);
$('name').addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
async function join(){
  $('loginError').textContent = '';
  const role = $('role').value, name = $('name').value.trim(), roomCode = $('roomCode').value.trim(), position = role === 'foh' ? 'FOH' : $('position').value.trim();
  if (!name || !roomCode || (role === 'foh' && !$('fohCode').value)) { $('loginError').textContent = 'Bitte fülle alle erforderlichen Felder aus.'; return; }
  $('joinBtn').disabled = true; $('joinBtn').textContent = 'Verbinde …';
  try { localStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }); }
  catch(e) { $('loginError').textContent = 'Mikrofonzugriff fehlt. Bitte erlaube den Zugriff und versuche es erneut.'; $('joinBtn').disabled = false; $('joinBtn').textContent = 'Verbinden'; return; }
  socket.emit('join', { role, name, position, roomCode, fohCode: $('fohCode').value }, async result => {
    if (!result?.ok) { $('loginError').textContent = result?.error || 'Verbindung fehlgeschlagen.'; localStream.getTracks().forEach(t=>t.stop()); localStream=null; $('joinBtn').disabled=false; $('joinBtn').textContent='Verbinden'; return; }
    me = result.self; members = result.members; muted = me.role === 'foh';
    localStream.getAudioTracks().forEach(t => { t.enabled = !muted; });
    $('muteBtn').classList.toggle('hidden', me.role === 'foh'); $('fohPttBtn').classList.toggle('hidden', me.role !== 'foh');
    if (me.role === 'foh') { $('fohPttBtn').textContent = '🎙 Zum Sprechen gedrückt halten'; $('fohPttBtn').classList.remove('pttActive'); socket.emit('set-muted', true); }
    $('login').classList.add('hidden'); $('app').classList.remove('hidden'); $('hello').textContent = `Hallo, ${me.name}`; $('modeLabel').textContent = me.role === 'foh' ? 'FOH-KONTROLLZENTRALE' : 'TECHNIKER'; $('status').textContent='Verbunden'; $('status').classList.replace('offline','online'); renderMembers();
    for (const m of members) if (m.id !== me.id) await makePeer(m.id, me.id < m.id);
  });
}
async function makePeer(id, initiator){
  if (peers.has(id) || !localStream) return;
  const pc = new RTCPeerConnection(rtcConfig); peers.set(id, pc); localStream.getTracks().forEach(track=>pc.addTrack(track, localStream));
  pc.onicecandidate = e => { if(e.candidate) socket.emit('signal',{to:id,data:{candidate:e.candidate}}); };
  pc.ontrack = e => { let audio = document.getElementById('audio-'+id); if(!audio){audio=document.createElement('audio');audio.id='audio-'+id;audio.autoplay=true;audio.playsInline=true;document.body.appendChild(audio);} audio.srcObject=e.streams[0]; audio.play().catch(()=>{}); };
  if(initiator){const offer=await pc.createOffer();await pc.setLocalDescription(offer);socket.emit('signal',{to:id,data:{description:pc.localDescription}});}
}
socket.on('peer-joined', async m => { if(me && m.id !== me.id) await makePeer(m.id, me.id < m.id); });
socket.on('signal', async ({from,data}) => { if(!me)return;let pc=peers.get(from);if(!pc){await makePeer(from,false);pc=peers.get(from);}try{if(data.description){await pc.setRemoteDescription(data.description);if(data.description.type==='offer'){const answer=await pc.createAnswer();await pc.setLocalDescription(answer);socket.emit('signal',{to:from,data:{description:pc.localDescription}});}}else if(data.candidate){await pc.addIceCandidate(data.candidate);}}catch(err){console.warn('WebRTC signaling:',err);} });
socket.on('peer-left', ({id}) => {const pc=peers.get(id);if(pc)pc.close();peers.delete(id);const a=document.getElementById('audio-'+id);if(a)a.remove();});
socket.on('members', list => {members=list;renderMembers();});
socket.on('chat', msg => {const line=document.createElement('div');line.className='bubble';const b=document.createElement('b');b.textContent=msg.fromName;const span=document.createElement('span');span.textContent=' '+msg.text;const time=document.createElement('time');time.textContent=new Date(msg.at).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});line.append(b,span,time);$('chatLog').append(line);$('chatLog').scrollTop=$('chatLog').scrollHeight;});
function renderMembers(){ $('count').textContent=members.length; $('members').replaceChildren();$('recipient').replaceChildren();const all=document.createElement('option');all.value='all';all.textContent='An alle';$('recipient').append(all);for(const m of members){const row=document.createElement('div');row.className='member';const avatar=document.createElement('div');avatar.className='avatar';avatar.textContent=(m.name[0]||'?').toUpperCase();const info=document.createElement('div');info.className='memberInfo';const strong=document.createElement('strong');strong.textContent=m.name+(m.id===me?.id?' (Du)':'');const small=document.createElement('small');small.textContent=m.position;info.append(strong,small);const tag=document.createElement('span');tag.className='roleTag';tag.textContent=m.role==='foh'?'FOH':(m.muted?'Stumm':'TECH');row.append(avatar,info,tag);$('members').append(row);if(m.id!==me?.id){const opt=document.createElement('option');opt.value=m.id;opt.textContent=m.name+' · '+m.position;$('recipient').append(opt);}}}
$('muteBtn').addEventListener('click',()=>{if(!localStream)return;muted=!muted;localStream.getAudioTracks().forEach(t=>t.enabled=!muted);$('muteBtn').textContent=muted?'🔇 Mikrofon aktivieren':'🎙 Mikrofon stummschalten';$('muteBtn').classList.toggle('isMuted',muted);socket.emit('set-muted',muted);});
function setFohTalking(talking){if(!me||me.role!=='foh'||!localStream)return;const active=Boolean(talking);muted=!active;localStream.getAudioTracks().forEach(track=>track.enabled=active);$('fohPttBtn').textContent=active?'🔴 Du sprichst – loslassen zum Stummschalten':'🎙 Zum Sprechen gedrückt halten';$('fohPttBtn').classList.toggle('pttActive',active);socket.emit('set-muted',!active);}
const fohPttBtn=$('fohPttBtn');fohPttBtn.addEventListener('pointerdown',e=>{if(me?.role!=='foh')return;e.preventDefault();try{fohPttBtn.setPointerCapture(e.pointerId);}catch(_){}setFohTalking(true);});['pointerup','pointercancel','lostpointercapture'].forEach(n=>fohPttBtn.addEventListener(n,()=>setFohTalking(false)));window.addEventListener('blur',()=>setFohTalking(false));document.addEventListener('visibilitychange',()=>{if(document.hidden)setFohTalking(false);});
function sendMessage(){const text=$('message').value.trim();if(!text)return;socket.emit('chat',{to:$('recipient').value,text});$('message').value='';}
$('sendBtn').addEventListener('click',sendMessage);$('message').addEventListener('keydown',e=>{if(e.key==='Enter')sendMessage();});
$('leaveBtn').addEventListener('click',()=>{stopRadar();stopTone();for(const pc of peers.values())pc.close();peers.clear();if(localStream)localStream.getTracks().forEach(t=>t.stop());location.reload();});

// Feedback Radar: separate microphone stream, so it does not alter intercom audio.
let radarStream=null, radarContext=null, analyser=null, radarSource=null, radarFrame=0, radarRunning=false, spectrumData=null, waterfallRows=[], candidateSince=new Map(), lastLogged=new Map();
const spectrumCanvas=$('spectrum'), waterfallCanvas=$('waterfall');
function resizeRadarCanvases(){[spectrumCanvas,waterfallCanvas].forEach(c=>{const r=c.getBoundingClientRect();const d=Math.min(window.devicePixelRatio||1,2);if(r.width&&r.height&&(c.width!==Math.round(r.width*d)||c.height!==Math.round(r.height*d))){c.width=Math.round(r.width*d);c.height=Math.round(r.height*d);}});}
window.addEventListener('resize',resizeRadarCanvases);
$('radarStart').addEventListener('click',startRadar);$('radarStop').addEventListener('click',stopRadar);$('clearEvents').addEventListener('click',()=>{$('events').replaceChildren();lastLogged.clear();});
async function startRadar(){
  if(radarRunning)return;
  if(!navigator.mediaDevices?.getUserMedia){$('radarStatus').textContent='Mikrofonzugriff wird von diesem Browser nicht unterstützt.';return;}
  $('radarStart').disabled=true;$('radarStatus').textContent='Mikrofon wird angefragt …';
  try{
    radarStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1},video:false});
    const AC=window.AudioContext||window.webkitAudioContext;radarContext=new AC();await radarContext.resume();radarSource=radarContext.createMediaStreamSource(radarStream);analyser=radarContext.createAnalyser();analyser.fftSize=16384;analyser.smoothingTimeConstant=.35;radarSource.connect(analyser);spectrumData=new Float32Array(analyser.frequencyBinCount);radarRunning=true;
    $('radarStatus').textContent=`Mikrofon aktiv · ${Math.round(radarContext.sampleRate/1000*10)/10} kHz · FFT ${analyser.fftSize}`;$('radarStart').textContent='Radar läuft';$('radarStop').disabled=false;resizeRadarCanvases();drawRadar();
  }catch(err){console.error(err);$('radarStatus').textContent=err.name==='NotAllowedError'?'Mikrofonzugriff verweigert. Bitte in den Browser-Einstellungen erlauben.':'Radar konnte nicht gestartet werden: '+err.message;$('radarStart').disabled=false;}
}
function stopRadar(){radarRunning=false;if(radarFrame)cancelAnimationFrame(radarFrame);radarFrame=0;if(radarStream)radarStream.getTracks().forEach(t=>t.stop());radarStream=null;if(radarSource)try{radarSource.disconnect();}catch(_){}if(radarContext)radarContext.close().catch(()=>{});radarContext=null;analyser=null;radarSource=null;$('radarStart').disabled=false;$('radarStart').textContent='Radar starten';$('radarStop').disabled=true;$('radarStatus').textContent='Radar gestoppt';$('levelValue').textContent='– dBFS';}
function freqToX(f,w){const min=30,max=18000;return (Math.log(Math.max(min,f)/min)/Math.log(max/min))*w;}
function drawRadar(){if(!radarRunning||!analyser)return;radarFrame=requestAnimationFrame(drawRadar);analyser.getFloatFrequencyData(spectrumData);const sr=radarContext.sampleRate, n=analyser.fftSize, binHz=sr/n;let maxDb=-120;
  for(let i=1;i<spectrumData.length;i++)if(spectrumData[i]>maxDb)maxDb=spectrumData[i];$('levelValue').textContent=`${Math.max(-120,maxDb).toFixed(0)} dBFS`;
  const c=spectrumCanvas,ctx=c.getContext('2d'),w=c.width,h=c.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='#0b131d';ctx.fillRect(0,0,w,h);ctx.font=`${11*(window.devicePixelRatio||1)}px sans-serif`;ctx.strokeStyle='#263747';ctx.fillStyle='#8fa2b5';ctx.lineWidth=1;
  [40,100,250,500,1000,2000,5000,10000,16000].forEach(f=>{const x=freqToX(f,w);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();ctx.fillText(f>=1000?(f/1000)+'k':String(f),x+3,h-7);});[-90,-70,-50,-30,-10].forEach(db=>{const y=h-(db+100)/100*h;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();ctx.fillText(db+' dB',4,y-3);});
  ctx.beginPath();let started=false;for(let i=1;i<spectrumData.length;i++){const f=i*binHz;if(f<30||f>18000)continue;const x=freqToX(f,w),y=h-(Math.max(-100,Math.min(0,spectrumData[i]))+100)/100*h;if(!started){ctx.moveTo(x,y);started=true;}else ctx.lineTo(x,y);}ctx.strokeStyle='#65d5a5';ctx.lineWidth=2*(window.devicePixelRatio||1);ctx.stroke();
  const row=new Float32Array(Math.max(1,Math.floor(w/2)));for(let x=0;x<row.length;x++){const f=30*Math.pow(18000/30,x/(row.length-1||1));const idx=Math.min(spectrumData.length-1,Math.max(1,Math.round(f/binHz)));row[x]=spectrumData[idx];}waterfallRows.unshift(row);if(waterfallRows.length>Math.floor(h/2))waterfallRows.pop();const wc=waterfallCanvas,wx=wc.getContext('2d'),ww=wc.width,wh=wc.height;wx.fillStyle='#0b131d';wx.fillRect(0,0,ww,wh);const cellW=ww/row.length,cellH=Math.max(1,wh/waterfallRows.length);waterfallRows.forEach((r,ri)=>{for(let x=0;x<r.length;x++){const v=Math.max(0,Math.min(1,(r[x]+90)/65));const hue=210-v*190;wx.fillStyle=`hsl(${hue},75%,${12+v*48}%)`;wx.fillRect(x*cellW,ri*cellH,cellW+1,cellH+1);}});
  detectFeedback(binHz,sr);
}
function detectFeedback(binHz,sr){
  // Heuristic only: a narrow, prominent tone persisting for ~0.8 s is flagged as a possible feedback tone.
  const now=performance.now(),data=spectrumData;for(let i=8;i<data.length-8;i++){const f=i*binHz;if(f<100||f>12000)continue;const peak=data[i];if(peak<-48||peak<data[i-1]||peak<data[i+1])continue;let sum=0,count=0;for(let j=i-7;j<=i+7;j++){if(Math.abs(j-i)<=2)continue;sum+=data[j];count++;}const floor=sum/count,prom=peak-floor;if(prom<13)continue;const key=Math.round(f/5)*5;if(!candidateSince.has(key))candidateSince.set(key,now);if(now-candidateSince.get(key)>800&&(now-(lastLogged.get(key)||0)>6000)){logFeedback(f,peak,prom);lastLogged.set(key,now);}}
  for(const [key,t] of candidateSince)if(now-t>2500)candidateSince.delete(key);
}
function logFeedback(freq,peak,prom){const item=document.createElement('div');item.className='event';const left=document.createElement('div');const strong=document.createElement('strong');strong.textContent=`${Math.round(freq)} Hz`;const small=document.createElement('small');small.textContent=`Möglicher schmalbandiger Ton · ${new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}`;left.append(strong,small);const badge=document.createElement('span');badge.className='eventBadge';badge.textContent=`${peak.toFixed(0)} dBFS`;item.append(left,badge);$('events').prepend(item);while($('events').children.length>30)$('events').lastElementChild.remove();}

// Simple test-tone generator, started only by an explicit tap.
let toneContext=null,toneOsc=null,toneGain=null;
$('toneStart').addEventListener('click',startTone);$('toneStop').addEventListener('click',stopTone);$('toneFreq').addEventListener('input',()=>$('toneFreqLabel').textContent=Number($('toneFreq').value).toLocaleString('de-DE')+' Hz');$('toneLevel').addEventListener('input',()=>{if(toneGain)toneGain.gain.setTargetAtTime(Number($('toneLevel').value)/100,toneContext.currentTime,.03);$('toneLevelLabel').textContent=$('toneLevel').value+' %';});
async function startTone(){try{const AC=window.AudioContext||window.webkitAudioContext;toneContext=new AC();await toneContext.resume();toneOsc=toneContext.createOscillator();toneGain=toneContext.createGain();toneOsc.type='sine';toneOsc.frequency.value=Number($('toneFreq').value);toneGain.gain.value=Number($('toneLevel').value)/100;toneOsc.connect(toneGain).connect(toneContext.destination);toneOsc.start();$('toneFreq').addEventListener('input',updateToneFreq);$('toneStart').disabled=true;$('toneStop').disabled=false;$('toneWarning').textContent='Signal läuft. Lautstärke zuerst niedrig halten!';}catch(e){$('toneWarning').textContent='Tongenerator konnte nicht gestartet werden: '+e.message;}}
function updateToneFreq(){if(toneOsc)toneOsc.frequency.setTargetAtTime(Number($('toneFreq').value),toneContext.currentTime,.02);}
function stopTone(){if(toneOsc){try{toneOsc.stop();}catch(_){}toneOsc.disconnect();toneOsc=null;}if(toneContext){toneContext.close().catch(()=>{});toneContext=null;}toneGain=null;$('toneStart').disabled=false;$('toneStop').disabled=true;$('toneWarning').textContent='Tongenerator gestoppt.';}


// Patchplan editor: local-first, independent from Intercom and Feedback Radar.
const PATCH_STORAGE_KEY = 'techcom.patchplan.v1';
const patchState = { title: '', inputs: [], outputs: [] };
const patchColors = [
  ['Keine',''],['Rot','#ef5350'],['Orange','#ff9800'],['Gelb','#fdd835'],['Grün','#66bb6a'],
  ['Türkis','#26a69a'],['Blau','#42a5f5'],['Violett','#ab47bc'],['Pink','#ec407a'],['Weiß','#f5f5f5'],['Grau','#90a4ae']
];
const patchFields = {
  inputs: [
    ['name','Quelle / Kanalname','text','z. B. Lead Vocal'],
    ['stagebox','Stagebox','text','A oder C'],
    ['socket','Input','text','z. B. 01'],
    ['console','Mischpult-Kanal','text','z. B. CH 01']
  ],
  outputs: [
    ['name','Ausgang / Mix','text','z. B. Monitor 1'],
    ['destination','Ziel / Verwendung','text','z. B. Wedge Drums'],
    ['stagebox','Stagebox','text','A oder C'],
    ['socket','Output','text','z. B. 01'],
    ['console','Mischpult-Ausgang / Bus','text','z. B. Mix 1']
  ]
};
function patchEscape(value){return String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function loadPatchPlan(){
  try { const saved=JSON.parse(localStorage.getItem(PATCH_STORAGE_KEY)||'null'); if(saved&&typeof saved==='object'){patchState.title=saved.title||'';patchState.inputs=Array.isArray(saved.inputs)?saved.inputs:[];patchState.outputs=Array.isArray(saved.outputs)?saved.outputs:[];} }
  catch(err){console.warn('Patchplan konnte nicht geladen werden:',err);}
  $('patchTitle').value=patchState.title; renderPatchRows('inputs'); renderPatchRows('outputs');
}
function savePatchPlan(){
  patchState.title=$('patchTitle').value;
  try{localStorage.setItem(PATCH_STORAGE_KEY,JSON.stringify(patchState));$('patchSaveState').textContent='✓ Lokal gespeichert · '+new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});}
  catch(err){$('patchSaveState').textContent='Speichern nicht möglich – eventuell ist der Gerätespeicher voll.';}
}
function patchColorOptions(selected){return patchColors.map(([name,color])=>`<option value="${color}" ${selected===color?'selected':''}>${name}</option>`).join('');}
function renderPatchRows(kind){
  const tbody=$(kind==='inputs'?'inputRows':'outputRows'),rows=patchState[kind]; tbody.replaceChildren();
  rows.forEach((row,index)=>{
    const tr=document.createElement('tr');
    const fields=patchFields[kind].map(([key,label,type,placeholder])=>{
      if(key==='stagebox'){
        const value=String(row.stagebox||'').replace(/^stagebox\s*/i,'');
        return `<td data-label="${label}"><div class="stageboxField"><span>Stagebox</span><input type="${type}" data-kind="${kind}" data-index="${index}" data-field="stagebox" aria-label="Stagebox-Kennung" placeholder="${placeholder}" value="${patchEscape(value)}"></div></td>`;
      }
      return `<td data-label="${label}"><input type="${type}" data-kind="${kind}" data-index="${index}" data-field="${key}" aria-label="${label}" placeholder="${placeholder}" value="${patchEscape(row[key]||'')}"></td>`;
    }).join('');
    tr.innerHTML=`<td class="rowNumber">${index+1}</td>${fields}<td data-label="Pultfarbe"><select class="colorSelect" data-kind="${kind}" data-index="${index}" data-field="color" aria-label="Pultfarbe">${patchColorOptions(row.color||'')}</select></td><td class="rowActions"><button type="button" class="removeRow" data-remove-kind="${kind}" data-index="${index}" aria-label="Zeile löschen">×</button></td>`;
    const colorCell=tr.querySelector('.colorSelect'); if(row.color){colorCell.style.borderLeft=`8px solid ${row.color}`;}
    tbody.append(tr);
  });
  $('empty'+(kind==='inputs'?'Inputs':'Outputs')).classList.toggle('hidden',rows.length>0);
}
function addPatchRow(kind){patchState[kind].push({name:'',position:'',stagebox:'',socket:'',console:'',destination:'',color:''});renderPatchRows(kind);savePatchPlan();const inputs=$(kind==='inputs'?'inputRows':'outputRows');const last=inputs.lastElementChild;if(last){const field=last.querySelector('input');if(field)field.focus();}}
document.addEventListener('input',e=>{const el=e.target;if(el.matches('[data-kind][data-field]')){const {kind,index,field}=el.dataset;if(patchState[kind]?.[Number(index)]){patchState[kind][Number(index)][field]=el.value;savePatchPlan();}}});
document.addEventListener('change',e=>{const el=e.target;if(el.matches('.colorSelect')){const {kind,index,field}=el.dataset;patchState[kind][Number(index)][field]=el.value;el.style.borderLeft=el.value?`8px solid ${el.value}`:'';savePatchPlan();}});
document.addEventListener('click',e=>{const btn=e.target.closest('[data-remove-kind]');if(!btn)return;const {removeKind,index}=btn.dataset;patchState[removeKind].splice(Number(index),1);renderPatchRows(removeKind);savePatchPlan();});
$('addInput').addEventListener('click',()=>addPatchRow('inputs'));$('addOutput').addEventListener('click',()=>addPatchRow('outputs'));$('patchTitle').addEventListener('input',savePatchPlan);
function patchCsvCell(v){return '"'+String(v??'').replace(/"/g,'""')+'"';}
function exportPatchCsv(){
  const title=patchState.title||'Patchplan';const lines=[['TECH COM PATCHPLAN',title],[],['INPUTS'],['Nr.','Quelle / Kanalname','Stagebox','Input','Mischpult-Kanal','Pultfarbe']];
  patchState.inputs.forEach((r,i)=>lines.push([i+1,r.name,r.stagebox?`Stagebox ${String(r.stagebox).replace(/^stagebox\s*/i,'')}`:'',r.socket,r.console,patchColors.find(c=>c[1]===(r.color||''))?.[0]||'']));
  lines.push([],['OUTPUTS'],['Nr.','Ausgang / Mix','Ziel / Verwendung','Stagebox','Output','Mischpult-Ausgang / Bus','Pultfarbe']);
  patchState.outputs.forEach((r,i)=>lines.push([i+1,r.name,r.destination,r.stagebox?`Stagebox ${String(r.stagebox).replace(/^stagebox\s*/i,'')}`:'',r.socket,r.console,patchColors.find(c=>c[1]===(r.color||''))?.[0]||'']));
  const csv='\ufeff'+lines.map(row=>row.map(patchCsvCell).join(';')).join('\r\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=(title.replace(/[^a-z0-9äöüß_-]+/gi,'_')||'Patchplan')+'.csv';a.click();URL.revokeObjectURL(url);
}
$('patchExport').addEventListener('click',exportPatchCsv);$('patchPrint').addEventListener('click',()=>window.print());
loadPatchPlan();
