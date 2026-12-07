#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { ROOT } from './lib/tokens.mjs';

const args = process.argv.slice(2);
const shouldSync = args.includes('--sync');
const noOpen = args.includes('--no-open');
const portArg = args.find((a) => a.startsWith('--port='));
const preferredPort = portArg ? Number.parseInt(portArg.split('=')[1], 10) : 4173;

const MIME_TYPES = {
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
};

function ensureBuilt() {
  if (shouldSync) {
    console.log('[ARISE] Syncing live GitHub telemetry...');
    execFileSync(process.execPath, ['scripts/fetch.mjs'], { cwd: ROOT, stdio: 'inherit' });
    console.log('[ARISE] Rebuilding profile SVGs and README...');
    execFileSync(process.execPath, ['scripts/build.mjs', '--no-social'], { cwd: ROOT, stdio: 'inherit' });
    return;
  }
  const hasReadme = fs.existsSync(path.join(ROOT, 'README.md'));
  const hasHero = fs.existsSync(path.join(ROOT, 'assets', 'hero.svg'));
  if (!hasReadme || !hasHero) {
    console.log('[ARISE] Missing built assets — running initial build...');
    execFileSync(process.execPath, ['scripts/build.mjs', '--no-social'], { cwd: ROOT, stdio: 'inherit' });
  }
}

