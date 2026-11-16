import "@nomicfoundation/hardhat-chai-matchers";
import { expect } from "chai";
import { ethers } from "hardhat";
// snarkjs / circomlibjs are loaded lazily inside before(): importing them at module load time
// breaks the chai matchers registration when other test files are loaded in the same mocha run.
import type { ZKProver as ZKProverType } from "../../zkp-circuits/src/prover";
import type { IssuerSim as IssuerSimType } from "../../zkp-circuits/test/helpers";

// These tests use REAL Groth16 proofs. Build the circuit first: npm run zkp:compile

const ADMIN_DELAY = 3600;
const DOC = "0x" + "ab".repeat(32);
const DOC2 = "0x" + "cd".repeat(32);
const VID = "0x" + "ef".repeat(32);

describe("NotarizationWorkflow (real ZK proofs)", function () {
  this.timeout(180_000);

  let workflow: any, sbt: any, verifier: any;
  let owner: any, notary: any, notary2: any, citizen: any, relayer: any, stranger: any;
  let issuer: IssuerSimType;
  let prover: ZKProverType;
  let IssuerSim: typeof IssuerSimType;
  let randomSecret: () => string;
  let year: number;
  const CITIZEN_ID = "001085012345";
  const DID = "did:citizen";
  const NOTARY_ROLE = ethers.keccak256(ethers.toUtf8Bytes("NOTARY_ROLE"));
  const ADMIN_ROLE = ethers.keccak256(ethers.toUtf8Bytes("ADMIN_ROLE"));

  // A proof only depends on (wallet, DID, year, issuer), not on the contract, so it is reused across tests
  const proofCache = new Map<string, readonly any[]>();
  async function proofFor(address: string, opts: { birthYear?: number; currentYear?: number; minAge?: number; issuer?: IssuerSimType; did?: string } = {}) {
    const who = opts.issuer ?? issuer;
    const key = JSON.stringify([address, opts.birthYear, opts.currentYear ?? year, opts.minAge, who.publicKey.x, opts.did ?? DID]);
    const hit = proofCache.get(key);
    if (hit) return hit;
    const pkg = await prover.generateProof({
      attestation: who.attest(opts.birthYear ?? 1985, CITIZEN_ID, opts.did ?? DID),
      secret: randomSecret(),
      currentYear: opts.currentYear ?? year,
      holderAddress: address,
      minAge: opts.minAge,
    });
    const c = pkg.solidityCalldata;
    const proof = [c.pA, c.pB, c.pC, c.pubSignals] as const;
    proofCache.set(key, proof);
    return proof;
  }

  const initiate = (caller: any, who: string, proof: readonly any[], doc = DOC, did = DID, type = "DOC_TYPE") =>
    workflow.connect(caller).initiateRequest(who, did, doc, type, ...proof);

  /** Open a request for `doc` and return its id. */
  async function open(doc = DOC): Promise<bigint> {
    await initiate(relayer, citizen.address, await proofFor(citizen.address), doc);
    return workflow.activeRequestOf(doc);
  }
  async function videoStep(id: bigint, who = notary) {
    const req = await workflow.getRequest(id);
    const start = req.createdAt + 1n;
    await workflow.connect(who).recordVideoSession(id, VID, start, start + 20n);
  }
  async function toSigned(id: bigint) {
    await videoStep(id);
    await workflow.connect(notary).submitCASignature(id, "0x" + "11".repeat(64), "did:notary");
  }

  before(async function () {
    const { ZKProver } = await import("../../zkp-circuits/src/prover");
    ({ IssuerSim, randomSecret } = await import("../../zkp-circuits/test/helpers"));
    prover = new ZKProver();
    await prover.init();
    issuer = await IssuerSim.create();
  });

  beforeEach(async function () {
    [owner, notary, notary2, citizen, relayer, stranger] = await ethers.getSigners();

    verifier = await (await ethers.getContractFactory("Groth16Verifier")).deploy();
    sbt = await (await ethers.getContractFactory("NotarizationSBT")).deploy(owner.address, owner.address);
    workflow = await (await ethers.getContractFactory("NotarizationWorkflow")).deploy(
      await sbt.getAddress(), await verifier.getAddress(), owner.address, ADMIN_DELAY,
    );
    await sbt.setWorkflowContract(await workflow.getAddress());
    await workflow.addNotary(notary.address);
    await workflow.addNotary(notary2.address);
    await workflow.setTrustedIssuerKey(issuer.publicKey.x, issuer.publicKey.y);
    year = Number(await workflow.currentYear());
  });

  // ---- the happy path and ZK checks ----------------------------------------------------------

  it("has no mock verification path any more", async function () {
    expect(workflow.setMockZKPMode).to.equal(undefined);
    expect(workflow.useMockZKP).to.equal(undefined);
  });

  it("completes the full workflow, relayed by a third party, and mints the SBT to the proven wallet", async function () {
    const proof = await proofFor(citizen.address);
    await expect(initiate(relayer, citizen.address, proof))
      .to.emit(workflow, "RequestInitiated").withArgs(1n, citizen.address, DOC, DID);

    let req = await workflow.getRequest(1);
    expect(req.state).to.equal(0n);
    expect(req.citizenAddress).to.equal(citizen.address);
    expect(req.docHash).to.equal(DOC);
    expect(req.citizenIdCommitmentHash).to.equal(ethers.toBeHex(proof[3][4], 32));
    expect(await workflow.activeRequestOf(DOC)).to.equal(1n);

    await videoStep(1n);
    await workflow.connect(notary).submitCASignature(1, "0x" + "11".repeat(64), "did:notary");
    await expect(workflow.connect(notary).mintNotarization(1, "ipfs://cid"))
      .to.emit(workflow, "NotarizationCompleted").withArgs(1n, 1n, DID);

    req = await workflow.getRequest(1);
    expect(req.state).to.equal(3n);
    expect(await sbt.ownerOf(1)).to.equal(citizen.address);
    const rec = await sbt.getRecord(1);
    expect(rec.docHash).to.equal(DOC);
    expect(rec.videoSessionHash).to.equal(VID);
    expect(rec.status).to.equal(0n);
  });

  it("rejects a proof bound to a different wallet (cannot be replayed by someone else)", async function () {
    const proof = await proofFor(citizen.address);
    await expect(initiate(stranger, stranger.address, proof)).to.be.revertedWith("ZKP: proof bound to another address");
  });

  it("rejects a proof issued to a different DID than the one in the request", async function () {
    const proof = await proofFor(citizen.address, { did: "did:someone-else" });
    await expect(initiate(relayer, citizen.address, proof)).to.be.revertedWith("ZKP: proof bound to another DID");
  });

  it("rejects a tampered proof", async function () {
    const [pA, pB, pC, sig] = await proofFor(citizen.address);
    const badA = [BigInt(pA[0]) + 1n, pA[1]];
    await expect(initiate(relayer, citizen.address, [badA, pB, pC, sig])).to.be.reverted;
  });

  it("rejects a proof for an under-age citizen (none can be produced) and for a lowered minAge", async function () {
    await expect(proofFor(citizen.address, { birthYear: year - 10 })).to.be.rejected;
    const lax = await proofFor(citizen.address, { birthYear: year - 10, minAge: 5 });
    await expect(initiate(relayer, citizen.address, lax)).to.be.revertedWith("ZKP: wrong minimum age");
  });

  it("rejects a proof from an untrusted issuer, for the wrong year, and before an issuer key is set", async function () {
    const rogue = await IssuerSim.create();
    await expect(initiate(relayer, citizen.address, await proofFor(citizen.address, { issuer: rogue }))).to.be.revertedWith("ZKP: untrusted issuer");
    await expect(initiate(relayer, citizen.address, await proofFor(citizen.address, { currentYear: year + 5 }))).to.be.revertedWith("ZKP: wrong year");

    const fresh = await (await ethers.getContractFactory("NotarizationWorkflow")).deploy(
      await sbt.getAddress(), await verifier.getAddress(), owner.address, ADMIN_DELAY,
    );
    await expect(
      fresh.connect(relayer).initiateRequest(citizen.address, DID, DOC, "T", ...(await proofFor(citizen.address))),
    ).to.be.revertedWith("Workflow: issuer key not set");
    await expect(fresh.connect(stranger).setTrustedIssuerKey(1, 2)).to.be.revertedWithCustomError(fresh, "AccessControlUnauthorizedAccount");
  });

  // ---- input bounds ---------------------------------------------------------------------------

  it("bounds the size of strings and rejects empty values", async function () {
    const proof = await proofFor(citizen.address);
    await expect(initiate(relayer, citizen.address, proof, ethers.ZeroHash)).to.be.revertedWith("Workflow: empty document hash");
    await expect(initiate(relayer, citizen.address, proof, DOC, DID, "")).to.be.revertedWith("Workflow: bad document type length");
    await expect(initiate(relayer, citizen.address, proof, DOC, DID, "X".repeat(65))).to.be.revertedWith("Workflow: bad document type length");
    await expect(initiate(relayer, citizen.address, proof, DOC, "d".repeat(257))).to.be.revertedWith("Workflow: bad DID length");
    await expect(initiate(relayer, ethers.ZeroAddress, proof)).to.be.revertedWith("Workflow: zero citizen");
  });

  // ---- one document, one active notarization --------------------------------------------------

  it("does not let the same document be notarized twice, until the first one is revoked", async function () {
    await open(DOC);
    const proof = await proofFor(citizen.address);
    await expect(initiate(relayer, citizen.address, proof, DOC)).to.be.revertedWith("Workflow: document already has an active notarization");
    await initiate(relayer, citizen.address, proof, DOC2); // a different document is fine

    await workflow.revokeNotarization(1, "cancelled");
    expect(await workflow.activeRequestOf(DOC)).to.equal(0n);
    await initiate(relayer, citizen.address, proof, DOC); // freed
    expect(await workflow.activeRequestOf(DOC)).to.equal(3n);
  });

  it("a completed notarization keeps its document locked", async function () {
    const id = await open();
    await toSigned(id);
    await workflow.connect(notary).mintNotarization(id, "cid");
    await expect(initiate(relayer, citizen.address, await proofFor(citizen.address))).to.be.revertedWith("Workflow: document already has an active notarization");
  });

  // ---- unknown requests -----------------------------------------------------------------------

  it("every step refuses a request id that does not exist (an unknown id is not 'INITIATED')", async function () {
    const msg = "Workflow: request does not exist";
    await expect(workflow.connect(notary).recordVideoSession(999, VID, 1, 2)).to.be.revertedWith(msg);
    await expect(workflow.connect(notary).submitCASignature(999, "0x01", "did:n")).to.be.revertedWith(msg);
    await expect(workflow.connect(notary).mintNotarization(999, "cid")).to.be.revertedWith(msg);
    await expect(workflow.revokeNotarization(999, "x")).to.be.revertedWith(msg);
    await expect(workflow.getRequest(999)).to.be.revertedWith(msg);
    await expect(workflow.getRequest(0)).to.be.revertedWith(msg);
  });

  // ---- video session --------------------------------------------------------------------------

  it("rejects impossible or implausible video session times", async function () {
    const id = await open();
    const req = await workflow.getRequest(id);
    const now = req.createdAt;
    await expect(workflow.connect(notary).recordVideoSession(id, VID, now + 20n, now + 10n)).to.be.revertedWith("Workflow: bad session interval");
    await expect(workflow.connect(notary).recordVideoSession(id, VID, now + 5n, now + 5n)).to.be.revertedWith("Workflow: bad session interval");
    await expect(workflow.connect(notary).recordVideoSession(id, VID, now, now + 10n ** 13n)).to.be.revertedWith("Workflow: session ends in the future");
    await expect(workflow.connect(notary).recordVideoSession(id, VID, now - 3600n, now - 3500n)).to.be.revertedWith("Workflow: session predates the request");
    await expect(workflow.connect(notary).recordVideoSession(id, ethers.ZeroHash, now, now + 10n)).to.be.revertedWith("Workflow: empty video hash");
  });

  // ---- state machine and notary continuity ----------------------------------------------------

  it("enforces the order of steps, and a step cannot be repeated", async function () {
    const id = await open();
    await expect(workflow.connect(notary).submitCASignature(id, "0x01", "did:n")).to.be.revertedWith("Workflow: invalid state");
    await expect(workflow.connect(notary).mintNotarization(id, "cid")).to.be.revertedWith("Workflow: invalid state");
    await videoStep(id);
    await expect(videoStep(id)).to.be.revertedWith("Workflow: invalid state");
    await workflow.connect(notary).submitCASignature(id, "0x" + "11".repeat(64), "did:notary");
    await expect(workflow.connect(notary).submitCASignature(id, "0x01", "did:n")).to.be.revertedWith("Workflow: invalid state");
    await workflow.connect(notary).mintNotarization(id, "cid");
    await expect(workflow.connect(notary).mintNotarization(id, "cid")).to.be.revertedWith("Workflow: invalid state");
  });

  it("the notary who recorded the video is the one who signs and mints", async function () {
    const id = await open();
    await videoStep(id, notary);
    const msg = "Workflow: not the notary of this request";
    await expect(workflow.connect(notary2).submitCASignature(id, "0x" + "11".repeat(64), "did:n2")).to.be.revertedWith(msg);
    await workflow.connect(notary).submitCASignature(id, "0x" + "11".repeat(64), "did:n1");
    await expect(workflow.connect(notary2).mintNotarization(id, "cid")).to.be.revertedWith(msg);
    await workflow.connect(notary).mintNotarization(id, "cid");
  });

  it("bounds signature, DID and CID sizes", async function () {
    const id = await open();
    await videoStep(id);
    await expect(workflow.connect(notary).submitCASignature(id, "0x", "did:n")).to.be.revertedWith("Workflow: bad signature length");
    await expect(workflow.connect(notary).submitCASignature(id, "0x" + "11".repeat(513), "did:n")).to.be.revertedWith("Workflow: bad signature length");
    await expect(workflow.connect(notary).submitCASignature(id, "0x11", "")).to.be.revertedWith("Workflow: bad DID length");
    await workflow.connect(notary).submitCASignature(id, "0x11", "did:n");
    await expect(workflow.connect(notary).mintNotarization(id, "Q".repeat(129))).to.be.revertedWith("Workflow: CID too long");
  });

  it("restricts notary actions to notaries", async function () {
    const id = await open();
    await expect(workflow.connect(citizen).recordVideoSession(id, VID, 1, 2)).to.be.revertedWithCustomError(workflow, "AccessControlUnauthorizedAccount");
    await expect(workflow.connect(stranger).mintNotarization(id, "c")).to.be.revertedWithCustomError(workflow, "AccessControlUnauthorizedAccount");
  });

  // ---- revocation -----------------------------------------------------------------------------

  it("revokes a pending request and a completed notarization (the SBT too), only once, only by an admin", async function () {
    const a = await open(DOC);
    await expect(workflow.connect(stranger).revokeNotarization(a, "x")).to.be.revertedWithCustomError(workflow, "AccessControlUnauthorizedAccount");
    await expect(workflow.revokeNotarization(a, "reason")).to.emit(workflow, "NotarizationRevoked").withArgs(a, DOC, "reason");
    expect((await workflow.getRequest(a)).state).to.equal(4n);
    await expect(workflow.revokeNotarization(a, "again")).to.be.revertedWith("Workflow: already revoked");

    const b = await open(DOC2);
    await toSigned(b);
    await workflow.connect(notary).mintNotarization(b, "cid");
    await workflow.revokeNotarization(b, "fraud");
    expect((await sbt.getRecord(1)).status).to.equal(1n);
    await expect(workflow.connect(notary).mintNotarization(b, "cid")).to.be.revertedWith("Workflow: invalid state");
  });

  // ---- pause ----------------------------------------------------------------------------------

  it("can be paused: new work stops, revocation still works, then it resumes", async function () {
    const id = await open();
    await expect(workflow.connect(stranger).pause()).to.be.revertedWithCustomError(workflow, "AccessControlUnauthorizedAccount");
    await workflow.pause();

    const proof = await proofFor(citizen.address);
    await expect(initiate(relayer, citizen.address, proof, DOC2)).to.be.revertedWithCustomError(workflow, "EnforcedPause");
    await expect(videoStep(id)).to.be.revertedWithCustomError(workflow, "EnforcedPause");
    await expect(workflow.revokeNotarization(id, "emergency")).to.not.be.reverted; // admin can still act

    await workflow.unpause();
    await initiate(relayer, citizen.address, proof, DOC2);
  });

  // ---- administration -------------------------------------------------------------------------

  it("the default admin cannot be swapped instantly: handover is two-step and delayed", async function () {
    expect(await workflow.defaultAdminDelay()).to.equal(BigInt(ADMIN_DELAY));
    await workflow.beginDefaultAdminTransfer(stranger.address);
    await expect(workflow.connect(stranger).acceptDefaultAdminTransfer()).to.be.revertedWithCustomError(workflow, "AccessControlEnforcedDefaultAdminDelay");
    await expect(workflow.renounceRole(await workflow.DEFAULT_ADMIN_ROLE(), owner.address)).to.be.reverted; // not without the delay
    expect(await workflow.defaultAdmin()).to.equal(owner.address);
  });

  it("notaries are added and removed by an admin", async function () {
    await expect(workflow.connect(stranger).addNotary(stranger.address)).to.be.revertedWithCustomError(workflow, "AccessControlUnauthorizedAccount");
    await workflow.addNotary(stranger.address);
    expect(await workflow.hasRole(NOTARY_ROLE, stranger.address)).to.equal(true);
    await workflow.removeNotary(stranger.address);
    expect(await workflow.hasRole(NOTARY_ROLE, stranger.address)).to.equal(false);
    expect(await workflow.hasRole(ADMIN_ROLE, owner.address)).to.equal(true);
  });
});
