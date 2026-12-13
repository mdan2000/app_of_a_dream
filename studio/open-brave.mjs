// One-use loopback handoff for a local rehearsal. Keep the team key out of URLs and logs.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
const env = parseEnv(readFileSync('.env.local', 'utf8'));
const key = env.DEMO_CONTROL_KEY?.trim();
if (env.LOCAL_REHEARSAL !== 'true' || !key || key.length < 16)
  throw Error('Local rehearsal required');
const target = 'http://localhost:3055/demo/meetings';
const cookie = 'demo_key=' + encodeURIComponent(key);
const check = await fetch(target, { headers: { cookie }, redirect: 'error' });
if (!check.ok) throw Error('Rehearsal unavailable');
const path = '/' + randomBytes(32).toString('hex');
const server = createServer((req, res) => {
  if (req.headers.host !== host || req.url !== path || req.method !== 'GET') {
    res.writeHead(404).end();
    return;
  }
  server.close();
  res
    .writeHead(303, {
      'set-cookie': cookie + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800',
      location: target,
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      connection: 'close',
    })
    .end();
  console.log('Opened DEGE in Brave');
});
let host;
server.listen(0, '127.0.0.1', () => {
  host = 'localhost:' + server.address().port;
  spawn('brave', ['http://' + host + path], { stdio: 'ignore', detached: true }).unref();
});
setTimeout(() => server.close(), 30000).unref();
