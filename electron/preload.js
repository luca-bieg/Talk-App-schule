const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('companion',{getSettings:()=>ipcRenderer.invoke('settings:get'),saveSettings:v=>ipcRenderer.invoke('settings:save',v),minimize:()=>ipcRenderer.invoke('window:minimize'),openTechCom:()=>ipcRenderer.invoke('open:techcom')});
