import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const deploymentPath = path.join(__dirname, "../deployments/localhost.json");
  if (!fs.existsSync(deploymentPath)) {
    console.error("Please run deployment first");
    return;
  }

  const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf-8"));
  const workflowAddress = deployment.contracts.NotarizationWorkflow;

  const [deployer] = await ethers.getSigners();
  const workflow = await ethers.getContractAt("NotarizationWorkflow", workflowAddress, deployer);

  console.log("Seeding mock notarization requests...");

  for (let i = 1; i <= 2; i++) {
    const tx = await workflow.initiateRequest(
      `did:bneid:citizen${i}`,
      `hash_doc_${i}`,
      "POWER_OF_ATTORNEY",
      [0, 0],
      [[0, 0], [0, 0]],
      [0, 0],
      [1, 123456789, 2024]
    );

    await tx.wait();
    console.log(`Created Request ID: ${i}`);
  }
}

main().catch(console.error);
