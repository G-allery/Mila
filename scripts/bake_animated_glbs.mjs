import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_MODELS = path.join(ROOT, 'public', 'models');
const OUT_QC = path.join(ROOT, 'qc_renders');

fs.mkdirSync(OUT_MODELS, { recursive: true });
fs.mkdirSync(OUT_QC, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.fbx': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
};

let doneResolve;
let doneReject;
const donePromise = new Promise((res, rej) => {
  doneResolve = res;
  doneReject = rej;
});

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, 'http://127.0.0.1:4179');
  const pathname = decodeURIComponent(urlObj.pathname);

  if (req.method === 'POST' && pathname === '/save-model') {
    const name = path.basename(urlObj.searchParams.get('name') || 'out.glb');
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const buf = Buffer.concat(chunks);
      const dest = path.join(OUT_MODELS, name);
      fs.writeFileSync(dest, buf);
      console.log(`[SAVE] Model -> ${dest} (${(buf.length / 1024 / 1024).toFixed(2)} MB)`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, bytes: buf.length }));
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/save-qc') {
    const name = path.basename(urlObj.searchParams.get('name') || 'qc.png');
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const buf = Buffer.concat(chunks);
      const dest = path.join(OUT_QC, name);
      fs.writeFileSync(dest, buf);
      console.log(`[QC]   Render -> ${dest} (${(buf.length / 1024).toFixed(1)} KB)`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/report') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      fs.writeFileSync(path.join(OUT_QC, 'qc_report.json'), text);
      console.log('[REPORT]\n' + text);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/log') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      console.log('[BROWSER]', Buffer.concat(chunks).toString('utf8'));
      res.writeHead(200);
      res.end('ok');
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/done') {
    res.writeHead(200);
    res.end('ok');
    doneResolve();
    return;
  }

  if (req.method === 'POST' && pathname === '/error') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const msg = Buffer.concat(chunks).toString('utf8');
      console.error('[BROWSER ERROR]', msg);
      res.writeHead(200);
      res.end('ok');
      doneReject(new Error(msg));
    });
    return;
  }

  // Serve exporter.html, node_modules/three, and Avatars/
  let filePath = null;
  if (pathname === '/' || pathname === '/exporter.html') {
    filePath = path.join(__dirname, 'exporter.html');
  } else if (pathname.startsWith('/three/')) {
    filePath = path.join(ROOT, 'node_modules', 'three', pathname.slice('/three/'.length));
  } else if (pathname.startsWith('/avatars/')) {
    filePath = path.join(ROOT, 'Avatars', pathname.slice('/avatars/'.length));
  } else if (pathname.startsWith('/models/')) {
    filePath = path.join(OUT_MODELS, pathname.slice('/models/'.length));
  }

  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found: ' + pathname);
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];
const browserExe = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!browserExe) {
  console.error('No Chrome or Edge binary found.');
  process.exit(1);
}

const tempProfile = path.join(ROOT, '.tmp_exporter_profile');
fs.mkdirSync(tempProfile, { recursive: true });

server.listen(4179, '127.0.0.1', async () => {
  console.log(`[SERVER] Listening at http://127.0.0.1:4179/ using ${path.basename(browserExe)}`);
  const child = spawn(
    browserExe,
    [
      '--headless=new',
      `--user-data-dir=${tempProfile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu-sandbox',
      '--enable-unsafe-swiftshader',
      '--use-gl=angle',
      '--use-angle=swiftshader-webgl',
      '--ignore-gpu-blocklist',
      '--window-size=960,720',
      'http://127.0.0.1:4179/exporter.html',
    ],
    { stdio: 'ignore' }
  );

  const timeout = setTimeout(() => {
    doneReject(new Error('Timed out waiting for headless export/QC (180s).'));
  }, 180000);

  try {
    await donePromise;
    console.log('[DONE] Automated rigging, retargeting, GLB export, and QC renders complete!');
  } catch (err) {
    console.error('[FAIL]', err);
    process.exitCode = 1;
  } finally {
    clearTimeout(timeout);
    try {
      child.kill('SIGTERM');
    } catch {}
    server.close();
    try {
      fs.rmSync(tempProfile, { recursive: true, force: true });
    } catch {}
  }
});
