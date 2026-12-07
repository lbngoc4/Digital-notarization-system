// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";

/// @title CertificationAnchor - batch anchoring for light certifications (certified copies, signature certification)
/// @notice A light certification is not worth a token: the backend collects them, builds a Merkle tree of their
///         hashes and anchors only the root here. Anyone holding a certification and its Merkle proof can check
///         it against the root, so each one is tied to a time and to the others in its batch.
contract CertificationAnchor is AccessControl {
    bytes32 public constant ANCHOR_ROLE = keccak256("ANCHOR_ROLE");

    struct Batch {
        bytes32 root;
        uint32 count;
        uint64 anchoredAt;
    }

    Batch[] private _batches; // batch id = index + 1
    mapping(bytes32 => uint256) public batchOfRoot;

    event BatchAnchored(uint256 indexed batchId, bytes32 root, uint32 count);

    error EmptyBatch();
    error RootAlreadyAnchored();
    error NoSuchBatch();

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ANCHOR_ROLE, admin);
    }

    function anchorBatch(bytes32 root, uint32 count) external onlyRole(ANCHOR_ROLE) returns (uint256 batchId) {
        if (!(root != bytes32(0) && count > 0)) revert EmptyBatch();
        if (!(batchOfRoot[root] == 0)) revert RootAlreadyAnchored();
        _batches.push(Batch(root, count, uint64(block.timestamp)));
        batchId = _batches.length;
        batchOfRoot[root] = batchId;
        emit BatchAnchored(batchId, root, count);
    }

    function getBatch(uint256 batchId) external view returns (Batch memory) {
        if (!(batchId >= 1 && batchId <= _batches.length)) revert NoSuchBatch();
        return _batches[batchId - 1];
    }

    function batchCount() external view returns (uint256) {
        return _batches.length;
    }
}
