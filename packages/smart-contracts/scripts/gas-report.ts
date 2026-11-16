/*
 * Gas used by each step of one full notarization, with a real Groth16 proof.
 *   npm run gas --workspace=packages/smart-contracts      (needs `npm run zkp:compile` first)
 */
import { ethers } from "hardhat";

async function main() {
  const { ZKProver } = await import("../../zkp-circuits/src/prover");
  const { IssuerSim, randomSecret } = await import("../../zkp-circuits/test/helpers");

  const [owner, notary, citizen, relayer] = await ethers.getSigners();
  const issuer = await IssuerSim.create();
  const prover = new ZKProver();
  await prover.init();

  const verifier = await (await ethers.getContractFactory("Groth16Verifier")).deploy();
  const sbt = await (await ethers.getContractFactory("NotarizationSBT")).deploy(owner.address, owner.address);
  const workflow = await (await ethers.getContractFactory("NotarizationWorkflow")).deploy(
    await sbt.getAddress(), await verifier.getAddress(), owner.address, 86400,
  );
  await sbt.setWorkflowContract(await workflow.getAddress());
  await workflow.addNotary(notary.address);
  await workflow.setTrustedIssuerKey(issuer.publicKey.x, issuer.publicKey.y);

  const year = Number(await workflow.currentYear());
  const did = "did:key:z6MkExampleCitizenDid";
  const pkg = await prover.generateProof({
    attestation: issuer.attest(1985, "001085012345", did),
    secret: randomSecret(), currentYear: year, holderAddress: citizen.address,
  });
  const c = pkg.solidityCalldata;
  const doc = ethers.hexlify(ethers.randomBytes(32));

  const rows: [string, bigint][] = [];
  const gas = async (name: string, tx: Promise<any>) => rows.push([name, (await (await tx).wait()).gasUsed]);

  await gas("initiateRequest (Groth16 verify + state)", workflow.connect(relayer).initiateRequest(citizen.address, did, doc, "POWER_OF_ATTORNEY", c.pA, c.pB, c.pC, c.pubSignals));
  const req = await workflow.getRequest(1);
  await gas("recordVideoSession", workflow.connect(notary).recordVideoSession(1, ethers.hexlify(ethers.randomBytes(32)), req.createdAt + 1n, req.createdAt + 40n));
  await gas("submitCASignature (64-byte ECDSA)", workflow.connect(notary).submitCASignature(1, "0x" + "11".repeat(64), "did:notary:vnpt_ca_01"));
  await gas("mintNotarization (SBT)", workflow.connect(notary).mintNotarization(1, "QmExampleCidExampleCidExampleCidExampleCid12"));
  await gas("revokeNotarization", workflow.revokeNotarization(1, "example"));

  const total = rows.slice(0, 4).reduce((a, [, g]) => a + g, 0n);
  console.log("\nGas per step (one complete notarization)\n");
  const w = Math.max(...rows.map(([n]) => n.length));
  for (const [n, g] of rows) console.log(`  ${n.padEnd(w)}  ${g.toString().padStart(9)}`);
  console.log(`  ${"-".repeat(w)}  ${"-".repeat(9)}`);
  console.log(`  ${"Full flow (first four steps)".padEnd(w)}  ${total.toString().padStart(9)}`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); }); // snarkjs workers keep the process alive
