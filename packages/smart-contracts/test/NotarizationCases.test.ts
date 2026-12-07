import "@nomicfoundation/hardhat-chai-matchers";
import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import type { ZKProver as ZKProverType } from "../../zkp-circuits/src/prover";
import type { IssuerSim as IssuerSimType } from "../../zkp-circuits/test/helpers";

// Multi-party cases under a registered profile (GĐ 1): joining, per-party EIP-712 signatures, ordering, expiry.
// Real Groth16 proofs (npm run zkp:compile first).

const DOC = "0x" + "a1".repeat(32);
const DOC2 = "0x" + "b2".repeat(32);
const VID = "0x" + "ef".repeat(32);
const POA = ethers.id("POA@1");
const PRINCIPAL = ethers.id("PRINCIPAL");
const AGENT = ethers.id("AGENT");
const PROFILE_HASH = ethers.id("profile-poa-v1-rules");
const DAY = 86400n;

describe("NotarizationWorkflow - profiles and multi-party cases", function () {
  this.timeout(240_000);

  let workflow: any, sbt: any;
  let owner: any, notary: any, alice: any, bob: any, carol: any, relayer: any, stranger: any;
  let issuer: IssuerSimType;
  let prover: ZKProverType;
  let IssuerSim: typeof IssuerSimType;
  let randomSecret: () => string;
  let year: number;

  const people: Record<string, { id: string; did: string }> = {};
  const proofCache = new Map<string, any>();
  /** A person is identified by (citizen id number, DID): different people get different commitments. */
  async function proofFor(signer: any, person: string, did?: string) {
    const p = people[person];
    const useDid = did ?? p.did;
    const key = [signer.address, p.id, useDid, year].join("|");
    const hit = proofCache.get(key);
    if (hit) return hit;
    const pkg = await prover.generateProof({
      attestation: issuer.attest(1985, p.id, p.did),
      secret: randomSecret(),
      currentYear: year,
      holderAddress: signer.address,
    });
    const c = pkg.solidityCalldata;
    const proof = { pA: c.pA, pB: c.pB, pC: c.pC, pubSignals: c.pubSignals };
    proofCache.set(key, proof);
    return proof;
  }

  const poaParties = () => [
    { wallet: alice.address, role: PRINCIPAL },
    { wallet: bob.address, role: AGENT },
  ];

  async function registerPoa(opts: { sequential?: boolean; partySignatures?: boolean; maxValidity?: bigint; minNotice?: number } = {}) {
    await workflow.registerProfile(
      POA, "POA", PROFILE_HASH,
      [{ role: PRINCIPAL, min: 1, max: 1 }, { role: AGENT, min: 1, max: 1 }],
      opts.sequential ?? true, opts.partySignatures ?? true, opts.maxValidity ?? 0n, 7, false, opts.minNotice ?? 0,
    );
  }
  async function openCase(doc = DOC, expiresAt = 0n, parties = poaParties()) {
    await workflow.connect(relayer).initiateCase(POA, doc, ethers.ZeroHash, 1, expiresAt, parties, people.alice.did, await proofFor(alice, "alice"));
    return workflow.activeRequestOf(doc);
  }
  async function join(id: bigint, signer: any, person: string) {
    return workflow.connect(relayer).joinCase(id, signer.address, people[person].did, await proofFor(signer, person));
  }
  async function toVideo(id: bigint) {
    const req = await workflow.getRequest(id);
    const start = req.createdAt + 1n;
    await workflow.connect(notary).recordVideoSession(id, VID, start, start + 20n);
  }
  async function partySig(id: bigint, idx: number, signer: any, over?: { docHash?: string }) {
    const req = await workflow.getRequest(id);
    const info = await workflow.caseInfo(id);
    const dom = await workflow.eip712Domain();
    return signer.signTypedData(
      { name: dom.name, version: dom.version, chainId: dom.chainId, verifyingContract: dom.verifyingContract },
      { PartySign: [
        { name: "requestId", type: "uint256" }, { name: "partyIndex", type: "uint256" },
        { name: "docHash", type: "bytes32" }, { name: "profileHash", type: "bytes32" },
      ] },
      { requestId: id, partyIndex: idx, docHash: over?.docHash ?? req.docHash, profileHash: info.profileHash },
    );
  }
  async function readyToSign() {
    await registerPoa();
    const id = await openCase();
    await join(id, bob, "bob");
    await toVideo(id);
    return id;
  }
  async function signedByAll(id: bigint) {
    await workflow.submitPartySignature(id, 0, await partySig(id, 0, alice));
    await workflow.submitPartySignature(id, 1, await partySig(id, 1, bob));
  }

  before(async function () {
    const { ZKProver } = await import("../../zkp-circuits/src/prover");
    ({ IssuerSim, randomSecret } = await import("../../zkp-circuits/test/helpers"));
    prover = new ZKProver();
    await prover.init();
    issuer = await IssuerSim.create();
    people.alice = { id: "001085012345", did: "did:alice" };
    people.bob = { id: "001090054321", did: "did:bob" };
    people.carol = { id: "001070099999", did: "did:carol" };
  });

  beforeEach(async function () {
    [owner, notary, alice, bob, carol, relayer, stranger] = await ethers.getSigners();
    const verifier = await (await ethers.getContractFactory("Groth16Verifier")).deploy();
    sbt = await (await ethers.getContractFactory("NotarizationSBT")).deploy(owner.address, owner.address);
    workflow = await (await ethers.getContractFactory("NotarizationWorkflow")).deploy(
      await sbt.getAddress(), await verifier.getAddress(), owner.address, 3600,
    );
    await sbt.setWorkflowContract(await workflow.getAddress());
    await workflow.addNotary(notary.address);
    await workflow.setTrustedIssuerKey(issuer.publicKey.x, issuer.publicKey.y);
    year = Number(await workflow.currentYear());
  });

  // ---- profile registry ----------------------------------------------------------------------

  it("registers a profile (admin only), keeps its hash, and never lets it be overwritten", async function () {
    const roles = [{ role: PRINCIPAL, min: 1, max: 1 }, { role: AGENT, min: 1, max: 1 }];
    await expect(workflow.connect(stranger).registerProfile(POA, "POA", PROFILE_HASH, roles, true, true, 0, 7, false, 0))
      .to.be.revertedWithCustomError(workflow, "AccessControlUnauthorizedAccount");
    await expect(workflow.registerProfile(POA, "POA", PROFILE_HASH, roles, true, true, 0, 7, false, 0))
      .to.emit(workflow, "ProfileRegistered").withArgs(POA, "POA", PROFILE_HASH);

    const p = await workflow.getProfile(POA);
    expect(p.hash).to.equal(PROFILE_HASH);
    expect(p.active).to.equal(true);
    expect(p.roles.length).to.equal(2);
    await expect(workflow.registerProfile(POA, "POA", ethers.id("other"), roles, true, true, 0, 7, false, 0))
      .to.be.revertedWithCustomError(workflow, "ProfileAlreadyRegistered");
    await expect(workflow.getProfile(ethers.id("nope"))).to.be.revertedWithCustomError(workflow, "UnknownProfile");
  });

  it("rejects malformed profiles", async function () {
    const ok = [{ role: PRINCIPAL, min: 1, max: 1 }];
    const reg = (id: string, name: string, hash: string, roles: any[]) => workflow.registerProfile(id, name, hash, roles, false, false, 0, 7, false, 0);
    await expect(reg(ethers.ZeroHash, "X", PROFILE_HASH, ok)).to.be.revertedWithCustomError(workflow, "BadProfileId");
    await expect(reg(await workflow.LEGACY_PROFILE(), "X", PROFILE_HASH, ok)).to.be.revertedWithCustomError(workflow, "BadProfileId");
    await expect(reg(POA, "X", ethers.ZeroHash, ok)).to.be.revertedWithCustomError(workflow, "EmptyProfileHash");
    await expect(reg(POA, "", PROFILE_HASH, ok)).to.be.revertedWithCustomError(workflow, "BadProfileName");
    await expect(reg(POA, "X", PROFILE_HASH, [])).to.be.revertedWithCustomError(workflow, "BadRoleCount");
    await expect(reg(POA, "X", PROFILE_HASH, [{ role: PRINCIPAL, min: 0, max: 0 }])).to.be.revertedWithCustomError(workflow, "BadRoleBounds");
    await expect(reg(POA, "X", PROFILE_HASH, [{ role: PRINCIPAL, min: 2, max: 1 }])).to.be.revertedWithCustomError(workflow, "BadRoleBounds");
    await expect(reg(POA, "X", PROFILE_HASH, [ok[0], ok[0]])).to.be.revertedWithCustomError(workflow, "DuplicateRole");
  });

  it("an inactive profile cannot open new cases, and an unknown one never could", async function () {
    await registerPoa();
    await workflow.setProfileActive(POA, false);
    const proof = await proofFor(alice, "alice");
    await expect(workflow.connect(relayer).initiateCase(POA, DOC, ethers.ZeroHash, 1, 0, poaParties(), "did:alice", proof))
      .to.be.revertedWithCustomError(workflow, "ProfileIsNotActive");
    await expect(workflow.connect(relayer).initiateCase(ethers.id("nope"), DOC, ethers.ZeroHash, 1, 0, poaParties(), "did:alice", proof))
      .to.be.revertedWithCustomError(workflow, "UnknownProfile");
    await workflow.setProfileActive(POA, true);
    await workflow.connect(relayer).initiateCase(POA, DOC, ethers.ZeroHash, 1, 0, poaParties(), "did:alice", proof);
  });

  // ---- opening and joining -------------------------------------------------------------------

  it("opens a case: the opener's proof is checked, the parties are fixed, the profile hash is anchored", async function () {
    await registerPoa();
    await expect(workflow.connect(relayer).initiateCase(POA, DOC, ethers.ZeroHash, 1, 0, poaParties(), "did:alice", await proofFor(alice, "alice")))
      .to.emit(workflow, "CaseOpened").withArgs(1n, POA, 2n, 0n);

    const info = await workflow.caseInfo(1);
    expect(info.profileId).to.equal(POA);
    expect(info.profileHash).to.equal(PROFILE_HASH);
    expect(info.partyCount).to.equal(2n);
    expect(info.joinedCount).to.equal(1n);
    const req = await workflow.getRequest(1);
    expect(req.citizenAddress).to.equal(alice.address);
    expect(req.documentType).to.equal("POA");

    const parties = await workflow.getParties(1);
    expect(parties[0].joined).to.equal(true);
    expect(parties[1].joined).to.equal(false);
    expect(parties[1].wallet).to.equal(bob.address);
  });

  it("checks the invitee list against the profile", async function () {
    await registerPoa();
    const proof = await proofFor(alice, "alice");
    const open = (parties: any[]) => workflow.connect(relayer).initiateCase(POA, DOC, ethers.ZeroHash, 1, 0, parties, "did:alice", proof);
    await expect(open([])).to.be.revertedWithCustomError(workflow, "BadPartyCount");
    await expect(open([{ wallet: alice.address, role: PRINCIPAL }])).to.be.revertedWithCustomError(workflow, "WrongNumberOfPartiesForARole");
    await expect(open([{ wallet: alice.address, role: PRINCIPAL }, { wallet: bob.address, role: ethers.id("WITNESS") }]))
      .to.be.revertedWithCustomError(workflow, "RoleNotInProfile");
    await expect(open([{ wallet: alice.address, role: PRINCIPAL }, { wallet: alice.address, role: AGENT }]))
      .to.be.revertedWithCustomError(workflow, "DuplicateParty");
    await expect(open([{ wallet: alice.address, role: PRINCIPAL }, { wallet: ethers.ZeroAddress, role: AGENT }]))
      .to.be.revertedWithCustomError(workflow, "ZeroParty");
    // the opener is the first invitee, so here bob opens (his proof) with the roles in the wrong order
    await expect(workflow.connect(relayer).initiateCase(POA, DOC, ethers.ZeroHash, 1, 0,
      [{ wallet: bob.address, role: AGENT }, { wallet: alice.address, role: PRINCIPAL }], "did:bob", await proofFor(bob, "bob")))
      .to.be.revertedWithCustomError(workflow, "PartiesOutOfRoleOrder");
    await expect(open([{ wallet: alice.address, role: PRINCIPAL }, { wallet: bob.address, role: AGENT }, { wallet: carol.address, role: AGENT }]))
      .to.be.revertedWithCustomError(workflow, "WrongNumberOfPartiesForARole");
  });

  it("the opener's proof must be bound to the first invitee", async function () {
    await registerPoa();
    // bob's proof, but alice is the opener
    await expect(workflow.connect(relayer).initiateCase(POA, DOC, ethers.ZeroHash, 1, 0, poaParties(), "did:alice", await proofFor(bob, "bob", "did:alice")))
      .to.be.revertedWith("ZKP: proof bound to another address");
  });

  it("an invited party joins with their own proof; a stranger, a replay and the same person twice are refused", async function () {
    await registerPoa();
    const id = await openCase();

    // a stranger is not on the invitation list, even with a perfectly valid proof
    await expect(join(id, stranger, "carol")).to.be.revertedWithCustomError(workflow, "NotAnInvitedParty");
    // bob's seat cannot be taken with a proof bound to someone else's wallet
    await expect(workflow.connect(relayer).joinCase(id, bob.address, people.bob.did, await proofFor(carol, "carol", people.bob.did)))
      .to.be.revertedWith("ZKP: proof bound to another address");
    // the opener cannot join twice
    await expect(join(id, alice, "alice")).to.be.revertedWithCustomError(workflow, "PartyAlreadyJoined");

    await expect(join(id, bob, "bob")).to.emit(workflow, "PartyJoined").withArgs(id, 1n, bob.address, AGENT);
    expect((await workflow.caseInfo(id)).joinedCount).to.equal(2n);
    await expect(join(id, bob, "bob")).to.be.revertedWithCustomError(workflow, "PartyAlreadyJoined");
  });

  it("the same identity commitment cannot take two seats (a reused secret is caught; see the limitation in the docs)", async function () {
    await registerPoa();
    const id = await openCase();
    // alice's attestation and secret, presented again from bob's wallet: same commitment as the opener
    const secret = randomSecret();
    const mk = async (holder: any) => {
      const c = (await prover.generateProof({
        attestation: issuer.attest(1985, people.alice.id, people.alice.did), secret, currentYear: year, holderAddress: holder.address,
      })).solidityCalldata;
      return { pA: c.pA, pB: c.pB, pC: c.pC, pubSignals: c.pubSignals };
    };
    // the opener used another secret, so first prove the guard with two seats using the SAME secret
    const id2 = await (async () => {
      await workflow.connect(relayer).initiateCase(POA, DOC2, ethers.ZeroHash, 1, 0, poaParties(), people.alice.did, await mk(alice));
      return workflow.activeRequestOf(DOC2);
    })();
    await expect(workflow.connect(relayer).joinCase(id2, bob.address, people.alice.did, await mk(bob)))
      .to.be.revertedWithCustomError(workflow, "SamePersonAlreadyInThisCase");
    // a different person (bob) is fine on the first case
    await join(id, bob, "bob");
  });

  it("does not let the same document be opened twice, and freeing works after revocation", async function () {
    await registerPoa();
    const id = await openCase(DOC);
    await expect(workflow.connect(relayer).initiateCase(POA, DOC, ethers.ZeroHash, 1, 0, poaParties(), "did:alice", await proofFor(alice, "alice")))
      .to.be.revertedWith("Workflow: document already has an active notarization");
    await workflow.revokeNotarization(id, "cancelled");
    await openCase(DOC);
  });

  it("one asset, one active notarization: a second document about the same asset is refused until the first is revoked", async function () {
    await registerPoa();
    const ASSET = ethers.id("LAND:BD123456");
    const open = (doc: string, asset: string) =>
      workflow.connect(relayer).initiateCase(POA, doc, asset, 1, 0, poaParties(), people.alice.did, proofCache);
    const proofCache = await proofFor(alice, "alice");
    await open(DOC, ASSET);
    const first = await workflow.activeRequestOf(DOC);
    expect(await workflow.activeRequestOfAsset(ASSET)).to.equal(first);
    expect(await workflow.assetOfRequest(first)).to.equal(ASSET);
    // another document hash, same asset
    await expect(open(DOC2, ASSET)).to.be.revertedWithCustomError(workflow, "AssetAlreadyInUse");
    expect(await workflow.activeRequestOf(DOC2)).to.equal(0n);
    // another asset is fine; no asset (zero) never collides
    await open(DOC2, ethers.id("LAND:OTHER"));
    // revocation frees the asset
    await workflow.revokeNotarization(first, "cancelled");
    expect(await workflow.activeRequestOfAsset(ASSET)).to.equal(0n);
    await open(ethers.id("doc3"), ASSET);
  });

  // ---- the notary cannot move on until everyone is in ----------------------------------------

  it("the video step needs every party to have joined", async function () {
    await registerPoa();
    const id = await openCase();
    const req = await workflow.getRequest(id);
    await expect(workflow.connect(notary).recordVideoSession(id, VID, req.createdAt + 1n, req.createdAt + 20n))
      .to.be.revertedWithCustomError(workflow, "NotAllPartiesHaveJoined");
    await join(id, bob, "bob");
    await workflow.connect(notary).recordVideoSession(id, VID, req.createdAt + 1n, req.createdAt + 20n);
  });

  it("nobody can join after the video step", async function () {
    await registerPoa();
    const id = await openCase();
    await join(id, bob, "bob");
    await toVideo(id);
    await expect(join(id, bob, "bob")).to.be.revertedWith("Workflow: invalid state");
  });

  // ---- party signatures ----------------------------------------------------------------------

  it("completes a two-party power of attorney: join, video, both sign in order, notary seals and mints once", async function () {
    const id = await readyToSign();
    await expect(workflow.submitPartySignature(id, 0, await partySig(id, 0, alice)))
      .to.emit(workflow, "PartySigned");
    await workflow.submitPartySignature(id, 1, await partySig(id, 1, bob));
    expect((await workflow.caseInfo(id)).signedCount).to.equal(2n);

    await workflow.connect(notary).submitCASignature(id, "0x" + "11".repeat(64), "did:notary");
    await expect(workflow.connect(notary).mintNotarization(id, "ipfs://cid")).to.emit(workflow, "NotarizationCompleted");

    expect(await sbt.ownerOf(1)).to.equal(alice.address);
    expect((await sbt.getRecord(1)).documentType).to.equal("POA");
    const info = await workflow.caseInfo(id);
    expect(info.partiesRoot).to.not.equal(ethers.ZeroHash);
    expect(await workflow.isValid(id)).to.equal(true);
  });

  it("refuses to seal or mint while a party has not signed", async function () {
    const id = await readyToSign();
    await expect(workflow.connect(notary).submitCASignature(id, "0x11", "did:n")).to.be.revertedWithCustomError(workflow, "NotAllPartiesHaveSigned");
    await workflow.submitPartySignature(id, 0, await partySig(id, 0, alice));
    await expect(workflow.connect(notary).submitCASignature(id, "0x11", "did:n")).to.be.revertedWithCustomError(workflow, "NotAllPartiesHaveSigned");
    await workflow.submitPartySignature(id, 1, await partySig(id, 1, bob));
    await workflow.connect(notary).submitCASignature(id, "0x11", "did:n");
  });

  it("signing is in order for a sequential profile: the agent cannot sign before the principal", async function () {
    const id = await readyToSign();
    await expect(workflow.submitPartySignature(id, 1, await partySig(id, 1, bob))).to.be.revertedWithCustomError(workflow, "NotThisPartysTurn");
    await workflow.submitPartySignature(id, 0, await partySig(id, 0, alice));
    await workflow.submitPartySignature(id, 1, await partySig(id, 1, bob));
  });

  it("a non-sequential profile lets the parties sign in any order", async function () {
    await registerPoa({ sequential: false });
    const id = await openCase();
    await join(id, bob, "bob");
    await toVideo(id);
    await workflow.submitPartySignature(id, 1, await partySig(id, 1, bob));
    await workflow.submitPartySignature(id, 0, await partySig(id, 0, alice));
  });

  it("a signature must come from the party's own wallet, over this document, this party and this profile", async function () {
    const id = await readyToSign();
    // alice's signature on bob's seat (and the reverse)
    await workflow.submitPartySignature(id, 0, await partySig(id, 0, alice));
    await expect(workflow.submitPartySignature(id, 1, await partySig(id, 1, alice))).to.be.revertedWithCustomError(workflow, "SignatureIsNotFromThisParty");
    // a signature over another document
    await expect(workflow.submitPartySignature(id, 1, await partySig(id, 1, bob, { docHash: DOC2 }))).to.be.revertedWithCustomError(workflow, "SignatureIsNotFromThisParty");
    // a stranger's signature
    await expect(workflow.submitPartySignature(id, 1, await partySig(id, 1, stranger))).to.be.revertedWithCustomError(workflow, "SignatureIsNotFromThisParty");
    // a signature for the other party index
    await expect(workflow.submitPartySignature(id, 1, await partySig(id, 0, bob))).to.be.revertedWithCustomError(workflow, "SignatureIsNotFromThisParty");
    // malformed length and out-of-range index
    await expect(workflow.submitPartySignature(id, 1, "0x1234")).to.be.revertedWith("Workflow: bad signature length");
    await expect(workflow.submitPartySignature(id, 5, await partySig(id, 1, bob))).to.be.revertedWithCustomError(workflow, "NoSuchParty");
  });

  it("a party signs only once, and a signature cannot be replayed on another request", async function () {
    await registerPoa({ sequential: false });
    const a = await openCase(DOC);
    await join(a, bob, "bob");
    await toVideo(a);
    const sig = await partySig(a, 0, alice);
    await workflow.submitPartySignature(a, 0, sig);
    await expect(workflow.submitPartySignature(a, 0, sig)).to.be.revertedWithCustomError(workflow, "PartyAlreadySigned");

    const b = await openCase(DOC2);
    await join(b, bob, "bob");
    await toVideo(b);
    await expect(workflow.submitPartySignature(b, 0, sig)).to.be.revertedWithCustomError(workflow, "SignatureIsNotFromThisParty");
  });

  it("party signatures are only possible after the notary verified the parties", async function () {
    await registerPoa();
    const id = await openCase();
    await join(id, bob, "bob");
    // still INITIATED: the signature itself is valid for this request but the step is not open yet
    await expect(workflow.submitPartySignature(id, 0, await partySig(id, 0, alice))).to.be.revertedWith("Workflow: invalid state");
  });

  it("a profile without party signatures lets the notary seal straight away (still needs everyone joined)", async function () {
    await registerPoa({ partySignatures: false, sequential: false });
    const id = await openCase();
    await join(id, bob, "bob");
    await toVideo(id);
    await expect(workflow.submitPartySignature(id, 0, await partySig(id, 0, alice))).to.be.revertedWithCustomError(workflow, "ThisProfileHasNoPartySignatures");
    await workflow.connect(notary).submitCASignature(id, "0x11", "did:n");
  });

  // ---- channel and sealed record (will) ------------------------------------------------------

  const WILL = ethers.id("WILL@1");
  const TESTATOR = ethers.id("TESTATOR");
  const WITNESS = ethers.id("WITNESS");
  const registerWill = () =>
    workflow.registerProfile(WILL, "WILL", ethers.id("will-rules"),
      [{ role: TESTATOR, min: 1, max: 1 }, { role: WITNESS, min: 0, max: 2 }], true, true, 0, 3, true, 0);
  const openWill = async (doc: string, channel: number, parties: any[]) =>
    workflow.connect(relayer).initiateCase(WILL, doc, ethers.ZeroHash, channel, 0, parties, people.alice.did, await proofFor(alice, "alice"));

  it("the channel is checked on-chain against the profile: a will cannot be opened remotely", async function () {
    await registerWill();
    const testatorOnly = [{ wallet: alice.address, role: TESTATOR }];
    await expect(openWill(DOC, 2, testatorOnly)).to.be.revertedWithCustomError(workflow, "ChannelNotAllowed");
    await expect(openWill(DOC, 3, testatorOnly)).to.be.revertedWithCustomError(workflow, "ChannelNotAllowed");
    await openWill(DOC, 0, testatorOnly);
    const id = await workflow.activeRequestOf(DOC);
    expect((await workflow.caseInfo(id)).channel).to.equal(0);
    // direct electronic is allowed too
    await openWill(DOC2, 1, testatorOnly);
    // a profile cannot be registered with no channel, or an unknown one
    for (const bad of [0, 8]) {
      await expect(workflow.registerProfile(ethers.id("X@1"), "X", PROFILE_HASH, [{ role: TESTATOR, min: 1, max: 1 }], false, false, 0, bad, false, 0))
        .to.be.revertedWithCustomError(workflow, "BadChannels");
    }
  });

  it("a role with min 0 is optional (witnesses): the case opens with or without them, within the maximum", async function () {
    await registerWill();
    const witnesses = (n: number) => [alice, bob, carol].slice(1, 1 + n).map((w) => ({ wallet: w.address, role: WITNESS }));
    const t = { wallet: alice.address, role: TESTATOR };
    await openWill(DOC, 1, [t]);
    await openWill(DOC2, 1, [t, ...witnesses(2)]);
    await expect(openWill(ethers.id("doc3"), 1, [t, ...witnesses(2), { wallet: stranger.address, role: WITNESS }]))
      .to.be.revertedWithCustomError(workflow, "WrongNumberOfPartiesForARole");
  });

  it("a sealed profile puts neither the type nor the DID on the token", async function () {
    await registerWill();
    await openWill(DOC, 1, [{ wallet: alice.address, role: TESTATOR }]);
    const id = await workflow.activeRequestOf(DOC);
    await toVideo(id);
    await workflow.submitPartySignature(id, 0, await partySig(id, 0, alice));
    await workflow.connect(notary).submitCASignature(id, "0x11", "did:n");
    await workflow.connect(notary).mintNotarization(id, "cid");
    const rec = await sbt.getRecord((await workflow.getRequest(id)).sbtTokenId);
    expect(rec.documentType).to.equal("SEALED");
    expect(rec.citizenDid).to.equal("");
    expect(rec.docHash).to.equal(DOC);
  });

  it("a notice period: the notary cannot seal before it is over, and the contract fixes its length from the profile", async function () {
    const DAY = 86400;
    await registerPoa({ minNotice: 15 * DAY, sequential: false });
    const id = await openCase();
    const info = await workflow.caseInfo(id);
    const req = await workflow.getRequest(id);
    expect(info.noticeEnd).to.equal(req.createdAt + BigInt(15 * DAY));
    await join(id, bob, "bob");
    await toVideo(id);
    await signedByAll(id);
    await expect(workflow.connect(notary).submitCASignature(id, "0x11", "did:n")).to.be.revertedWithCustomError(workflow, "NoticeNotOver");
    await time.increase(15 * DAY - 100);
    await expect(workflow.connect(notary).submitCASignature(id, "0x11", "did:n")).to.be.revertedWithCustomError(workflow, "NoticeNotOver");
    await time.increase(200);
    await workflow.connect(notary).submitCASignature(id, "0x11", "did:n");
  });

  // ---- expiry --------------------------------------------------------------------------------

  it("an expiry is bounded by the profile and in the future", async function () {
    await registerPoa({ maxValidity: 30n * DAY });
    const now = BigInt(await time.latest());
    const proof = await proofFor(alice, "alice");
    const open = (e: bigint) => workflow.connect(relayer).initiateCase(POA, DOC, ethers.ZeroHash, 1, e, poaParties(), "did:alice", proof);
    await expect(open(now - 10n)).to.be.revertedWithCustomError(workflow, "ExpiryInThePast");
    await expect(open(now + 31n * DAY)).to.be.revertedWithCustomError(workflow, "ValidityTooLong");
    await open(now + 20n * DAY);
    expect((await workflow.caseInfo(1)).expiresAt).to.equal(now + 20n * DAY);
  });

  it("a certificate stops being valid at its expiry, and an expired case cannot be completed", async function () {
    await registerPoa();
    const now = BigInt(await time.latest());
    const expiresAt = now + 3n * DAY;
    const done = await openCase(DOC, expiresAt);
    await join(done, bob, "bob");
    await toVideo(done);
    await signedByAll(done);
    await workflow.connect(notary).submitCASignature(done, "0x11", "did:n");
    await workflow.connect(notary).mintNotarization(done, "cid");
    expect(await workflow.isValid(done)).to.equal(true);
    await time.increaseTo(expiresAt + 1n);
    expect(await workflow.isValid(done)).to.equal(false);

    // a case that sits unfinished past its expiry cannot be completed
    const late = await openCase(DOC2, BigInt(await time.latest()) + 3n * DAY);
    await join(late, bob, "bob");
    await toVideo(late);
    await signedByAll(late);
    await workflow.connect(notary).submitCASignature(late, "0x11", "did:n");
    await time.increase(4n * DAY);
    await expect(workflow.connect(notary).mintNotarization(late, "cid")).to.be.revertedWithCustomError(workflow, "RequestExpired");
  });

  it("a revoked certificate is not valid", async function () {
    const id = await readyToSign();
    await signedByAll(id);
    await workflow.connect(notary).submitCASignature(id, "0x11", "did:n");
    await workflow.connect(notary).mintNotarization(id, "cid");
    await workflow.revokeNotarization(id, "court order");
    expect(await workflow.isValid(id)).to.equal(false);
  });

  // ---- the legacy flow is unchanged -----------------------------------------------------------

  it("the original single-citizen flow still works and reports the built-in LEGACY_SINGLE profile", async function () {
    const proof = await proofFor(alice, "alice");
    await workflow.connect(relayer).initiateRequest(alice.address, people.alice.did, DOC, "WILL", proof.pA, proof.pB, proof.pC, proof.pubSignals);
    const info = await workflow.caseInfo(1);
    expect(info.profileId).to.equal(await workflow.LEGACY_PROFILE());
    expect(info.partyCount).to.equal(1n);
    expect(info.partySignaturesRequired).to.equal(false);
    await toVideo(1n);
    await workflow.connect(notary).submitCASignature(1, "0x11", "did:n");
    await workflow.connect(notary).mintNotarization(1, "cid");
    expect(await workflow.isValid(1)).to.equal(true);
  });

  // ---- gas, for the thesis ---------------------------------------------------------------------

  it("reports the gas of a two-party case", async function () {
    await registerPoa();
    const proofA = await proofFor(alice, "alice");
    const g = async (tx: any) => (await (await tx).wait()).gasUsed as bigint;
    const gOpen = await g(workflow.connect(relayer).initiateCase(POA, DOC, ethers.ZeroHash, 1, 0, poaParties(), "did:alice", proofA));
    const gJoin = await g(workflow.connect(relayer).joinCase(1, bob.address, people.bob.did, await proofFor(bob, "bob")));
    const req = await workflow.getRequest(1);
    const gVid = await g(workflow.connect(notary).recordVideoSession(1, VID, req.createdAt + 1n, req.createdAt + 20n));
    const gS0 = await g(workflow.submitPartySignature(1, 0, await partySig(1n, 0, alice)));
    const gS1 = await g(workflow.submitPartySignature(1, 1, await partySig(1n, 1, bob)));
    const gCA = await g(workflow.connect(notary).submitCASignature(1, "0x" + "11".repeat(64), "did:notary"));
    const gMint = await g(workflow.connect(notary).mintNotarization(1, "ipfs://cid"));
    console.log(`      gas  open=${gOpen} join=${gJoin} video=${gVid} sign0=${gS0} sign1=${gS1} ca=${gCA} mint=${gMint} total=${gOpen + gJoin + gVid + gS0 + gS1 + gCA + gMint}`);
  });
});
