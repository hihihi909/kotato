'use strict';

const { app, BrowserWindow, Menu } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const gamePath = path.join(__dirname, 'index.html');
const gameURL = pathToFileURL(gamePath).href;

function openGame() {
  const game = new BrowserWindow({
    title: 'Kotato — Spore Siege',
    width: 1160,
    height: 830,
    minWidth: 480,
    minHeight: 560,
    backgroundColor: '#191129',
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });

  game.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  game.webContents.on('will-navigate', (event, url) => {
    if (url !== gameURL) event.preventDefault();
  });
  game.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  game.once('ready-to-show', () => game.show());
  game.loadFile(gamePath).catch(error => {
    console.error('Kotato could not load:', error.message);
    app.exit(1);
  });
}

app.whenReady().then(() => {
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  openGame();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) openGame(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
