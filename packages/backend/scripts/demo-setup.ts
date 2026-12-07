/*
 * Prepares the data for the manual test scenarios in docs/TEST-SCENARIOS.md and prints who is who.
 *   npm run demo:setup --workspace=packages/backend        (the mock issuer must be running: npm run dev:issuer)
 *
 * - Looks up the DID of every demo citizen at the mock issuer.
 * - Writes the SIMULATED asset registry (.asset-registry.json in the backend's working directory, or
 *   ASSET_REGISTRY_PATH) with recorded owners and heirs, so the "wrong seller" and "heir left out" scenarios work.
 * - Prints each person's citizen id, and the Hardhat account to import into MetaMask for them.
 * The Hardhat keys are the PUBLIC test keys of the standard mnemonic: never put value on them.
 */
import axios from 'axios';
import { ethers } from 'ethers';
import * as fs from 'fs';
import * as path from 'path';

const ISSUER = process.env.ISSUER_URL || 'http://localhost:3001';
const MNEMONIC = 'test test test test test test test test test test test junk';
const wallet = (i: number) => ethers.HDNodeWallet.fromPhrase(MNEMONIC, undefined, `m/44'/60'/0'/0/${i}`);

// name, citizen id, hardhat account index (0 = deployer, 1 and 2 = the notaries' accounts: do not use those)
const PEOPLE = [
  { name: 'An', full: 'Nguyen Van An', citizenId: '001085012345', account: 3 },
  { name: 'Binh', full: 'Tran Thi Binh', citizenId: '079090023456', account: 4 },
  { name: 'Cuong', full: 'Le Duc Cuong', citizenId: '031080034567', account: 5 },
  { name: 'Dung', full: 'Pham Thi Dung', citizenId: '001096045678', account: 6 },
  { name: 'Em', full: 'Hoang Minh Em', citizenId: '025088056789', account: 7 },
];

async function didOf(citizenId: string): Promise<string> {
  const login = (await axios.post(`${ISSUER}/api/bneid/auth/login`, { citizenId, otp: '123456' })).data;
  const issued = (await axios.post(`${ISSUER}/api/bneid/credentials/issue`, {}, { headers: { Authorization: `Bearer ${login.accessToken}` } })).data;
  return issued.credential.credentialSubject.id;
}

async function main() {
  const did: Record<string, string> = {};
  for (const p of PEOPLE) did[p.name] = await didOf(p.citizenId);

  const rec = (key: string, description: string, status: string, owners: string[], note?: string) => ({
    key, description, status, ownerDids: owners.map((n) => did[n]), ...(note ? { note } : {}),
  });
  const registry = [
    rec('LAND:BD100001', 'Căn hộ 12A (chủ sở hữu: An)', 'CLEAR', ['An']),
    rec('LAND:BD100002', 'Thửa đất 45 (chủ sở hữu: An và Binh, đồng sở hữu)', 'CLEAR', ['An', 'Binh']),
    rec('LAND:BD100003', 'Thửa đất 46 (sổ không ghi chủ sở hữu)', 'CLEAR', []),
    rec('LAND:BD200001', 'Thửa đất 12 (đang bị ngăn chặn)', 'RESTRAINED', ['An'], 'Cơ quan thi hành án đang kê biên (giả lập)'),
    rec('LAND:BD200002', 'Nhà phố 8 (đang thế chấp)', 'MORTGAGED', ['An'], 'Đang thế chấp tại ngân hàng Demo (giả lập)'),
    rec('ESTATE:CT100001', 'Di sản của người đã mất, người thừa kế: An, Binh, Cuong', 'CLEAR', ['An', 'Binh', 'Cuong']),
    rec('ESTATE:CT100002', 'Di sản, người thừa kế: An và Binh (dùng để thử "bỏ sót người thừa kế")', 'CLEAR', ['An', 'Binh']),
    rec('ESTATE:CT100003', 'Di sản, sổ không ghi người thừa kế', 'CLEAR', []),
    rec('ESTATE:CT200001', 'Di sản đang tranh chấp thừa kế', 'RESTRAINED', ['An', 'Binh'], 'Tòa án đang thụ lý (giả lập)'),
  ];
  const file = process.env.ASSET_REGISTRY_PATH || path.join(process.cwd(), '.asset-registry.json');
  fs.writeFileSync(file, JSON.stringify(registry, null, 2));
  console.log(`Wrote the simulated registry: ${file}\n`);

  console.log('Person  Citizen ID    Hardhat account  Wallet address');
  for (const p of PEOPLE) console.log(`${p.name.padEnd(7)} ${p.citizenId}  #${p.account}               ${wallet(p.account).address}`);
  console.log('\nPrivate keys to import into MetaMask (public test keys):');
  for (const p of PEOPLE) console.log(`  ${p.name.padEnd(6)} ${wallet(p.account).privateKey}`);
  console.log('\nNotary: notary1 / notary2, password notary123.   Commune key: x-commune-key = commune-demo (or COMMUNE_KEY).');
}

main().then(() => process.exit(0)).catch((e) => { console.error(e.message); process.exit(1); });
