import path from 'path';
import fs from 'fs';

export const ARTIFACTS_DIR = path.join(__dirname, '../artifacts');
export const WASM_PATH = path.join(ARTIFACTS_DIR, 'circuit.wasm');
export const ZKEY_PATH = path.join(ARTIFACTS_DIR, 'circuit_final.zkey');
export const VKEY_PATH = path.join(ARTIFACTS_DIR, 'verification_key.json');

export function assertArtifacts() {
  if (!fs.existsSync(WASM_PATH) || !fs.existsSync(ZKEY_PATH)) {
    throw new Error('ZKP artifacts not found (circuit.wasm / circuit_final.zkey). Run: npm run zkp:compile');
  }
}
