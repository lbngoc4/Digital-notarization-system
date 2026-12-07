import { ethers } from 'hardhat';
import * as fs from 'fs';
import * as path from 'path';

async function main() {
  const [deployer, notary1, notary2] = await ethers.getSigners();
  
  console.log('Deploying contracts...');
  console.log('Deployer:', deployer.address);
  
  // 1. Deploy ZKPVerifier
  const Verifier = await ethers.getContractFactory('Groth16Verifier');
  const verifier = await Verifier.deploy();
  await verifier.waitForDeployment();
  console.log('ZKPVerifier:', await verifier.getAddress());
  
  // 2. Deploy NotarizationSBT (initially with placeholder workflow address)
  const SBT = await ethers.getContractFactory('NotarizationSBT');
  const sbt = await SBT.deploy(deployer.address, deployer.address); // temp workflow = deployer
  await sbt.waitForDeployment();
  console.log('NotarizationSBT:', await sbt.getAddress());
  
  // 3. Deploy NotarizationWorkflow
  const Workflow = await ethers.getContractFactory('NotarizationWorkflow');
  const workflow = await Workflow.deploy(
    await sbt.getAddress(),
    await verifier.getAddress(),
    deployer.address,
    // A change of default admin must wait this long (seconds) before it can be accepted
    Number(process.env.ADMIN_TRANSFER_DELAY ?? 86400)
  );
  await workflow.waitForDeployment();
  console.log('NotarizationWorkflow:', await workflow.getAddress());
  
  // 4. Update SBT's workflow address
  await (await sbt.setWorkflowContract(await workflow.getAddress())).wait();
  // From now on not even the owner can re-point the only minting authority
  await (await sbt.lockWorkflow()).wait();
  
  // 5. Grant notary roles
  const NOTARY_ROLE = ethers.keccak256(ethers.toUtf8Bytes('NOTARY_ROLE'));
  await workflow.grantRole(NOTARY_ROLE, notary1.address);
  await workflow.grantRole(NOTARY_ROLE, notary2.address);
  // The backend relays notary actions on-chain using the deployer key, so it needs NOTARY_ROLE too.
  await workflow.grantRole(NOTARY_ROLE, deployer.address);
  console.log('Backend relayer (deployer) granted NOTARY_ROLE:', deployer.address);
  console.log('Notary1:', notary1.address);
  console.log('Notary2:', notary2.address);
  
  // 6. Trust the BNeID issuer's BabyJubJub key: age proofs are only accepted if the issuer signed the attestation.
  //    Take it from the running issuer service, or from ISSUER_ZK_PUBKEY_X / ISSUER_ZK_PUBKEY_Y.
  let issuerKey: { x: string; y: string } | undefined;
  if (process.env.ISSUER_ZK_PUBKEY_X && process.env.ISSUER_ZK_PUBKEY_Y) {
    issuerKey = { x: process.env.ISSUER_ZK_PUBKEY_X, y: process.env.ISSUER_ZK_PUBKEY_Y };
  } else {
    const issuerUrl = process.env.MOCK_BNEID_URL || 'http://localhost:3001';
    try {
      const res = await fetch(`${issuerUrl}/api/bneid/credentials/issuer-info`);
      issuerKey = (await res.json()).zkPublicKey;
    } catch {
      /* handled below */
    }
  }
  if (!issuerKey?.x || !issuerKey?.y) {
    throw new Error(
      'Cannot determine the issuer ZK public key. Start the mock BNeID issuer (npm run dev:issuer) ' +
        'or set ISSUER_ZK_PUBKEY_X and ISSUER_ZK_PUBKEY_Y.',
    );
  }
  await (await workflow.setTrustedIssuerKey(issuerKey.x, issuerKey.y)).wait();
  console.log('Trusted issuer ZK key set:', issuerKey.x.slice(0, 12) + '…');

  // 6b. Batch anchoring of light certifications (the deployer is the backend relayer and may anchor)
  const Anchor = await ethers.getContractFactory('CertificationAnchor');
  const anchor = await Anchor.deploy(deployer.address);
  await anchor.waitForDeployment();
  console.log('CertificationAnchor:', await anchor.getAddress());

  // 7. Save deployment addresses
  const deployment = {
    network: 'localhost',
    chainId: 31337,
    deployedAt: new Date().toISOString(),
    contracts: {
      ZKPVerifier: await verifier.getAddress(),
      NotarizationSBT: await sbt.getAddress(),
      NotarizationWorkflow: await workflow.getAddress(),
      CertificationAnchor: await anchor.getAddress(),
    },
    accounts: {
      deployer: deployer.address,
      notary1: notary1.address,
      notary2: notary2.address,
    },
  };
  
  const deploymentPath = process.env.DEPLOYMENT_FILE || path.join(__dirname, '../deployments/localhost.json');
  fs.mkdirSync(path.dirname(deploymentPath), { recursive: true });
  fs.writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2));
  console.log('\n✓ Deployment saved to:', deploymentPath);
  console.log('\n=== CONTRACT ADDRESSES ===' );
  console.log(JSON.stringify(deployment.contracts, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
