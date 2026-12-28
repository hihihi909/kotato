'use strict';
const {contextBridge,ipcRenderer}=require('electron');
// Only this fixed set of operations is available to the sandboxed game.
contextBridge.exposeInMainWorld('kotatoUpdates',{
  status:()=>ipcRenderer.invoke('kotato:status'),
  check:()=>ipcRenderer.invoke('kotato:check'),
  loaded:()=>ipcRenderer.invoke('kotato:loaded'),
  apply:()=>ipcRenderer.invoke('kotato:apply'),
  google:()=>ipcRenderer.invoke('kotato:google'),
  downloads:()=>ipcRenderer.invoke('kotato:downloads'),
  onChange(callback){
    const send=(_event,value)=>callback(value);
    ipcRenderer.on('kotato:progress',send);
    return ()=>ipcRenderer.removeListener('kotato:progress',send);
  }
});