function renderShellHtml() {
  const readmeRaw = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const readmeBody = readmeRaw.replace(
    /<a\b([^>]*href="https?:\/\/[^"]*"[^>]*)>/gi,
    '<a $1 target="_blank" rel="noopener noreferrer">',
  );

  let syncMeta = 'local build';
  try {
    const profile = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'profile.json'), 'utf8'));
    syncMeta = `${profile.lastSyncDate || ''} · ${Number(profile.totalCommits12Mo || 0).toLocaleString('en-US')} commits / 12 mo`;
  } catch {
    // ignore missing profile.json
  }

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>ARISE // narayan-nkj — INK & SIGNAL Local Preview</title>
  <style>
    :root {
      --page-bg: #0d1117;
      --frame-bg: #0d1117;
      --frame-border: #30363d;
      --bar-bg: #161b22;
      --bar-text: #e6edf3;
      --bar-muted: #8b949e;
      --accent: #ff4655;
    }
    html[data-theme="light"] {
      --page-bg: #ffffff;
      --frame-bg: #ffffff;
      --frame-border: #d0d7de;
      --bar-bg: #f6f8fa;
      --bar-text: #1f2328;
      --bar-muted: #656d76;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--page-bg);
      color: var(--bar-text);
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      transition: background 150ms ease;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 100;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 20px;
      background: var(--bar-bg);
      border-bottom: 1px solid var(--frame-border);
      font-size: 12px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      letter-spacing: 0.08em;
    }
    .dot {
      width: 8px;
      height: 8px;
      background: var(--accent);
      display: inline-block;
    }
    .meta {
      color: var(--bar-muted);
      font-weight: 400;
    }
    .controls {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    button {
      background: transparent;
      color: var(--bar-text);
      border: 1px solid var(--frame-border);
      padding: 5px 10px;
      font-family: inherit;
      font-size: 11px;
      letter-spacing: 0.06em;
      cursor: pointer;
    }
    button:hover { border-color: var(--accent); }
    button.active {
      background: var(--accent);
      color: #0b0f14;
      border-color: var(--accent);
      font-weight: 700;
    }
    .wrap {
      max-width: 928px;
      margin: 24px auto 56px;
      padding: 24px;
      border: 1px solid var(--frame-border);
      border-radius: 6px;
      background: var(--frame-bg);
      transition: max-width 180ms ease;
    }
    html[data-viewport="mobile"] .wrap {
      max-width: 392px;
      padding: 16px;
    }
    .wrap p { margin: 0 0 12px; }
    .wrap p:last-child { margin-bottom: 0; }
    .wrap img { display: inline-block; height: auto; max-width: 100%; vertical-align: middle; }
    .wrap a[href="#_"] { cursor: default; }
    .wrap p[align="right"] a { margin-left: 6px; text-decoration: none; }
    .wrap p[align="center"] a { margin: 0 3px; text-decoration: none; }
  </style>
</head>
<body>
  <header class="toolbar">
    <div class="brand">
      <span class="dot"></span>
      <span>ARISE // NARAYAN PROFILE</span>
      <span class="meta">${syncMeta}</span>
    </div>
    <div class="controls">
      <button id="btn-dark" class="active" onclick="setTheme('dark')">DARK #0D1117</button>
      <button id="btn-light" onclick="setTheme('light')">LIGHT #FFFFFF</button>
      <button id="btn-desktop" class="active" onclick="setViewport('desktop')">DESKTOP 900PX</button>
      <button id="btn-mobile" onclick="setViewport('mobile')">MOBILE 360PX</button>
      <button id="btn-rebuild" onclick="rebuildAssets()">REBUILD</button>
    </div>
  </header>
  <main class="wrap">
    ${readmeBody}
  </main>
  <script>
    function setTheme(theme) {
      document.documentElement.setAttribute('data-theme', theme);
      document.getElementById('btn-dark').classList.toggle('active', theme === 'dark');
      document.getElementById('btn-light').classList.toggle('active', theme === 'light');
    }
    function setViewport(vp) {
      document.documentElement.setAttribute('data-viewport', vp);
      document.getElementById('btn-desktop').classList.toggle('active', vp === 'desktop');
      document.getElementById('btn-mobile').classList.toggle('active', vp === 'mobile');
    }
    async function rebuildAssets() {
      const btn = document.getElementById('btn-rebuild');
      btn.textContent = 'BUILDING...';
      btn.disabled = true;
      try {
        const res = await fetch('/api/rebuild', { method: 'POST' });
        if (res.ok) location.reload();
      } finally {
        btn.textContent = 'REBUILD';
        btn.disabled = false;
      }
    }
  </script>
</body>
</html>`;
}

function handleRequest(req, res) {
  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const pathname = decodeURIComponent(reqUrl.pathname);

  if (pathname === '/' || pathname === '/index.html') {
    const html = renderShellHtml();
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
    return;
  }

  if (pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ status: 'ok', project: 'Narayan' }));
    return;
  }

  if (pathname === '/api/rebuild' && req.method === 'POST') {
    try {
      execFileSync(process.execPath, ['scripts/build.mjs', '--no-social'], { cwd: ROOT, stdio: 'inherit' });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
    return;
  }

  if (pathname.startsWith('/assets/')) {
    const assetsRoot = path.resolve(ROOT, 'assets');
    const rel = pathname.slice('/assets/'.length);
    const target = path.resolve(assetsRoot, rel);
    if (!target.startsWith(assetsRoot + path.sep) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(target).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' });
    fs.createReadStream(target).pipe(res);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
}

function listenOnAvailablePort(server, startPort, maxTries = 20) {
  return new Promise((resolve, reject) => {
    let port = startPort;
    const tryListen = () => {
      server.once('error', (err) => {
        if (err.code === 'EADDRINUSE' && port < startPort + maxTries) {
          port += 1;
          tryListen();
        } else {
          reject(err);
        }
      });
      server.once('listening', () => resolve(port));
      server.listen(port);
    };
    tryListen();
  });
}

function openBrowser(url) {
  if (noOpen) return;
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const cmdArgs = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  const child = spawn(cmd, cmdArgs, { detached: true, stdio: 'ignore' });
  child.unref();
}

async function main() {
  ensureBuilt();
  const server = http.createServer(handleRequest);
  const boundPort = await listenOnAvailablePort(server, preferredPort);
  const url = `http://localhost:${boundPort}`;

  console.log('');
  console.log('  ┌──────────────────────────────────────────────────────┐');
  console.log('  │  ARISE // INK & SIGNAL — NARAYAN LOCALHOST SERVER    │');
  console.log(`  │  Live at: ${url.padEnd(43)}│`);
  console.log('  │  Press Ctrl+C to shut down                           │');
  console.log('  └──────────────────────────────────────────────────────┘');
  console.log('');

  openBrowser(url);

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(`[ARISE ERROR] ${err.message}`);
  process.exit(1);
});
