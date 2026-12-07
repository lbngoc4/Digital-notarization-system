import { expect } from "chai";
import { ethers } from "hardhat";

describe("CertificationAnchor", function () {
  let anchor: any, admin: any, other: any;
  beforeEach(async function () {
    [admin, other] = await ethers.getSigners();
    anchor = await (await ethers.getContractFactory("CertificationAnchor")).deploy(admin.address);
  });

  it("anchors a batch root with its count and time, and reads it back", async function () {
    const root = ethers.id("root-1");
    await expect(anchor.anchorBatch(root, 3)).to.emit(anchor, "BatchAnchored").withArgs(1, root, 3);
    const b = await anchor.getBatch(1);
    expect(b.root).to.equal(root);
    expect(b.count).to.equal(3);
    expect(b.anchoredAt).to.be.greaterThan(0);
    expect(await anchor.batchOfRoot(root)).to.equal(1);
    expect(await anchor.batchCount()).to.equal(1);
  });

  it("only an anchorer may anchor; empty and repeated roots are refused; unknown batches do not exist", async function () {
    await expect(anchor.connect(other).anchorBatch(ethers.id("x"), 1)).to.be.revertedWithCustomError(anchor, "AccessControlUnauthorizedAccount");
    await expect(anchor.anchorBatch(ethers.ZeroHash, 1)).to.be.revertedWithCustomError(anchor, "EmptyBatch");
    await expect(anchor.anchorBatch(ethers.id("x"), 0)).to.be.revertedWithCustomError(anchor, "EmptyBatch");
    await anchor.anchorBatch(ethers.id("x"), 1);
    await expect(anchor.anchorBatch(ethers.id("x"), 1)).to.be.revertedWithCustomError(anchor, "RootAlreadyAnchored");
    await expect(anchor.getBatch(0)).to.be.revertedWithCustomError(anchor, "NoSuchBatch");
    await expect(anchor.getBatch(2)).to.be.revertedWithCustomError(anchor, "NoSuchBatch");
    await anchor.grantRole(await anchor.ANCHOR_ROLE(), other.address);
    await anchor.connect(other).anchorBatch(ethers.id("y"), 2);
  });
});
