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

### Step 2: Compile & Deploy Smart Contracts

Open **Terminal 1**:
```bash
# Start local Hardhat blockchain
npm run contracts:compile
cd packages/smart-contracts && npx hardhat node
```

Open **Terminal 2**:
```bash
# Deploy contracts (copy the output addresses!)
npm run contracts:deploy
```

> ⚠️ After deployment, copy the contract addresses from `packages/smart-contracts/deployments/localhost.json`
> and set them in `packages/backend/.env` and `packages/frontend/.env.local`

### Step 3: Configure Environment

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

1. Open `http://localhost:3002` → Click **Notary Dashboard**
2. See the pending request in the dashboard
3. Click **Join Session** → Enter the Room ID from the citizen
4. P2P video call establishes between citizen and notary
5. Review the document hash and citizen's ZKP proof
6. Select CA Provider (Viettel-CA / VNPT-CA)
7. Click **"Record Video Session"** → session hash computed
8. Click **"Sign with CA"** → mock CA signature generated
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

**Circuit: `AgeAndIdentityProof`**
- **Private inputs**: `birthYear`, `citizenIdSecret`, `rawCitizenId`
- **Public inputs**: `currentYear`, `minAge`
- **Outputs**: `isAbove18` (1/0), `citizenIdCommitmentHash` (Poseidon hash)

**Compiling the circuit** (optional, requires `circom` CLI):
```bash
# Linux/Mac
npm run zkp:compile

# Windows
cd packages/zkp-circuits && powershell scripts/compile.ps1
```

> **Note**: Pre-built mock artifacts are included for immediate use. The circuit compiles with circom ≥ 2.1.6.

### Module C: Smart Contracts

| Contract | Description |
|---------|-------------|
| `Groth16Verifier` | Auto-generated Groth16 verifier for AgeAndIdentityProof circuit |
| `NotarizationSBT` | ERC-5192 Soulbound Token, non-transferable notarization certificate |
| `NotarizationWorkflow` | State machine: INITIATED → VIDEO_VERIFIED → SIGNED_CA → NOTARIZED_MINTED |

```bash
# Compile
npm run contracts:compile

# Test
npm run contracts:test

# Deploy to local Hardhat
npm run contracts:deploy
```

### Module D: Backend API

NestJS application with Socket.IO WebRTC signaling.

**Key Endpoints**:
```
POST /api/notarization/initiate          # Start notarization
POST /api/notarization/:id/video-session # Record video hash
POST /api/notarization/:id/sign          # Submit CA signature
POST /api/notarization/:id/mint          # Mint SBT
GET  /api/notarization/:id               # Get request status
GET  /api/notarization/verify/:tokenId   # Verify by token ID
POST /api/document/upload                # Upload document
POST /api/identity/generate-proof        # Generate ZKP proof

WebSocket (Socket.IO): ws://localhost:3000/signaling
```

**Swagger UI**: http://localhost:3000/api/docs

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
# Smart contract tests
npm run contracts:test

# ZKP proof round-trip test
cd packages/zkp-circuits && npm test

# Backend unit tests
cd packages/backend && npm test
```

---

## 🛠️ ZKP Circuit Compilation (Advanced)

If you want to compile the circuit from source (requires `circom` binary):

**Install Circom:**
```bash
# Install Rust first
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Install Circom
cargo install --git https://github.com/iden3/circom.git

# Verify
circom --version
```

**Compile circuit:**
```bash
cd packages/zkp-circuits
bash scripts/compile.sh
```

This generates:
- `artifacts/circuit.wasm` — WebAssembly witness generator
- `artifacts/circuit_final.zkey` — Proving key
- `artifacts/verification_key.json` — Verification key
- `contracts/ZKPVerifier.sol` — Solidity verifier (copy to smart-contracts)

---

## ⚖️ Legal Compliance

This system is designed to comply with:
- **Luật Công chứng 2024** (Vietnam Digital Notarization Law 2024)
- **Nghị định 13/2023/NĐ-CP** (Personal Data Protection Decree)

### Privacy Architecture
- Citizen ID is **never stored** on-chain
- Only the **Poseidon commitment hash** of (citizenId, secret) is recorded
- ZKP proves age eligibility without revealing birth date
- Documents are encrypted before IPFS upload

### Data Flow
```
Citizen ID → [ZKP Circuit] → isAbove18 proof + Commitment Hash → Smart Contract
               ↑ PRIVATE, stays in browser
```

---

## 🏗️ Technology Stack

| Layer | Technology |
|-------|-----------|
| ZKP System | Groth16 (SnarkJS) + Circom 2.x |
| ZKP Hash | Poseidon (ZK-friendly, BN128 field) |
| VC Signature | Ed25519 / Ed25519Signature2020 |
| VC Standard | W3C Verifiable Credentials 1.1 |
| DID Method | did:key (Ed25519 multibase) |
| SBT Standard | ERC-5192 (Minimal Soulbound NFTs) |
| Smart Contracts | Solidity 0.8.24 + OpenZeppelin 5.x |
| Development Chain | Hardhat + ethers.js v6 |
| Backend | NestJS + Socket.IO + TypeORM (SQLite) |
| Video | Native WebRTC (getUserMedia + RTCPeerConnection) |
| Storage | Helia (IPFS, local node) |
| Frontend | Next.js 14 (App Router) + TailwindCSS |
| UI Components | Lucide React + Framer Motion |

---

## 📜 License

MIT License — This is a research prototype. Not for production use without security audit.

---

*Built with ❤️ for Vietnam's digital transformation — Chuyển đổi số Việt Nam*
