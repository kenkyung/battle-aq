// HTTP hardening: malformed percent-encoding must return 400, not crash the
// server, and sibling directories of public/ must not be reachable.

import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 18947;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const failures = [];
function assert(cond, label) {
  if (cond) console.log(`  ok   ${label}`);
  else { failures.push(label); console.log(`  FAIL ${label}`); }
}

const srv = spawn(process.execPath, [path.join(__dirname, 'index.js'), '--port', String(PORT), '--host', '127.0.0.1'], { stdio: 'pipe', env: { ...process.env, BAQ_DEV: '1', STATS: '0' } });
let booted = false;
srv.stdout.on('data', (d) => { if (String(d).includes('battle-aq web server')) booted = true; });
srv.stderr.on('data', (d) => process.stderr.write(d));
for (let i = 0; i < 50 && !booted; i++) await sleep(100);
assert(booted, 'server boots');

const get = (p) => fetch(`http://127.0.0.1:${PORT}${p}`).then((r) => r.status, () => 0);
assert(await get('/%') === 400, 'GET /% -> 400');
assert(await get('/%E0%A4%A') === 400, 'truncated UTF-8 escape -> 400');
assert(await get('/info') === 200, 'server still alive after bad requests');
assert(await get('/..%2Fpublic-evil/x') === 403, 'sibling-prefix traversal -> 403');

srv.kill();
if (failures.length) { console.log(`http: ${failures.length} failed`); process.exit(1); }
console.log('http: all ok');
