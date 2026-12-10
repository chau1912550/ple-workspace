// Run the workspace on a throwaway copy of .data/, for trying things that write (claims, the pinned notice, remarks,
// tool versions, publishing) without touching the team's real data on this machine.
//   node tools/try-server.mjs            http://localhost:5183, data in a new temp folder (a copy of .data/ as it is now)
//   PORT=5190 node tools/try-server.mjs  another port
// The real .data/ is only read, once, at start. The project's own folders (skills/, results/, dist/) are read as usual:
// the server never writes there. The store of the web is never used: the Redis variables are taken out of the child's
// environment, so this works the same when the shell has them set.
import { cp, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const HERE = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = await mkdtemp(join(tmpdir(), 'ple-try-'));
await cp(join(HERE, '.data'), dir, { recursive: true }).catch(() => { /* no .data yet: start empty */ });
const port = process.env.PORT || '5183';
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/REDIS|UPSTASH|KV|STORAGE|REST_API|^VERCEL/i.test(k)));
console.log(`Bản thử: dữ liệu ở ${dir} (bản sao của .data/), không ghi vào .data/ thật.`);
const child = spawn(process.execPath, [join(HERE, 'server.mjs')], { stdio: 'inherit', env: { ...env, PLE_DATA_DIR: dir, PORT: port } });
child.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
