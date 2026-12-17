'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'docs', 'iphone');
fs.mkdirSync(output, { recursive: true });

const gameFiles = ['style.css', 'mini-rules.js', 'game.js', 'LICENSE-BROTATO-MINI.txt'];
for (const name of gameFiles) fs.copyFileSync(path.join(root, name), path.join(output, name));
const installFiles = ['manifest.webmanifest', 'install.js', 'install.css', 'icon-192.png', 'icon-512.png'];
for (const name of installFiles) {
  fs.copyFileSync(path.join(root, 'iphone', name), path.join(output, name));
}

const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const metadata = `  <link rel="manifest" href="manifest.webmanifest">
  <link rel="apple-touch-icon" href="icon-192.png">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black">
  <link rel="stylesheet" href="install.css">
  <script defer src="install.js"></script>`;
const instructions = `    <details class="install-guide">
      <summary>Install Kotato on iPhone</summary>
      <p>Open this page in Safari. Tap <strong>Share</strong>, choose <strong>Add to Home Screen</strong>, turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.</p>
      <p>Open Kotato from your Home Screen once while online to prepare it for offline play.</p>
    </details>`;

if (!index.includes('</head>') || !index.includes('<main class="cabinet">')) {
  throw new Error('The game page changed. Update the iPhone page insertion points.');
}
const page = index.replace('</head>', `${metadata}\n</head>`)
  .replace('<main class="cabinet">', `<main class="cabinet">\n${instructions}`);
fs.writeFileSync(path.join(output, 'index.html'), page, 'utf8');
const worker = fs.readFileSync(path.join(root, 'iphone', 'sw.js'), 'utf8');
const hash = createHash('sha256').update(worker).update(page);
for (const name of [...gameFiles, ...installFiles]) hash.update(fs.readFileSync(path.join(output, name)));
fs.writeFileSync(path.join(output, 'sw.js'), worker.replace('__CACHE_VERSION__', hash.digest('hex').slice(0, 16)), 'utf8');
