# 🏛️ Decentralized Digital Notarization System

> A production-grade, end-to-end prototype implementing Vietnam's **Digital Notarization Law 2024** (Luật Công chứng 2024) with **W3C Verifiable Credentials**, **Zero-Knowledge Proofs (zk-SNARKs)**, and **ERC-5192 Soulbound Tokens**.

[![Node.js](https://img.shields.io/badge/Node.js-≥20.0.0-green)](https://nodejs.org)
[![Solidity](https://img.shields.io/badge/Solidity-0.8.24-blue)](https://soliditylang.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://typescriptlang.org)
[![License](https://img.shields.io/badge/License-MIT-yellow)](LICENSE)

---

## 📐 Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                     CITIZEN BROWSER                             │
│  Next.js Frontend (Port 3002)                                   │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌───────────────┐  │
│  │VC Wallet │  │ZKP Proof │  │WebRTC    │  │SBT Certificate│  │
│  │(localStorage)│Generator │  │Video Call│  │Display        │  │
│  └──────────┘  └──────────┘  └──────────┘  └───────────────┘  │
└──────────────────────┬──────────────────┬───────────────────────┘
                       │ REST API          │ WebSocket
         ┌─────────────▼──────────┐   ┌───▼──────────────────────┐
         │  NestJS Backend        │   │  Mock BNeID Issuer        │
         │  (Port 3000)           │   │  (Port 3001)              │
         │  ┌─────────────────┐   │   │  • W3C VC Issuance        │
         │  │ WebRTC Signaling│   │   │  • Ed25519 Signatures     │
         │  │ (Socket.IO)     │   │   │  • did:key Generation     │
         │  └─────────────────┘   │   └──────────────────────────┘
         │  ┌─────────────────┐   │
         │  │ Notarization    │   │
         │  │ Orchestrator    │   │
         │  └─────────────────┘   │
         │  ┌─────────────────┐   │
         │  │ IPFS/Document   │   │
         │  │ Storage         │   │
         │  └─────────────────┘   │
         └───────────┬────────────┘
                     │ ethers.js
         ┌───────────▼─────────────────────────────────┐
         │     Local Hardhat Node (Port 8545)           │
         │  ┌──────────────┐  ┌──────────────────────┐ │
         │  │ ZKPVerifier  │  │ NotarizationWorkflow │ │
         │  │ (Groth16)    │  │ (State Machine)      │ │
         │  └──────────────┘  └──────────────────────┘ │
         │                    ┌──────────────────────┐  │
         │                    │ NotarizationSBT       │  │
         │                    │ (ERC-5192 Soulbound)  │  │
         │                    └──────────────────────┘  │
         └─────────────────────────────────────────────┘
```

## 🗂️ Monorepo Structure

```
notarization-e2e/
├── packages/
│   ├── mock-vneid-issuer/     # Mock BNeID OIDC & W3C VC Issuer (Port 3001)
│   ├── zkp-circuits/          # Circom circuits + SnarkJS prover/verifier
│   ├── smart-contracts/       # Hardhat + Solidity (SBT, Verifier, Workflow)
│   ├── backend/               # NestJS API + WebRTC Signaling + IPFS
│   └── frontend/              # Next.js (App Router) Citizen & Notary Portal
├── package.json               # npm workspaces root
├── tsconfig.base.json         # Shared TypeScript config
└── README.md
```

---

## 🚀 Quick Start

### Prerequisites

| Tool | Version | Install |
|------|---------|---------|
| Node.js | ≥ 20.0.0 | [nodejs.org](https://nodejs.org) |
| npm | ≥ 10.0.0 | Included with Node |
| MetaMask | Latest | [metamask.io](https://metamask.io) |

### Step 1: Install Dependencies

```bash
cd notarization-e2e
npm install
```

### Step 2: Build the ZK circuit, then compile & deploy contracts

The age proof is a real Groth16 proof, so the circuit must be built once. This needs the
[circom 2.x compiler](https://docs.circom.io/getting-started/installation/) on your `PATH`
(or set `CIRCOM=/path/to/circom`).

```bash
npm run zkp:compile        # circom -> keys -> packages/smart-contracts/contracts/ZKPVerifier.sol + frontend/public/zkp
npm run contracts:compile
```

Open **Terminal 1** (local blockchain):
```bash
cd packages/smart-contracts && npx hardhat node
```

Open **Terminal 2** (the issuer must be running so the deploy script can read its ZK public key):
```bash
npm run dev:issuer
```

Open **Terminal 3**:
```bash
# Deploy contracts (copy the output addresses!)
npm run contracts:deploy
```

> ⚠️ After deployment, copy the contract addresses from `packages/smart-contracts/deployments/localhost.json`
> and set them in `packages/backend/.env` and `packages/frontend/.env.local`
>
> 🔒 There is **no mock ZKP mode** any more. The workflow contract only accepts a real proof, and only
> from the issuer key set by `setTrustedIssuerKey` (the deploy script sets it from the running issuer).
> If the issuer key file `.issuer-key.json` is deleted, re-deploy.

### Step 3: Configure Environment

Development works with an empty `.env`. **If you created `packages/backend/.env` from an older `.env.example`, delete its `JWT_SECRET` line** (it is a value that was published in the repository; the backend warns about it).

```bash
# Backend
cp packages/backend/.env.example packages/backend/.env
# Edit NOTARIZATION_WORKFLOW_ADDRESS, NOTARIZATION_SBT_ADDRESS, ZKP_VERIFIER_ADDRESS

# Frontend
cp packages/frontend/.env.local.example packages/frontend/.env.local
# Edit NEXT_PUBLIC_WORKFLOW_ADDRESS, NEXT_PUBLIC_SBT_ADDRESS, NEXT_PUBLIC_VERIFIER_ADDRESS
```

### Step 4: Start All Services

```bash
# Start all services concurrently
npm run dev
```

This starts:
- **Mock BNeID Issuer** → http://localhost:3001
- **Backend API** → http://localhost:3000 (Swagger: http://localhost:3000/api/docs)
- **Frontend** → http://localhost:3002

---

## 🎭 Demo Walkthrough

### Configure MetaMask

1. Open MetaMask → Add Network → Import Network
2. Network Name: `Hardhat Local`
3. RPC URL: `http://127.0.0.1:8545`
4. Chain ID: `31337`
5. Import a test account using one of the private keys printed by `npx hardhat node`

### Citizen Flow

1. Open `http://localhost:3002` → Click **Citizen Portal**
2. **Login with BNeID**:
   - Use any of the mock citizen IDs from the table
   - OTP: `123456` (works for all demo accounts)

   | Citizen ID | Full Name |
   |-----------|-----------|
   | `001085012345` | Nguyen Van An |
   | `079090023456` | Tran Thi Binh |
   | `031080034567` | Le Duc Cuong |
   | `001096045678` | Pham Thi Dung |
   | `025088056789` | Hoang Minh Em |

3. **View VC Wallet** → Your Verifiable Credential is displayed with proof
4. **Request Notarization**:
   - Upload any PDF/document
   - ZKP proof is auto-generated (proves age ≥ 18 without revealing birthdate)
   - Connect MetaMask wallet
   - Click "Initiate Notarization"
   - **Copy the Room ID**
5. **Join Video Call** → Video room opens

### Notary Flow (Separate Browser/Tab)

1. Open `http://localhost:3002/notary/login` (or click **For notaries**) and sign in with a demo notary:

   | Username | Name | Signs with | Password |
   |----------|------|------------|----------|
   | `notary1` | Nguyen Thi Lan | VNPT-CA | `notary123` |
   | `notary2` | Tran Minh Quan | Viettel-CA | `notary123` |

   Opening `/notary/dashboard` or a notary room while signed out redirects to this page and brings you back afterwards.
2. See the pending request in the dashboard
3. Click **Join Session** → Enter the Room ID from the citizen
4. P2P video call establishes between citizen and notary
5. Click **"Download the document"** (it is stored encrypted and decrypted for you) and review it
6. Talk with the citizen (both browsers upload their recording to the server)
7. Click **"Finish video session"** → the server seals the session from its own ledger (refused if the session was too short or a recording is missing)
8. Click **"Sign with certificate"** → ECDSA signature made with your CA-issued X.509 certificate
9. Click **"Mint SBT Certificate"** → triggers blockchain transaction
10. SBT is minted! Citizen sees the certificate in their browser instantly

### Public Verification

1. Open `http://localhost:3002/verify`
2. Enter the Token ID received after minting
3. Full audit trail is displayed:
   - Document hash
   - Notary signature
   - ZKP proof status
   - Block timestamp
   - IPFS CID

---

## 🔐 System Components

### Module A: Mock BNeID Issuer

Simulates Vietnam's national digital identity provider (BNeID Level 2).

- **POST** `/api/bneid/auth/login` — Login with Citizen ID + OTP
- **POST** `/api/bneid/credentials/issue` — Issue W3C VC with Ed25519 proof
- **POST** `/api/bneid/credentials/verify` — Verify VC signature
- **GET** `/api/bneid/credentials/issuer-info` — Issuer DID and public key

```bash
# Test login
curl -X POST http://localhost:3001/api/bneid/auth/login \
  -H "Content-Type: application/json" \
  -d '{"citizenId": "001085012345", "otp": "123456"}'
```

### Module B: ZKP Circuits

Circom 2.x + SnarkJS Groth16 proof system.

**Circuit: `AgeAndIdentityProof`** (7 public signals, in this order)

| Signal | Visibility | Meaning |
|---|---|---|
| `issuerAx`, `issuerAy` | public | BabyJubJub public key of the BNeID issuer (contract checks it equals the trusted key) |
| `currentYear` | public | Must equal the chain's current year |
| `minAge` | public | Must equal 18 |
| `commitment` | public | `Poseidon(citizenId, secret)` pseudonymous identity commitment |
| `holderAddress` | public | Wallet the proof is bound to (anti-replay) |
| `didHash` | public | `sha256(holder DID) >> 8`: the DID the issuer issued the attestation to. The contract and backend compare it with the DID of the credential, so a proof cannot be paired with someone else's credential |
| `birthYear`, `citizenId`, `secret`, issuer signature | private | Never leave the citizen's browser |

The circuit verifies the issuer's **EdDSA-Poseidon signature** over `Poseidon(birthYear, citizenId, didHash)`, so the birth year
cannot be chosen by the prover, then checks `birthYear + minAge <= currentYear`, and ties `commitment` to the same
attested `citizenId`.

**Building** (needs the `circom` CLI, see Step 2):
```bash
npm run zkp:compile
```

> ⚠️ The trusted setup in `scripts/compile.js` is a **development setup** with fixed entropy (so every machine
> builds identical keys). Anyone who knows the entropy can forge proofs. A real deployment needs a multi-party ceremony.

### Module C: Smart Contracts

| Contract | Description |
|---------|-------------|
| `Groth16Verifier` | Auto-generated Groth16 verifier for AgeAndIdentityProof circuit |
| `NotarizationSBT` | ERC-5192 Soulbound Token. No transfers and no approvals; only the workflow contract can mint, and the token's status, timestamp and block are set by the SBT itself (a caller cannot back-date or pre-revoke). The workflow address can be locked for good (`lockWorkflow`), ownership changes are two-step (`Ownable2Step`), and a token can be revoked only once. `docHash` and `videoSessionHash` are `bytes32`; the legal reference is a constant, not stored per token. `tokenURI` returns Base64 on-chain JSON with escaped strings |
| `NotarizationWorkflow` | State machine INITIATED → VIDEO_VERIFIED → SIGNED_CA → NOTARIZED_MINTED, and REVOKED. Real Groth16 verification only. See the rules below |

**Rules enforced by `NotarizationWorkflow`**

- **Unknown ids are rejected.** An id that was never created used to read as `INITIATED` (enum default 0), so a notary could write into it; every step now requires the request to exist.
- **One document, one active notarization.** `activeRequestOf[docHash]` blocks a second request for the same document, including after the first completed; a revocation frees the hash.
- **One notary per request:** the notary who records the video session is the only one who can sign and mint it.
- **Video time is checked:** positive length, not in the future, not before the request existed (5 min clock tolerance), non-empty hash.
- **Bounded inputs:** DID, document type, CID and signature sizes are capped so a caller cannot bloat storage.
- **Pausable:** an admin can stop new work; revocation still works while paused.
- **Admin hardening:** the default admin uses OpenZeppelin `AccessControlDefaultAdminRules` (two-step handover after a delay, `ADMIN_TRANSFER_DELAY`, default 1 day). Day-to-day roles (`ADMIN_ROLE`, `NOTARY_ROLE`) are granted by that admin. A real deployment should make the admin a multisig.
- `mintNotarization(requestId, ipfsCid)` no longer takes a DID argument (it was compared with a value the contract already held).

**Gas** (`npm run gas --workspace=packages/smart-contracts`, one full notarization with a real proof, optimizer 200 runs, viaIR):

| Step | Gas |
|---|---:|
| `initiateRequest` (Groth16 verification + state) | 498,026 |
| `recordVideoSession` | 149,109 |
| `submitCASignature` (64-byte ECDSA) | 134,837 |
| `mintNotarization` (SBT) | 529,458 |
| **Full flow** | **1,311,430** |
| `revokeNotarization` | 79,604 |

These figures are not compared with the previous version of the contracts (it was not measured before the change).
```bash
# Compile
npm run contracts:compile

# Test (29 tests, real ZK proofs; run `npm run zkp:compile` first)
npm run contracts:test

# Deploy to local Hardhat
npm run contracts:deploy
```

### Module D: Backend API

NestJS application with Socket.IO WebRTC signaling.

**Key Endpoints**:
```
POST /api/auth/citizen/challenge         # Single-use EIP-712 challenge for the citizen's wallet (rate limited)
POST /api/notarization/initiate          # Start notarization: DTO-validated, wallet-signed, VC + ZK proof verified (rate limited)
POST /api/auth/notary/login              # Notary sign-in -> { accessToken, notary }
GET  /api/auth/notary/me                 # Check the current notary session          [notary]
GET  /api/notarization/list              # All requests (notary dashboard)            [notary]
POST /api/notarization/:id/video-session # Seal the session from the server ledger     [notary]
POST /api/notarization/:id/sign          # Sign with the notary's CA certificate      [notary]
GET  /api/session/:roomId/evidence       # Sealed session summary                     [notary]
POST /api/notarization/:id/mint          # Mint SBT                                   [notary]
GET  /api/notarization/room/:roomId      # Request linked to a video room         [notary, or the citizen who created it]
GET  /api/notarization/:id               # Get request status                     [notary, or the citizen who created it]
GET  /api/notarization/verify/:tokenId   # Verify by token ID (re-validates CA signature, shows video evidence)
POST /api/notarization/:id/document     # Upload the document (encrypted at rest; must match the committed hash)  [citizen of that request, or notary]
GET  /api/notarization/:id/document      # Download the original document (decrypted)  [citizen of that request, or notary]
POST /api/notarization/reconcile         # Compare the database with the chain (?repair=true fixes rows that are behind)  [notary]

WebSocket (Socket.IO): ws://localhost:3000/signaling
```

**Swagger UI**: http://localhost:3000/api/docs

**Notary authentication**: routes marked `[notary]` require `Authorization: Bearer <token>`. The token is a signed JWT
(8 hours) issued by `POST /api/auth/notary/login`. The server re-checks the account on every request, ignores any notary
identity sent in a request body, and records the signer (DID and address) from the token. After 5 failed sign-ins for a
username the account is locked for 5 minutes. Passwords are stored as salted **scrypt** hashes. In production,
accounts come from `NOTARY_ACCOUNTS_FILE` (see `packages/backend/notary-accounts.example.json`; create a hash with
`npm run hash-password --workspace=packages/backend -- "a long password"`). The two built-in demo notaries
(`notary1`, `notary2`, password from `NOTARY_DEMO_PASSWORD`) exist **only outside production**.

**Request authentication (server-side)**: `POST /api/notarization/initiate` is public but not open. The body is
validated against a DTO (types, formats, proof shape, 7 public signals), and the backend then, in this order:

1. **Wallet control:** the citizen first calls `POST /api/auth/citizen/challenge` and signs the returned EIP-712 message (wallet address, DID, document hash, document type, single-use nonce, expiry) with their wallet. The server rebuilds the message itself, so the signature ties wallet, DID and document together. A nonce works once and expires after 5 minutes.
2. **Credential:** fetches the trusted issuer DID + Ed25519 key from `/issuer-info` (never from the VC), checks issuer, expiry, the `proofValue` over the canonical credential, and that `vc.credentialSubject.id` equals `citizenDid`.
3. **Age proof:** real Groth16 verification plus issuer key, current year, minimum age, wallet and DID binding.
4. **Chain first:** the request is written on-chain before the database, so a request that never reached the chain does not exist. The server picks the video room code.

The response contains a **citizen token** (JWT, 12 h) that only opens that one request and its room. Reading a request or joining its video room needs that token (or a notary token); proof bytes and raw public signals are never returned. `initiate`, the challenge, notary login and uploads are rate limited per IP.

Any failure returns `400 Bad Request` and nothing is sent to the blockchain.

#### Data storage and privacy

- **Documents.** After creating the request the citizen's browser uploads the file to `POST /api/notarization/:id/document`. The server accepts it only if its SHA-256 equals the `docHash` the citizen signed and proved against, encrypts it, stores it once (a second upload is a 409) and records its CID. The notary reads it through `GET /api/notarization/:id/document` (decrypted, served as an attachment with `nosniff`, never rendered). **Minting is refused until the document is stored**, and the CID written on-chain is the stored one: a caller can no longer supply their own.
- **Encryption.** `modules/storage/envelope.ts`: a random 256-bit key per object encrypts it with AES-256-GCM; that key is wrapped with the master key (`STORAGE_MASTER_KEY`, 64 hex characters, required in production). Both layers are authenticated with a context string (`doc:<requestId>`, `rec:<room>:<role>:<index>`), so a stored object cannot be swapped into another slot, and any modified byte makes decryption fail. Rotating the master key means re-wrapping the small per-object keys, not re-encrypting the data.
- **Recordings.** Chunks are hashed first (the hash chain covers the plaintext, so the sealed `videoSessionHash` is unchanged) and written to disk encrypted (`*.webm.enc`). `verifyRecordings` decrypts and re-checks the chain.
- **CIDs.** Objects are content-addressed by the CIDv1 (raw, sha2-256, `bafkrei...`) of the *encrypted* bytes, computed by `modules/storage/cid.ts` (checked against a published test vector); a read recomputes it. With `IPFS_API_URL` set (a Kubo node), the ciphertext is also pinned to IPFS and the CID returned by the node is used. **This IPFS path is unit-tested against a mocked node only, not against a live one.** Without it, objects live in `STORAGE_DIR/objects/` and no IPFS is involved.
- **Database.** The schema is changed only by migrations (`packages/backend/src/migrations`, applied at startup; `synchronize` is off). Commands: `npm run migration:generate|run|revert --workspace=packages/backend`. Add new migrations to the end of `migrations/index.ts`; never edit one that has shipped. A database created by the earlier `synchronize` version cannot be migrated: delete `notarization.db` once.
- **Database vs chain.** The chain is the source of truth. A request is written on-chain *before* the database, so the two can drift if the process dies between a transaction and its database write. `POST /api/notarization/reconcile` (notary only) compares every database row with the chain and lists (a) rows that are behind (for example minted on-chain, still `SIGNED_CA` in the database), which `?repair=true` fixes, (b) rows that are ahead of, missing from, or for a different document than the chain, which are only reported, and (c) on-chain requests no row refers to ("orphans", found from `RequestInitiated` events from `WORKFLOW_DEPLOY_BLOCK`). An orphan keeps its document blocked until an admin revokes it on-chain. Nothing runs this automatically: it is an operator tool.

What is **public on-chain** by design: `docHash`, `videoSessionHash`, the CID of the encrypted document, `citizenDid`, document type, notary DID and signature, timestamps, and the citizen's wallet address (the SBT owner). Consequences: anyone who already has a document can check whether and when it was notarized (that is the point of public verification), but a *low-entropy* document (a short, guessable form) can be confirmed the same way; the DID and wallet link all of one citizen's notarizations together. Mitigations would be a salted hash shared only with the verifier, or a per-request DID and wallet; neither is implemented.

### Module E: Frontend

Next.js 14 App Router with TailwindCSS.

| Route | Description |
|-------|-------------|
| `/` | Landing page |
| `/citizen/login` | BNeID mock login |
| `/citizen/wallet` | VC wallet display |
| `/citizen/request` | Notarization request form |
| `/citizen/room/[roomId]` | WebRTC video call (citizen) |
| `/notary/dashboard` | Pending requests dashboard |
| `/notary/room/[roomId]` | WebRTC video call (notary) |
| `/verify` | Public verification portal |

---

## 🧪 Testing

```bash
npm run test:all        # everything below, in order (needs `npm run zkp:compile` and `npm run contracts:compile` once)

npm run zkp:test        # circuit: valid, under-age, forged birth year, rogue issuer, replay on another wallet, tampering (real proofs)
npm run contracts:test  # 29 tests with real proofs: access control, ordering, one active notarization per document, pause, revoke, soulbound
npm run test --workspace=packages/backend       # 120 unit tests
npm run test:cov --workspace=packages/backend   # same, with a coverage report
npm run test:e2e        # full flow, see below
npm run gas --workspace=packages/smart-contracts   # gas per step with a real proof
```

**End-to-end (`npm run test:e2e`).** One command: it starts its own Hardhat node, mock issuer and backend on free ports with throw-away data directories, deploys the contracts, runs ~70 checks (`packages/backend/test/e2e-flow.ts`) with real proofs and a real Socket.IO video session, and stops everything. It does not touch your development services or database; logs are kept in the printed temp directory if it fails. The checks cover the attacks (tampered or replayed proofs, someone else's wallet, a minor, duplicate documents, out-of-order steps, foreign tokens, wrong files), the happy path through to the SBT, the on-disk encryption, the database/chain reconciliation, CORS, headers, throttling and the production start-up refusal. To run `e2e-flow.ts` against services you started yourself, set `API_URL`, `ISSUER_URL`, `RPC_URL` (and `STORAGE_DIR`, `RECORDINGS_DIR`, `DEPLOYMENT_FILE`).

**Backend unit tests** cover: VC verification, notary and citizen authentication (scrypt, lockout, single-use EIP-712 nonces, scoped tokens), the PKI (chain, revocation, key usage, content binding), video evidence (hash chain, overlap, sealing rules, tamper detection), envelope encryption, CIDs and storage, the request workflow (state order, chain-first writes, access control, document rules, reconciliation), the ZK age-proof checks, and the production start-up checks. They also verified that the tests can fail: removing any of nine security checks one at a time (proof wallet binding, issuer check, document hash check, duplicate guard, citizen access check, state guard, encryption AAD, chunk ordering, reconciliation direction) made at least one test fail.

**CI.** `.github/workflows/ci.yml` runs on every push and pull request: install circom, build the circuit and verifier, then the ZKP tests, contract tests, backend type check and unit tests with coverage, the frontend build, and the end-to-end flow. **The workflow has not been run on GitHub yet** (it was written and its YAML parsed locally, and each command was run locally on Windows); expect to fix small environment differences on the first run, in particular the circom install step and the Linux process handling of `test:e2e`.

**Not covered:** there are no browser tests, so snarkjs proving in the browser, wallet signing, camera/MediaRecorder upload and the UI itself are untested by automation (they need a manual pass, or Playwright with a scripted wallet and fake media devices); the frontend has no unit tests beyond the type check and build; the WebSocket gateway is exercised only through the end-to-end run; there is no load, fuzz or static-analysis testing of the contracts, and no external audit.

---

## 🛠️ ZKP Circuit Compilation (Advanced)

**Install circom** (https://docs.circom.io/getting-started/installation/):
```bash
git clone https://github.com/iden3/circom.git && cd circom
cargo build --release && cargo install --path circom
circom --version
```

**Build:** `npm run zkp:compile` (tunable: `PTAU_POWER=15`, `CIRCOM=/path/to/circom`). This generates:
- `packages/zkp-circuits/artifacts/circuit.wasm`, `circuit_final.zkey`, `verification_key.json`
- `packages/smart-contracts/contracts/ZKPVerifier.sol` — Solidity verifier (7 public signals)
- `packages/frontend/public/zkp/` — copies used by the browser prover

---

## ⚖️ Legal Compliance

This is a **research prototype with no legal validity**. It does not claim to comply with, and cannot replace, the platform that the law requires for electronic notarization. Frameworks it should be read against (checked against public sources, not against the official texts: verify before citing):
- **Luật Công chứng 2024** (Law 46/2024/QH15, in force since 1 July 2025) and **Nghị định 104/2025/NĐ-CP**: they introduce electronic notarization on a recognised platform. Online electronic notarization reportedly does not apply to wills and unilateral transactions, yet the UI still offers "Will" as a document type.
- **Luật Bảo vệ dữ liệu cá nhân 2025** (Law 91/2025/QH15, in force since 1 January 2026). The earlier reference to Decree 13/2023/NĐ-CP was not re-checked against it.

The full analysis (what is real vs simulated, threat model, legal gaps, comparison with other approaches, limitations, likely examiner questions) is in [docs/THESIS-NOTES.md](docs/THESIS-NOTES.md) (Vietnamese).

### Privacy Architecture
- Citizen ID is **never stored** on-chain
- Only the **Poseidon commitment hash** of (citizenId, secret) is recorded
- ZKP proves age eligibility without revealing birth date; the backend never sees the birth year (it is not in the VC it receives)
- Documents and video recordings are **encrypted at rest** (AES-256-GCM, one key per object, wrapped by a master key); what is stored or pinned is ciphertext, so the CID on-chain reveals nothing about the content (see *Data storage and privacy*)
- The `citizens` table (which held ID numbers and was never used) was removed

### Data Flow
```
BNeID attestation (birth year, citizen ID, issuer signature) → [ZKP Circuit, in the browser] → Groth16 proof + commitment → Smart Contract
               ↑ PRIVATE, stays in browser
```

---

## 🛡️ Security Notes & Known Limitations

Hardening applied:
- **ZKP**: real Groth16 proofs only (no mock mode). The contract checks the issuer key, current year, minimum age and that the proof is bound to the citizen's wallet; the backend runs the same checks before spending gas.
- **VC**: signature, issuer, expiry and subject binding are verified by the backend before a request is accepted.
- **Secrets and configuration**: no secret is baked into the code. With `NODE_ENV=production` the backend **refuses to start** unless `JWT_SECRET` (32+ random characters, not a value that was ever published), `PRIVATE_KEY` (not Hardhat's public key), `FRONTEND_URL`/`CORS_ORIGINS`, `NOTARY_ACCOUNTS_FILE`, `CA_STORE_PATH` and `HARDHAT_RPC_URL` are set, and `OFFLINE_MODE` is off. In development a missing `JWT_SECRET` becomes a random per-process secret, and the backend warns if your `.env` still contains a published secret or key. `.env` values are loaded before anything reads them.
- **CORS and headers**: only the configured frontend origin(s) are allowed (HTTP and WebSocket), never `*`. `helmet` on the API; Swagger is off in production; Next.js sends `nosniff`, `X-Frame-Options: DENY`, a strict referrer policy and a camera/microphone permissions policy (no CSP yet: snarkjs needs WebAssembly).
- **Mock issuer**: random per-process signing secret unless `ISSUER_JWT_SECRET` is set, CORS limited to the frontend, wrong-OTP throttling per citizen and IP, 50 kB body limit, and it **refuses to run in production**.
- **Demo wallet**: embeds Hardhat's public test key in the browser, so it is disabled in production builds (`NEXT_PUBLIC_ENABLE_DEMO_WALLET=true` to force it on).
- **Repository hygiene**: generated deployment addresses, CA store, recordings and issuer key are git-ignored.
- **SBT metadata**: Base64-encoded `tokenURI` with escaped fields (no JSON injection via `documentType`).

Also fixed while running the full system end-to-end:
- Backend relayer (deployer key) now gets `NOTARY_ROLE` in `deploy.ts`; before, every on-chain video/sign/mint call reverted and the backend hid it.
- Mint no longer fabricates a random token ID when the on-chain mint fails; it returns an error and the request stays `SIGNED_CA` for retry.
- Backend signer uses ethers `NonceManager` (fixes "nonce has already been used" on back-to-back transactions).
- `GET /api/notarization/verify/:tokenId` returned HTTP 500 (BigInt in JSON); on-chain records are now returned as plain JSON.
- The `/verify` page was **fake** (any number or `0x…` string showed "valid"); it now queries the backend/blockchain, and unknown tokens/hashes are reported as not found.
- **Frontend redesign for end users.** Light mode is now the default and every page uses the same colour tokens (`globals.css`), so there is no more white-on-white text; dark mode is a clean variant of the same tokens. The decorative gradients, glow effects and the "Tuân thủ Luật Công chứng 2024" badge from the home page were removed, all user-facing text is plain English with the technical jargon kept out of the way (technical details such as DID, hashes and signatures are tucked into collapsible "Thông tin kỹ thuật" sections), `alert()` pop-ups became inline messages, and the home page search box now works (`/verify?q=<token or 0x hash>`). The `/citizen/wallet` and `/citizen/request` pages no longer bounce a logged-in user to the login page on a hard refresh.
- **Citizen and notary rooms are now in sync.** Both pages used to run on independent fake state (the notary's actions never reached the citizen). The room code is chosen by the server when the request is created and stored with it, `GET /api/notarization/room/:roomId` returns it, and both room pages poll it every 2s. Notary actions (record video → sign → mint) call the backend, and the citizen sees each step plus the real on-chain certificate. The notary dashboard also lists real requests from the backend (sample data only appears if the backend is unreachable).
- The citizen login page used to fabricate an unsigned VC in the browser (fake issuer `did:bneid:authority`, citizens that did not exist in the issuer). It now logs in through the BNeID issuer and stores the Ed25519-signed VC it returns, using the same demo citizens listed above.
- The mock issuer persists its signing key in `packages/mock-vneid-issuer/.issuer-key.json` (git-ignored), so its DID and previously issued VCs survive restarts. Deleting that file rotates the issuer key and invalidates old VCs (log in again).
- `.js`, `.d.ts` and `.map` build output inside `packages/backend/src` is no longer tracked; builds go to `dist/`.

Notary sign-in (added): notary-only endpoints are protected by a JWT guard and the frontend redirects signed-out users to `/notary/login`.
Remaining gaps: notary accounts live in a JSON file, not a real user store with password reset, MFA or audit logging; tokens are kept in `localStorage`; the relayer wallet also holds `NOTARY_ROLE` so the backend can send notary actions on-chain, which means a compromised backend could mint certificates (a production design would have each notary sign their own transactions or use a multisig).

Known limitations of this prototype (verified by reading the code and running the system; do not use in production as-is):
- **ZKP trusted setup is a single-party development setup** (fixed entropy). See Module B.
- **Data minimisation (done):** the W3C VC sent to the backend contains no birth year, no `isAbove18`, no ID number or its hash (the number itself encodes the birth year) and no address. Age and ID number live only in a separate **private ZK attestation** that the issuer returns to the citizen's browser; the backend never receives or relays it (the old `/identity/fetch-vc` relay was removed). The credential still carries the full name, nationality and residence province.
- The proof is tied to the credential through the DID (`didHash`), so a minor cannot combine an adult's proof with their own credential. The attestation is delivered over the citizen's authenticated session with the issuer and stored in the browser (`localStorage`); anyone with access to that browser profile can prove age as that citizen.
- The commitment `Poseidon(citizenId, secret)` is stable per citizen and secret, so requests from the same wallet/secret are linkable. The secret is stored in the browser's `localStorage`; losing it creates a new commitment.
- **Digital signatures use real cryptography but simulated CAs.** Each notary has an X.509 certificate (ECDSA P-256) issued by a simulated root CA (VNPT/Viettel/MISA) kept in `.ca-store.json`. Signing is a "remote signing" step on the server (like VNPT SmartCA); verification checks the chain against the trusted roots, validity at signing time, revocation, key usage, that the signer is the named notary, the signature, and that the signed payload is exactly this request's document hash and video session hash. These CAs are not the real Vietnamese CAs, the key store is a plain JSON file (no HSM), and the signature is verified off-chain (the contract stores it but does not verify it; P-256 on-chain verification needs RIP-7212).
- **Video evidence is server-side.** Session presence comes from authenticated signaling joins (notary token required, rooms exist only for real requests), and recordings are uploaded over the socket, hashed, hash-chained and stored by the server; the sealed session hash covers room, request, document, parties, times and both chains. Recordings are stored encrypted in `RECORDINGS_DIR` (see *Data storage and privacy*), and the citizen is identified by the request's wallet address rather than a wallet signature. `MIN_VIDEO_SESSION_SECONDS` defaults to 10 for demos; a real deployment would need a much longer minimum and liveness checks. What is recorded is each side's own camera stream, so it proves a session took place with both parties' devices, not that the person on camera is the citizen.
- **Citizen identity is a bearer token plus a wallet signature at initiation.** The wallet signature proves control of the wallet when the request is created; afterwards the citizen is identified by the 12 h token in `localStorage`, so anyone who copies it can read that request and join its room. The link between "the person BNeID authenticated" and "the person at the wallet" rests on the issuer's DID-bound attestation, not on a hardware-backed check. In-memory challenge and rate-limit state is lost on restart and is not shared between server instances.
- **Encryption at rest is server-side, not end-to-end.** The server holds `STORAGE_MASTER_KEY` and decrypts documents for the notary (who must read them to notarize), so whoever controls the running server and its key can read every document and recording. It protects a stolen disk, backup or IPFS pin, not a compromised backend. True end-to-end encryption would need a citizen-held key shared with the notary per request. The master key is read from an environment variable (no KMS/HSM), and in development a key is generated in `STORAGE_DIR/.dev-master-key`.
- **Retention and erasure are not implemented.** There is no expiry or deletion of documents and recordings, and nothing can be removed from the chain or from IPFS once pinned: a real deployment needs a retention policy consistent with the Law on Notarization and Decree 13/2023 (for example destroying a per-object key to make the ciphertext unreadable).
- **Reconciliation is manual and the database is a single SQLite file** (no replication or backup); see *Database vs chain*.
- Mock BNeID uses a fixed demo OTP (`123456`, configurable with `DEMO_OTP`) and demo citizens; it is a stand-in for the real identity provider and refuses to run in production.
- The notary dashboard falls back to local sample data only when the backend is unreachable.

---

## 🏗️ Technology Stack

| Layer | Technology |
|-------|-----------|
| ZKP System | Groth16 (SnarkJS) + Circom 2.x |
| ZKP Hash | Poseidon (ZK-friendly, BN128 field) |
| VC Signature | Ed25519 / Ed25519Signature2020 (verified in backend via `@noble/curves`) |
| VC Standard | W3C Verifiable Credentials 1.1 |
| DID Method | did:key (Ed25519 multibase) |
| SBT Standard | ERC-5192 (Minimal Soulbound NFTs) |
| Smart Contracts | Solidity 0.8.24 + OpenZeppelin 5.x |
| Development Chain | Hardhat + ethers.js v6 |
| Backend | NestJS + Socket.IO + TypeORM (SQLite) |
| Video | Native WebRTC (getUserMedia + RTCPeerConnection) |
| Storage | AES-256-GCM encrypted object store (local content-addressed, optional IPFS/Kubo pin) |
| Frontend | Next.js 14 (App Router) + TailwindCSS |
| UI Components | Lucide React + Framer Motion |

---

## 📜 License

MIT License — This is a research prototype. Not for production use without security audit.

---

*Built with ❤️ for Vietnam's digital transformation — Chuyển đổi số Việt Nam*
