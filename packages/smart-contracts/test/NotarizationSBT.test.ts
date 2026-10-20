import { expect } from "chai";
import { ethers } from "hardhat";

describe("NotarizationSBT", function () {
  let sbt: any;
  let owner: any;
  let workflowMock: any;
  let user: any;

  beforeEach(async function () {
    [owner, workflowMock, user] = await ethers.getSigners();
    const SBT = await ethers.getContractFactory("NotarizationSBT");
    sbt = await SBT.deploy(owner.address, workflowMock.address);
  });

  it("should deploy correctly", async function () {
    expect(await sbt.workflowContract()).to.equal(workflowMock.address);
    expect(await sbt.name()).to.equal("DigitalNotarization");
    expect(await sbt.symbol()).to.equal("DNOT");
  });

  it("should mint from workflow and be locked", async function () {
    const record = {
      docHash: "hash123",
      videoSessionHash: "vid123",
      ipfsCid: "ipfs123",
      notaryDid: "did:notary:1",
      notarySignature: "0x1234",
      digitalTimestamp: Math.floor(Date.now() / 1000),
      blockNumber: 1,
      status: 0,
      citizenDid: "did:citizen:1",
      documentType: "TEST_DOC",
      legalReference: "Law"
    };

    const tx = await sbt.connect(workflowMock).mint(user.address, record);
    await tx.wait();

    expect(await sbt.ownerOf(1)).to.equal(user.address);
    expect(await sbt.locked(1)).to.equal(true);
    
    const retrieved = await sbt.getRecord(1);
    expect(retrieved.docHash).to.equal("hash123");
  });

  it("should revert if transferred", async function () {
    const record = {
      docHash: "hash123",
      videoSessionHash: "vid123",
      ipfsCid: "ipfs123",
      notaryDid: "did:notary:1",
      notarySignature: "0x1234",
      digitalTimestamp: Math.floor(Date.now() / 1000),
      blockNumber: 1,
      status: 0,
      citizenDid: "did:citizen:1",
      documentType: "TEST_DOC",
      legalReference: "Law"
    };

    await sbt.connect(workflowMock).mint(user.address, record);

    await expect(
      sbt.connect(user).transferFrom(user.address, owner.address, 1)
    ).to.be.revertedWith("SBT: non-transferable");
  });

  it("should allow revocation by owner or workflow", async function () {
    const record = {
      docHash: "hash123",
      videoSessionHash: "vid123",
      ipfsCid: "ipfs123",
      notaryDid: "did:notary:1",
      notarySignature: "0x1234",
      digitalTimestamp: Math.floor(Date.now() / 1000),
      blockNumber: 1,
      status: 0, // ACTIVE
      citizenDid: "did:citizen:1",
      documentType: "TEST_DOC",
      legalReference: "Law"
    };

    await sbt.connect(workflowMock).mint(user.address, record);
    await sbt.connect(workflowMock).revoke(1, "Fraud");
    
    const retrieved = await sbt.getRecord(1);
    expect(retrieved.status).to.equal(1n); // REVOKED
  });
});
