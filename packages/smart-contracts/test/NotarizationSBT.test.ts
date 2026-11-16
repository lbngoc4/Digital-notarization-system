import "@nomicfoundation/hardhat-chai-matchers";
import { expect } from "chai";
import { ethers } from "hardhat";

const DOC = "0x" + "ab".repeat(32);
const VID = "0x" + "cd".repeat(32);

const record = (over: any = {}) => ({
  docHash: DOC,
  videoSessionHash: VID,
  ipfsCid: "ipfs123",
  notaryDid: "did:notary:1",
  notarySignature: "0x1234",
  digitalTimestamp: 0,
  blockNumber: 0,
  status: 0,
  citizenDid: "did:citizen:1",
  documentType: "TEST_DOC",
  ...over,
});

describe("NotarizationSBT", function () {
  let sbt: any;
  let owner: any;
  let workflowMock: any;
  let user: any;
  let other: any;

  beforeEach(async function () {
    [owner, workflowMock, user, other] = await ethers.getSigners();
    const SBT = await ethers.getContractFactory("NotarizationSBT");
    sbt = await SBT.deploy(owner.address, workflowMock.address);
  });

  it("should deploy correctly", async function () {
    expect(await sbt.workflowContract()).to.equal(workflowMock.address);
    expect(await sbt.name()).to.equal("DigitalNotarization");
    expect(await sbt.symbol()).to.equal("DNOT");
    expect(await sbt.LEGAL_REFERENCE()).to.equal("Law on Notarization 2024");
  });

  it("should mint from workflow and be locked", async function () {
    await sbt.connect(workflowMock).mint(user.address, record());

    expect(await sbt.ownerOf(1)).to.equal(user.address);
    expect(await sbt.locked(1)).to.equal(true);
    expect((await sbt.getRecord(1)).docHash).to.equal(DOC);
  });

  it("only the workflow can mint", async function () {
    await expect(sbt.connect(other).mint(user.address, record())).to.be.revertedWith("SBT: caller is not the workflow contract");
    await expect(sbt.connect(owner).mint(user.address, record())).to.be.revertedWith("SBT: caller is not the workflow contract");
  });

  it("sets status, time and block itself: a caller cannot back-date or pre-revoke a token", async function () {
    await sbt.connect(workflowMock).mint(user.address, record({ status: 1, digitalTimestamp: 5, blockNumber: 7 }));
    const r = await sbt.getRecord(1);
    expect(r.status).to.equal(0n); // ACTIVE, whatever the caller said
    expect(r.digitalTimestamp).to.be.gt(1_000_000_000n);
    expect(r.blockNumber).to.equal(BigInt(await ethers.provider.getBlockNumber()));
  });

  it("should return base64 tokenURI with valid, injection-safe JSON", async function () {
    await sbt.connect(workflowMock).mint(user.address, record({ documentType: 'EVIL","x":"y' }));

    const uri: string = await sbt.tokenURI(1);
    const prefix = "data:application/json;base64,";
    expect(uri.startsWith(prefix)).to.equal(true);
    const json = JSON.parse(Buffer.from(uri.slice(prefix.length), "base64").toString("utf8"));
    expect(json.name).to.equal("Digital Notarization #1");
    expect(json.description).to.contain(DOC);
    expect(json.attributes[0].value).to.equal('EVIL","x":"y');
  });

  it("is soulbound: no transfer, no approval", async function () {
    await sbt.connect(workflowMock).mint(user.address, record());

    await expect(sbt.connect(user).transferFrom(user.address, owner.address, 1)).to.be.revertedWith("SBT: non-transferable");
    await expect(sbt.connect(user)["safeTransferFrom(address,address,uint256)"](user.address, owner.address, 1)).to.be.reverted;
    await expect(sbt.connect(user).approve(other.address, 1)).to.be.revertedWith("SBT: non-transferable");
    await expect(sbt.connect(user).setApprovalForAll(other.address, true)).to.be.revertedWith("SBT: non-transferable");
  });

  it("should allow revocation by owner or workflow, once, and not by others", async function () {
    await sbt.connect(workflowMock).mint(user.address, record());
    await expect(sbt.connect(other).revoke(1, "x")).to.be.revertedWith("SBT: caller not authorized to revoke");
    await expect(sbt.connect(user).revoke(1, "x")).to.be.revertedWith("SBT: caller not authorized to revoke");

    await sbt.connect(workflowMock).revoke(1, "Fraud");
    expect((await sbt.getRecord(1)).status).to.equal(1n); // REVOKED

    await expect(sbt.connect(owner).revoke(1, "again")).to.be.revertedWith("SBT: not active");
    await expect(sbt.connect(owner).revoke(99, "x")).to.be.revertedWith("SBT: non-existent token");
  });

  it("the workflow contract can be fixed for good, so even the owner cannot re-point minting authority", async function () {
    await sbt.connect(owner).setWorkflowContract(other.address);
    expect(await sbt.workflowContract()).to.equal(other.address);
    await expect(sbt.connect(owner).setWorkflowContract(ethers.ZeroAddress)).to.be.revertedWith("SBT: zero workflow");

    await expect(sbt.connect(other).lockWorkflow()).to.be.revertedWithCustomError(sbt, "OwnableUnauthorizedAccount");
    await sbt.connect(owner).lockWorkflow();
    expect(await sbt.workflowLocked()).to.equal(true);
    await expect(sbt.connect(owner).setWorkflowContract(workflowMock.address)).to.be.revertedWith("SBT: workflow is locked");
    await expect(sbt.connect(owner).lockWorkflow()).to.be.revertedWith("SBT: workflow is locked");
  });

  it("ownership changes need the new owner to accept (no transfer to a wrong address)", async function () {
    await sbt.connect(owner).transferOwnership(other.address);
    expect(await sbt.owner()).to.equal(owner.address); // not yet
    await expect(sbt.connect(user).acceptOwnership()).to.be.revertedWithCustomError(sbt, "OwnableUnauthorizedAccount");
    await sbt.connect(other).acceptOwnership();
    expect(await sbt.owner()).to.equal(other.address);
  });
});
