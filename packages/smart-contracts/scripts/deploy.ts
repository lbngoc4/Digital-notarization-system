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
    deployer.address
  );
  await workflow.waitForDeployment();
  console.log('NotarizationWorkflow:', await workflow.getAddress());
  
  // 4. Update SBT's workflow address
  await sbt.setWorkflowContract(await workflow.getAddress());
  
  // 5. Grant notary roles
  const NOTARY_ROLE = ethers.keccak256(ethers.toUtf8Bytes('NOTARY_ROLE'));
  await workflow.grantRole(NOTARY_ROLE, notary1.address);
  await workflow.grantRole(NOTARY_ROLE, notary2.address);
  console.log('Notary1:', notary1.address);
  console.log('Notary2:', notary2.address);
  
  // 6. Enable mock ZKP mode for development
  await workflow.setMockZKPMode(true);
  console.log('Mock ZKP mode: ENABLED for development');
  
  // 7. Save deployment addresses
  const deployment = {
    network: 'localhost',
    chainId: 31337,
    deployedAt: new Date().toISOString(),
    contracts: {
      ZKPVerifier: await verifier.getAddress(),
      NotarizationSBT: await sbt.getAddress(),
      NotarizationWorkflow: await workflow.getAddress(),
    },
    accounts: {
      deployer: deployer.address,
      notary1: notary1.address,
      notary2: notary2.address,
    },
  };
  
  const deploymentPath = path.join(__dirname, '../deployments/localhost.json');
  fs.mkdirSync(path.dirname(deploymentPath), { recursive: true });
  fs.writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2));
  console.log('\n✓ Deployment saved to:', deploymentPath);
  console.log('\n=== CONTRACT ADDRESSES ===' );
  console.log(JSON.stringify(deployment.contracts, null, 2));
}

main().catch(console.error);
