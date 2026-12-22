/*
 * One-command end-to-end run:   npm run test:e2e --workspace=packages/backend
 *
 * Starts its own hardhat node, mock issuer and backend on free ports with throw-away data directories, deploys the
 * contracts, runs test/e2e-flow.ts against them with real proofs, then stops everything. It never touches the
 * services, database or storage you use for development. Requires `npm run zkp:compile` and
 * `npm run contracts:compile` to have been run once.
 */
import { ChildProcess, spawn, spawnSync } from 'child_process';
import * as fs from 'fs';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../../..');
const pkg = (n: string) => path.join(ROOT, 'packages', n);
const isWin = process.platform === 'win32';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as net.AddressInfo;
      s.close(() => resolve(port));
    });
  });

const children: { name: string; proc: ChildProcess }[] = [];

function start(name: string, cmd: string, args: string[], cwd: string, env: Record<string, string>, logFile: string) {
  const log = fs.openSync(logFile, 'a');
  const proc = spawn(cmd, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', log, log],
    shell: isWin, // npx is a .cmd file on Windows
    detached: !isWin, // own process group on POSIX so the whole tree can be stopped
  });
  proc.on('error', (e) => console.error(`${name} failed to start:`, e.message));
  children.push({ name, proc });
  return proc;
}

function stopAll() {
  for (const { proc } of children.reverse()) {
    if (!proc.pid || proc.exitCode !== null) continue;
    try {
      if (isWin) spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
      else process.kill(-proc.pid, 'SIGTERM');
    } catch {
      /* already gone */
    }
  }
}

async function waitFor(what: string, probe: () => Promise<boolean>, proc: ChildProcess | undefined, seconds = 90) {
  for (let i = 0; i < seconds * 2; i++) {
    if (proc && proc.exitCode !== null) throw new Error(`${what}: the process exited early (code ${proc.exitCode})`);
    try {
      if (await probe()) return;
    } catch {
      /* not ready yet */
    }
    await sleep(500);
  }
  throw new Error(`${what} did not become ready within ${seconds}s`);
}

const http = async (url: string, init?: RequestInit) => (await fetch(url, init)).ok;

async function main() {
  for (const f of [
    path.join(pkg('zkp-circuits'), 'artifacts', 'verification_key.json'),
    path.join(pkg('smart-contracts'), 'contracts', 'ZKPVerifier.sol'),
  ]) {
    if (!fs.existsSync(f)) throw new Error(`Missing ${f}. Run "npm run zkp:compile" first.`);
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'notarization-e2e-'));
  const [rpcPort, issuerPort, apiPort] = [await freePort(), await freePort(), await freePort()];
  const urls = {
    rpc: `http://127.0.0.1:${rpcPort}`,
    issuer: `http://127.0.0.1:${issuerPort}`,
    api: `http://127.0.0.1:${apiPort}`,
  };
  const dirs = { storage: path.join(tmp, 'storage'), rec: path.join(tmp, 'rec') };
  const deployment = path.join(tmp, 'deployment.json');
  const log = (n: string) => path.join(tmp, `${n}.log`);
  console.log(`E2E workspace: ${tmp}\n  chain ${urls.rpc}   issuer ${urls.issuer}   api ${urls.api}`);

  const shared = { HARDHAT_RPC_URL: urls.rpc, DEPLOYMENT_FILE: deployment, MOCK_BNEID_URL: urls.issuer, ASSET_REGISTRY_PATH: path.join(tmp, 'asset-registry.json') };
  // Keep a developer's .env out of the picture: the run must behave the same on every machine
  const clean = { NODE_ENV: 'test', JWT_SECRET: '', PRIVATE_KEY: '', NOTARY_ACCOUNTS_FILE: '', CA_STORE_PATH: '' };
  let code = 1;
  try {
    const node = start('chain', 'npx', ['hardhat', 'node', '--hostname', '127.0.0.1', '--port', String(rpcPort)], pkg('smart-contracts'), {}, log('chain'));
    await waitFor('hardhat node', () => http(urls.rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' }), node);

    const issuer = start('issuer', 'npx', ['ts-node', '--transpile-only', 'src/index.ts'], pkg('mock-vneid-issuer'), { PORT: String(issuerPort), FRONTEND_URL: 'http://localhost:3002' }, log('issuer'));
    await waitFor('mock issuer', () => http(`${urls.issuer}/health`), issuer);

    const deploy = spawnSync('npx', ['hardhat', 'run', 'scripts/deploy.ts', '--network', 'localhost'], {
      cwd: pkg('smart-contracts'),
      env: { ...process.env, ...shared },
      shell: isWin,
      encoding: 'utf8',
    });
    fs.writeFileSync(log('deploy'), (deploy.stdout || '') + (deploy.stderr || ''));
    if (deploy.status !== 0) throw new Error(`Contract deployment failed (see ${log('deploy')})`);

    const backend = start('backend', 'npx', ['ts-node', '--transpile-only', 'src/main.ts'], pkg('backend'), {
      ...shared,
      ...clean,
      PORT: String(apiPort),
      THROTTLE_DISABLED: '1', // the scripts call the API much faster than the per-route limits allow
      FRONTEND_URL: 'http://localhost:3002',
      DB_DATABASE: path.join(tmp, 'notarization.db'),
      STORAGE_DIR: dirs.storage,
      RECORDINGS_DIR: dirs.rec,
    }, log('backend'));
    await waitFor('backend', async () => (await fetch(`${urls.api}/api/notarization/verify/hash/0x${'0'.repeat(64)}`)).status < 500, backend, 120);

    // The inheritance script moves the chain clock forward (a 15-day notice), so it must stay last.
    // The original single-citizen flow first, then the multi-party case; stop at the first script that fails
    // E2E_ONLY=inheritance runs just the scripts whose name contains that text (to isolate one on a fresh chain)
    const only = process.env.E2E_ONLY;
    for (const script of ['test/e2e-flow.ts', 'test/e2e-cases.ts', 'test/e2e-sale.ts', 'test/e2e-will.ts', 'test/e2e-lifecycle.ts', 'test/e2e-inheritance.ts'].filter((x) => !only || x.includes(only))) {
      console.log(`\n=== ${script} ===`);
      const run = spawnSync('npx', ['ts-node', '--transpile-only', script], {
        cwd: pkg('backend'),
        env: {
          ...process.env,
          ...shared,
          API_URL: urls.api,
          ISSUER_URL: urls.issuer,
          RPC_URL: urls.rpc,
          STORAGE_DIR: dirs.storage,
          RECORDINGS_DIR: dirs.rec,
        },
        shell: isWin,
        stdio: 'inherit',
      });
      code = run.status ?? 1;
      if (code !== 0) break;
    }
  } catch (e: any) {
    console.error('\nE2E setup failed:', e.message);
    for (const n of ['chain', 'issuer', 'deploy', 'backend']) {
      if (fs.existsSync(log(n))) console.error(`\n--- ${n}.log (last lines) ---\n` + fs.readFileSync(log(n), 'utf8').split('\n').slice(-15).join('\n'));
    }
  } finally {
    stopAll();
    await sleep(500);
    if (code === 0) fs.rmSync(tmp, { recursive: true, force: true });
    else console.error(`Logs kept in ${tmp}`);
  }
  process.exit(code);
}

process.on('SIGINT', () => {
  stopAll();
  process.exit(130);
});
main();
