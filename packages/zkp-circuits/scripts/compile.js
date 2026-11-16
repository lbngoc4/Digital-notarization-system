#!/usr/bin/env node
/*
 * Build the AgeAndIdentityProof circuit end to end (cross-platform):
 *   circom -> r1cs/wasm -> powers of tau -> groth16 setup -> verification key -> Solidity verifier
 * and copy the browser artifacts to the frontend.
 *
 * Needs the circom 2 compiler: put `circom` on PATH, or set CIRCOM=/path/to/circom.
 *
 * !! DEVELOPMENT SETUP ONLY !!
 * The trusted setup below uses fixed entropy so every machine rebuilds byte-identical keys
 * (the committed verifier then always matches). Anyone who knows the entropy can forge proofs.
 * For a real deployment run a multi-party ceremony and replace circuit_final.zkey.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const REPO = path.join(ROOT, '../..');
const NAME = 'AgeAndIdentityProof';
const ART = path.join(ROOT, 'artifacts');
const SNARKJS = path.join(REPO, 'node_modules/snarkjs/build/cli.cjs');
const CIRCOM = process.env.CIRCOM || 'circom';
const DEV_ENTROPY = 'notarization-e2e-dev-only-insecure-setup';
const PTAU_POWER = process.env.PTAU_POWER || '14'; // 2^14 constraints; the circuit is ~4-5k

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', cwd: ROOT, ...opts });
const snark = (...args) => run(process.execPath, [SNARKJS, ...args]);
const step = (msg) => console.log(`\n=== ${msg} ===`);

fs.mkdirSync(ART, { recursive: true });

step('Step 1: compile circuit with circom');
try {
  run(CIRCOM, [`circuits/${NAME}.circom`, '--r1cs', '--wasm', '--sym', '-l', path.join(REPO, 'node_modules'), '-o', ART]);
} catch (e) {
  console.error('\nCould not run circom. Install circom 2.x (https://docs.circom.io/getting-started/installation/)\nand make sure `circom` is on PATH, or set CIRCOM=/path/to/circom.');
  process.exit(1);
}

step(`Step 2: powers of tau (local, 2^${PTAU_POWER})`);
const ptau0 = path.join(ART, 'pot_0000.ptau');
const ptau1 = path.join(ART, 'pot_0001.ptau');
const ptauFinal = path.join(ART, `pot${PTAU_POWER}_final.ptau`);
if (!fs.existsSync(ptauFinal)) {
  snark('powersoftau', 'new', 'bn128', PTAU_POWER, ptau0);
  snark('powersoftau', 'contribute', ptau0, ptau1, '--name=dev', `-e=${DEV_ENTROPY}`);
  snark('powersoftau', 'prepare', 'phase2', ptau1, ptauFinal);
  fs.rmSync(ptau0, { force: true });
  fs.rmSync(ptau1, { force: true });
}

step('Step 3: groth16 setup (phase 2)');
const r1cs = path.join(ART, `${NAME}.r1cs`);
const zkey0 = path.join(ART, 'circuit_0000.zkey');
const zkeyFinal = path.join(ART, 'circuit_final.zkey');
snark('groth16', 'setup', r1cs, ptauFinal, zkey0);
snark('zkey', 'contribute', zkey0, zkeyFinal, '--name=dev', `-e=${DEV_ENTROPY}`);
fs.rmSync(zkey0, { force: true });

step('Step 4: export verification key');
snark('zkey', 'export', 'verificationkey', zkeyFinal, path.join(ART, 'verification_key.json'));

step('Step 5: export Solidity verifier');
const verifierOut = path.join(REPO, 'packages/smart-contracts/contracts/ZKPVerifier.sol');
snark('zkey', 'export', 'solidityverifier', zkeyFinal, verifierOut);

step('Step 6: copy browser artifacts');
fs.copyFileSync(path.join(ART, `${NAME}_js/${NAME}.wasm`), path.join(ART, 'circuit.wasm'));
const web = path.join(REPO, 'packages/frontend/public/zkp');
fs.mkdirSync(web, { recursive: true });
fs.copyFileSync(path.join(ART, 'circuit.wasm'), path.join(web, 'circuit.wasm'));
fs.copyFileSync(zkeyFinal, path.join(web, 'circuit_final.zkey'));
fs.copyFileSync(path.join(ART, 'verification_key.json'), path.join(web, 'verification_key.json'));

console.log('\n✓ ZKP build complete');
console.log(`  verifier : ${path.relative(REPO, verifierOut)}`);
console.log(`  artifacts: ${path.relative(REPO, ART)}  (+ copy in packages/frontend/public/zkp)`);
