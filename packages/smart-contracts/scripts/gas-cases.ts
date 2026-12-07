/*
 * Gas per step for each case type and for a growing number of parties, with real Groth16 proofs.
 *   npm run gas:cases --workspace=packages/smart-contracts      (needs `npm run zkp:compile` first)
 * Prints markdown tables (copied into docs/EVALUATION.md).
 */
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";

const VID = "0x" + "ef".repeat(32);
const DAY = 86400;

async function main() {
  const { ZKProver } = await import("../../zkp-circuits/src/prover");
  const { IssuerSim, randomSecret } = await import("../../zkp-circuits/test/helpers");
  const signers = await ethers.getSigners();
  const [owner, notary, relayer] = signers;
  const people = signers.slice(3, 11); // up to 8 parties
  const issuer = await IssuerSim.create();
  const prover = new ZKProver();
  await prover.init();

  const proofs = new Map<number, any>();
  let year = 0;
  const proofOf = async (i: number) => {
    if (!proofs.has(i)) {
      const pkg = await prover.generateProof({
        attestation: issuer.attest(1985, `00108500${String(1000 + i)}`, `did:p${i}`),
        secret: randomSecret(), currentYear: year, holderAddress: people[i].address,
      });
      const c = pkg.solidityCalldata;
      proofs.set(i, { pA: c.pA, pB: c.pB, pC: c.pC, pubSignals: c.pubSignals });
    }
    return proofs.get(i);
  };

  type Scenario = {
    name: string;
    roles: { role: string; min: number; max: number }[];
    partyRoles: string[]; // role of each party, in order
    sequential: boolean;
    sealed?: boolean;
    asset?: boolean;
    notice?: number; // days
  };

  async function run(s: Scenario) {
    const verifier = await (await ethers.getContractFactory("Groth16Verifier")).deploy();
    const sbt = await (await ethers.getContractFactory("NotarizationSBT")).deploy(owner.address, owner.address);
    const wf = await (await ethers.getContractFactory("NotarizationWorkflow")).deploy(
      await sbt.getAddress(), await verifier.getAddress(), owner.address, 3600,
    );
    await sbt.setWorkflowContract(await wf.getAddress());
    await wf.addNotary(notary.address);
    await wf.setTrustedIssuerKey(issuer.publicKey.x, issuer.publicKey.y);
    year = Number(await wf.currentYear());

    const pid = ethers.id(s.name);
    await wf.registerProfile(
      pid, s.name, ethers.id(`${s.name}-rules`),
      s.roles.map((r) => ({ role: ethers.id(r.role), min: r.min, max: r.max })),
      s.sequential, true, 0, 7, !!s.sealed, s.notice ?? 0,
    );

    const g = async (tx: Promise<any>) => Number((await (await tx).wait()).gasUsed);
    const parties = s.partyRoles.map((r, i) => ({ wallet: people[i].address, role: ethers.id(r) }));
    const doc = ethers.hexlify(ethers.randomBytes(32));
    const asset = s.asset ? ethers.id("asset-1") : ethers.ZeroHash;

    const gas: Record<string, number> = {};
    gas.open = await g(wf.connect(relayer).initiateCase(pid, doc, asset, 1, 0, parties, "did:p0", await proofOf(0)));
    const id = await wf.activeRequestOf(doc);
    let joins = 0;
    for (let i = 1; i < parties.length; i++) joins += await g(wf.connect(relayer).joinCase(id, people[i].address, `did:p${i}`, await proofOf(i)));
    gas.join = joins;
    const req = await wf.getRequest(id);
    gas.video = await g(wf.connect(notary).recordVideoSession(id, VID, req.createdAt + 1n, req.createdAt + 20n));

    const info = await wf.caseInfo(id);
    const dom = await wf.eip712Domain();
    let signs = 0;
    for (let i = 0; i < parties.length; i++) {
      const sig = await people[i].signTypedData(
        { name: dom.name, version: dom.version, chainId: dom.chainId, verifyingContract: dom.verifyingContract },
        { PartySign: [
          { name: "requestId", type: "uint256" }, { name: "partyIndex", type: "uint256" },
          { name: "docHash", type: "bytes32" }, { name: "profileHash", type: "bytes32" },
        ] },
        { requestId: id, partyIndex: i, docHash: req.docHash, profileHash: info.profileHash },
      );
      signs += await g(wf.submitPartySignature(id, i, sig));
    }
    gas.sign = signs;
    if (s.notice) await time.increase(s.notice * DAY + 60);
    gas.seal = await g(wf.connect(notary).submitCASignature(id, "0x" + "11".repeat(64), "did:notary"));
    gas.mint = await g(wf.connect(notary).mintNotarization(id, "ipfs://cid"));
    gas.total = Object.values(gas).reduce((a, b) => a + b, 0);
    gas.revoke = await g(wf.revokeNotarization(id, "example"));
    return gas;
  }

  const fmt = (n: number) => n.toLocaleString("en-US").replace(/,/g, ".");
  const row = (label: string, v: Record<string, number>) =>
    `| ${label} | ${[v.open, v.join, v.video, v.sign, v.seal, v.mint, v.total, v.revoke].map(fmt).join(" | ")} |`;
  const head = "| | open | joins | video | signatures | seal | mint | **total** | revoke |\n|---|---|---|---|---|---|---|---|---|";

  // ---- by case type ----
  const types: Scenario[] = [
    { name: "SINGLE_PARTY", roles: [{ role: "CITIZEN", min: 1, max: 1 }], partyRoles: ["CITIZEN"], sequential: false },
    { name: "POA", roles: [{ role: "PRINCIPAL", min: 1, max: 1 }, { role: "AGENT", min: 1, max: 1 }], partyRoles: ["PRINCIPAL", "AGENT"], sequential: true },
    { name: "REAL_ESTATE_SALE", roles: [{ role: "SELLER", min: 1, max: 4 }, { role: "BUYER", min: 1, max: 4 }], partyRoles: ["SELLER", "BUYER"], sequential: false, asset: true },
    { name: "WILL", roles: [{ role: "TESTATOR", min: 1, max: 1 }, { role: "WITNESS", min: 0, max: 2 }], partyRoles: ["TESTATOR"], sequential: true, sealed: true },
    { name: "WILL (+2 witnesses)", roles: [{ role: "TESTATOR", min: 1, max: 1 }, { role: "WITNESS", min: 0, max: 2 }], partyRoles: ["TESTATOR", "WITNESS", "WITNESS"], sequential: true, sealed: true },
    { name: "INHERITANCE_DIVISION (3 heirs, 15-day notice)", roles: [{ role: "HEIR", min: 2, max: 8 }], partyRoles: ["HEIR", "HEIR", "HEIR"], sequential: false, notice: 15 },
  ];
  console.log("\n### Gas by case type (units of gas; one Groth16 proof per party)\n");
  console.log(head);
  for (const t of types) {
    // fresh names: the profile id is derived from the name, so the second WILL needs its own id
    console.log(row(t.name, await run(t)));
  }

  // ---- by number of parties ----
  console.log("\n### Gas by number of parties (parallel signing, no notice)\n");
  console.log(head);
  const byN: Record<number, Record<string, number>> = {};
  for (const n of [1, 2, 3, 4, 6, 8]) {
    byN[n] = await run({ name: `N${n}`, roles: [{ role: "P", min: 1, max: 8 }], partyRoles: Array(n).fill("P"), sequential: false });
    console.log(row(`${n} part${n === 1 ? "y" : "ies"}`, byN[n]));
  }
  const slope = (byN[8].total - byN[1].total) / 7;
  console.log(`\nMarginal cost of one more party: about ${fmt(Math.round(slope))} gas (join with proof + one signature).`);

  // ---- certification anchor ----
  console.log("\n### Anchoring a batch of light certifications\n");
  const anchor = await (await ethers.getContractFactory("CertificationAnchor")).deploy(owner.address);
  await anchor.grantRole(await anchor.ANCHOR_ROLE(), owner.address);
  console.log("| batch size | gas for the anchor transaction | gas per certification |\n|---|---|---|");
  for (const n of [1, 10, 100, 1000]) {
    const gasUsed = Number((await (await anchor.anchorBatch(ethers.hexlify(ethers.randomBytes(32)), n)).wait()).gasUsed);
    console.log(`| ${n} | ${fmt(gasUsed)} | ${fmt(Math.round(gasUsed / n))} |`);
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
