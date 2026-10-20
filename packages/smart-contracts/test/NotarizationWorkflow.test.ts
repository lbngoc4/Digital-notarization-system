import { expect } from "chai";
import { ethers } from "hardhat";

describe("NotarizationWorkflow", function () {
  let workflow: any;
  let sbt: any;
  let verifier: any;
  let owner: any;
  let notary: any;
  let citizen: any;
  const NOTARY_ROLE = ethers.keccak256(ethers.toUtf8Bytes("NOTARY_ROLE"));

  beforeEach(async function () {
    [owner, notary, citizen] = await ethers.getSigners();

    const Verifier = await ethers.getContractFactory("Groth16Verifier");
    verifier = await Verifier.deploy();

    const SBT = await ethers.getContractFactory("NotarizationSBT");
    sbt = await SBT.deploy(owner.address, owner.address);

    const Workflow = await ethers.getContractFactory("NotarizationWorkflow");
    workflow = await Workflow.deploy(await sbt.getAddress(), await verifier.getAddress(), owner.address);

    await sbt.setWorkflowContract(await workflow.getAddress());
    await workflow.addNotary(notary.address);
  });

  it("should complete full workflow", async function () {
    // 1. INITIATED
    await workflow.connect(citizen).initiateRequest(
      "did:citizen",
      "doc_hash",
      "DOC_TYPE",
      [0, 0], [[0, 0], [0, 0]], [0, 0], [1, 0, 2024]
    );

    let req = await workflow.getRequest(1);
    expect(req.state).to.equal(0n); // INITIATED

    // 2. VIDEO_VERIFIED
    await workflow.connect(notary).recordVideoSession(1, "vid_hash", 1000, 2000);
    req = await workflow.getRequest(1);
    expect(req.state).to.equal(1n);

    // 3. SIGNED_CA
    await workflow.connect(notary).submitCASignature(1, "0x1234", "did:notary");
    req = await workflow.getRequest(1);
    expect(req.state).to.equal(2n);

    // 4. NOTARIZED_MINTED
    await workflow.connect(notary).mintNotarization(1, "ipfs://cid", "did:citizen");
    req = await workflow.getRequest(1);
    expect(req.state).to.equal(3n);
    expect(req.sbtTokenId).to.equal(1n);
    
    expect(await sbt.ownerOf(1)).to.equal(citizen.address);
  });
  
  it("should restrict notary actions to notaries", async function () {
    await workflow.connect(citizen).initiateRequest(
      "did:citizen",
      "doc_hash",
      "DOC_TYPE",
      [0, 0], [[0, 0], [0, 0]], [0, 0], [1, 0, 2024]
    );

    await expect(
        workflow.connect(citizen).recordVideoSession(1, "vid_hash", 1000, 2000)
    ).to.be.revertedWithCustomError(workflow, "AccessControlUnauthorizedAccount");
  });
  
  it("should revoke notarization", async function() {
    await workflow.connect(citizen).initiateRequest(
      "did:citizen",
      "doc_hash",
      "DOC_TYPE",
      [0, 0], [[0, 0], [0, 0]], [0, 0], [1, 0, 2024]
    );
    
    await workflow.revokeNotarization(1, "reason");
    let req = await workflow.getRequest(1);
    expect(req.state).to.equal(4n); // REVOKED
  });
});
