const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { io } = require('socket.io-client');
const { spawn } = require('child_process');
let serverStarted = false;
let win, tray, socket, settings = { serverUrl: 'http://localhost:3000', roomCode: '', fohCode: '' }, quitting = false;
const settingsPath = path.join(app.getPath('userData'), 'settings.json');
function loadSettings(){ try { settings = { ...settings, ...JSON.parse(fs.readFileSync(settingsPath,'utf8')) }; } catch {} }
function saveSettings(){ fs.mkdirSync(path.dirname(settingsPath),{recursive:true}); fs.writeFileSync(settingsPath,JSON.stringify(settings,null,2)); }
function startLocalServer(){
  const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(settings.serverUrl);
  if(!local || !settings.roomCode || !settings.fohCode || serverStarted) return;
  process.env.PORT='3000'; process.env.ROOM_CODE=settings.roomCode; process.env.FOH_CODE=settings.fohCode;
  require(path.join(__dirname,'..','server.js'));
  serverStarted = true;
}
function connect(){ if(socket) socket.disconnect(); if(!settings.fohCode) return; startLocalServer(); socket=io(settings.serverUrl,{ reconnection:true, timeout:5000 }); socket.on('connect',()=>socket.emit('companion:register',{fohCode:settings.fohCode},r=>{ if(!r?.ok) notify(r?.error||'Anmeldung fehlgeschlagen'); })); socket.on('connect_error',()=>notify('TECH COM Server nicht erreichbar')); socket.on('companion:execute',runAction); }
function notify(body){ if(tray) tray.displayBalloon({title:'TECH COM Companion',content:body}); }
function runAction(action){
  const apps={notepad:'notepad.exe',calculator:'calc.exe',explorer:'explorer.exe'};
  try {
    if(action.type==='notepad') spawn(apps.notepad,[],{detached:true,stdio:'ignore'}).unref();
    else if(action.type==='calculator') spawn(apps.calculator,[],{detached:true,stdio:'ignore'}).unref();
    else if(action.type==='explorer') spawn(apps.explorer,[],{detached:true,stdio:'ignore'}).unref();
    else if(action.type==='browser') shell.openExternal('https://www.google.com');
    else if(action.type==='hotkey' && action.key==='win+e') spawn('explorer.exe',[],{detached:true,stdio:'ignore'}).unref();
    else if(action.type==='hotkey') {
      const keys={'ctrl+s':'^s','ctrl+z':'^z','ctrl+shift+s':'^+s','alt+tab':'%{TAB}','ctrl+f':'^f','ctrl+p':'^p'};
      const sequence=keys[action.key]; if(!sequence) return;
      const ps=`Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${sequence}')`;
      spawn('powershell.exe',['-NoProfile','-NonInteractive','-WindowStyle','Hidden','-Command',ps],{windowsHide:true,stdio:'ignore'}).unref();
    }
  } catch(err){ notify('Aktion konnte nicht ausgeführt werden: '+err.message); }
}
function createWindow(){ win=new BrowserWindow({width:420,height:340,show:false,resizable:true,autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false}}); win.loadFile(path.join(__dirname,'settings.html')); win.on('close',e=>{ if(!quitting){e.preventDefault();win.hide();} }); }
function createTray(){ const icon=nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAI0lEQVQ4T2NkYGD4z0ABYBw1gGE0DBgYGBgY/jMwMDAwAAALYgEJz3fX5QAAAABJRU5ErkJggg=='); tray=new Tray(icon); tray.setToolTip('TECH COM Companion'); tray.setContextMenu(Menu.buildFromTemplate([{label:'TECH COM Companion öffnen',click:()=>win.show()},{label:'Verbindung neu aufbauen',click:connect},{type:'separator'},{label:'Beenden',click:()=>{quitting=true;app.quit();}}])); tray.on('double-click',()=>win.show()); }
app.whenReady().then(()=>{loadSettings();createWindow();createTray();connect();if(!settings.fohCode || !settings.roomCode) win.show();});
app.on('before-quit',()=>{quitting=true;if(socket)socket.disconnect();});
ipcMain.handle('settings:get',()=>settings);
ipcMain.handle('settings:save',(_e,value)=>{settings.serverUrl=String(value.serverUrl||'').trim().replace(/\/$/,'');settings.fohCode=String(value.fohCode||'').trim();settings.roomCode=String(value.roomCode||'').trim();saveSettings();connect();return {ok:true};});
ipcMain.handle('window:minimize',()=>win.minimize());

ipcMain.handle('open:techcom',()=>shell.openExternal('http://localhost:3000'));
