/**
 * serve-alt-app-one.mjs
 *
 * Serves an "Alt" variant of the app-one dist on port 4001.
 *
 * What it does:
 *   1. Checks that packages/app-one/dist exists (exits with instructions if not).
 *   2. Copies the dist to .alt-app-one/ at the repo root.
 *   3. String-replaces the visible label "App One" with "App One (ALT @4001)"
 *      in every .js file in the copy — only the rendered label string, not the
 *      MF container name "appOne".
 *   4. Serves .alt-app-one/ over plain HTTP on port 4001 with CORS headers so
 *      Module Federation can load the manifest and chunks cross-origin.
 *
 * Usage:
 *   npm run build:app-one   # build first if .alt-app-one/ is missing or stale
 *   npm run demo:alt        # starts the server; Ctrl-C to stop
 *
 * No npm dependencies — only Node built-ins (fs, http, path).
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SRC_DIST = path.join(REPO_ROOT, 'packages', 'app-one', 'dist');
const ALT_DIR = path.join(REPO_ROOT, '.alt-app-one');
const PORT = 4001;

// ---------------------------------------------------------------------------
// 1. Ensure the source dist exists.
// ---------------------------------------------------------------------------
if (!fs.existsSync(SRC_DIST)) {
  console.error(
    '[serve-alt-app-one] packages/app-one/dist not found.\n' +
    'Run `npm run build:app-one` first, then re-run this script.',
  );
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 2. Copy dist to .alt-app-one/ (overwrite any prior copy).
// ---------------------------------------------------------------------------
console.log(`[serve-alt-app-one] Copying ${SRC_DIST} → ${ALT_DIR}`);
fs.rmSync(ALT_DIR, { recursive: true, force: true });
fs.cpSync(SRC_DIST, ALT_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// 3. Rewrite the visible "App One" label in every JS file.
//    We replace the rendered string only — the MF container name "appOne"
//    (camelCase, no space) is untouched so federation still resolves correctly.
// ---------------------------------------------------------------------------
const ORIGINAL_LABEL = 'App One';
const ALT_LABEL = 'App One (ALT @4001)';

function rewriteJsFiles(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      rewriteJsFiles(full);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      const original = fs.readFileSync(full, 'utf8');
      // Replace the human-readable label; "appOne" (no space) is left alone.
      const patched = original.replaceAll(ORIGINAL_LABEL, ALT_LABEL);
      if (patched !== original) {
        fs.writeFileSync(full, patched, 'utf8');
        console.log(`[serve-alt-app-one] Patched label in ${path.relative(REPO_ROOT, full)}`);
      }
    }
  }
}

rewriteJsFiles(ALT_DIR);

// ---------------------------------------------------------------------------
// 4. Serve .alt-app-one/ on port 4001 with CORS + correct Content-Type.
// ---------------------------------------------------------------------------
const MIME = {
  '.js':   'application/javascript',
  '.json': 'application/json',
  '.html': 'text/html',
  '.css':  'text/css',
  '.txt':  'text/plain',
  '.map':  'application/json',
};

const server = http.createServer((req, res) => {
  // Normalise the URL path and prevent directory traversal.
  const safePath = path.normalize(req.url.split('?')[0]);
  let filePath = path.join(ALT_DIR, safePath);

  // Serve index.html for directory requests.
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Access-Control-Allow-Origin': '*' });
    res.end('Not found');
    return;
  }

  const ext = path.extname(filePath);
  const contentType = MIME[ext] ?? 'application/octet-stream';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': '*',
  });

  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, () => {
  console.log(`[serve-alt-app-one] Serving ${ALT_DIR} on http://localhost:${PORT}`);
  console.log(`[serve-alt-app-one] Manifest: http://localhost:${PORT}/mf-manifest.json`);
  console.log('[serve-alt-app-one] Press Ctrl-C to stop.');
});
