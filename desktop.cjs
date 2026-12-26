'use strict';
const { app, BrowserWindow, Menu, protocol, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, 'docs', 'play');
const checking = process.argv.includes('--kotato-self-test');
const host = 'https://kotato-online.smilingether32.chatgpt.site';
const gameURL = 'kotato://game/';
const types = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.webmanifest':'application/manifest+json',
  '.png':'image/png', '.jpg':'image/jpeg', '.mp3':'audio/mpeg'
};
protocol.registerSchemesAsPrivileged([{
  scheme:'kotato', privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true,corsEnabled:true}
}]);
const files = new Map();
for (const dir of ['', 'icons', 'music']) {
  for (const name of fs.readdirSync(path.join(root,dir))) {
    const mime=types[path.extname(name)];
    if (mime && name!=='sw.js') files.set('/'+(dir?dir+'/':'')+name,mime);
  }
}

function serve(request) {
  const url=new URL(request.url);
  const route=url.pathname==='/'?'/index.html':url.pathname;
  const mime=files.get(route);
  if (url.host!=='game'||!mime) return new Response(null,{status:404});
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
  const headers={'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  let bytes=fs.readFileSync(path.join(root,route.slice(1)));
  if (route==='/install.js') {
    // The installer includes the whole game. No web cache is needed.
    bytes=Buffer.from("globalThis.refreshOfflineStatus=()=>{const label=document.getElementById('offline-ready');if(label)label.textContent='Offline ready';};refreshOfflineStatus();");
  } else if (route==='/rooms.js') {
    const text=bytes.toString('utf8').replace(/^  const server = .+;$/m,'  const server = '+JSON.stringify(host)+';');
    if (!text.includes('  const server = '+JSON.stringify(host)+';')) throw Error('Missing game server configuration');
    bytes=Buffer.from(text);
  }
  if (mime.startsWith('text/html')) {
    headers['Content-Security-Policy']="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self' "+host+"; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
  }
  let status=200;
  if (mime==='audio/mpeg') {
    headers['Accept-Ranges']='bytes';
    const parts=/^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range')||'');
    if (parts && (parts[1]||parts[2])) {
      const length=bytes.length;
      const start=parts[1]? Number(parts[1]):Math.max(0,length-Number(parts[2]));
      const end=parts[1]&&parts[2]? Math.min(length-1,Number(parts[2])):length-1;
      if (start>end) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+length}});
      headers['Content-Range']='bytes '+start+'-'+end+'/'+length;
      bytes=bytes.subarray(start,end+1);
      status=206;
    }
  }
  headers['Content-Length']=String(bytes.length);
  return new Response(request.method==='HEAD'?null:bytes,{headers,status});
}

function openGame(game) {
  const win=new BrowserWindow({
    title:'Kotato',width:1160,height:830,minWidth:480,minHeight:560,
    icon:path.join(root,'icons','icon-512.png'),backgroundColor:'#171916',show:false,
    webPreferences:{session:game,contextIsolation:true,nodeIntegration:false,sandbox:true,webviewTag:false}
  });
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',(event,link)=>{
    const url=new URL(link);
    if (url.protocol==='kotato:' && url.host==='game' && ['/','/index.html','/check.html'].includes(url.pathname))return;
    event.preventDefault();
    if (!checking && ['https://hihihi909.github.io/kotato/support/#connection','https://hihihi909.github.io/kotato/support/#copy'].includes(link)) {
      void shell.openExternal(link);
    }
  });
  win.webContents.on('will-redirect',event=>event.preventDefault());
  if (!checking) win.once('ready-to-show',()=>win.show());
  return win;
}

app.whenReady().then(async()=>{
  if (process.platform!=='darwin') Menu.setApplicationMenu(null);
  const game=session.fromPartition(checking?'kotato-isolated-test':'persist:kotato');
  game.setPermissionRequestHandler((_contents,permission,reply)=>reply(permission==='clipboard-sanitized-write'));
  game.setPermissionCheckHandler((_contents,permission)=>permission==='clipboard-sanitized-write');
  game.protocol.handle('kotato',serve);
  const main=openGame(game);
  if (checking) {
    const timeout=setTimeout(()=>app.exit(2),45000);
    await require('./scripts/desktop-check.cjs')(main,game,gameURL);
    clearTimeout(timeout);
    app.exit(0);
    return;
  }
  await main.loadURL(gameURL);
  app.on('activate',()=>{ if (!BrowserWindow.getAllWindows().length) void openGame(game).loadURL(gameURL); });
}).catch(error=>{console.error(error.message);app.exit(1)});

app.on('window-all-closed',()=>{ if(process.platform!=='darwin')app.quit(); });
