// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface INotarizationWorkflow {
    enum WorkflowState { INITIATED, VIDEO_VERIFIED, SIGNED_CA, NOTARIZED_MINTED, REVOKED }

    struct NotarizationRequest {
        uint256 id;
        address citizenAddress;
        string citizenDid;
        string docHash;
        string documentType;
        bytes32 citizenIdCommitmentHash;
        WorkflowState state;
        uint256 createdAt;
        uint256 updatedAt;
        uint[2] zkpProofA;
        uint[2][2] zkpProofB;
        uint[2] zkpProofC;
        uint[3] zkpPublicSignals;
        string videoSessionHash;
        uint256 videoSessionStart;
        uint256 videoSessionEnd;
        bytes caSignature;
        address notaryAddress;
        string notaryDid;
        uint256 sbtTokenId;
        string ipfsCid;
    }

    function initiateRequest(
        string memory citizenDid,
        string memory docHash,
        string memory documentType,
        uint[2] calldata pA,
        uint[2][2] calldata pB,
        uint[2] calldata pC,
        uint[3] calldata pubSignals
    ) external returns (uint256);

    function recordVideoSession(
        uint256 requestId,
        string memory videoSessionHash,
        uint256 sessionStart,
        uint256 sessionEnd
    ) external;

    function submitCASignature(
        uint256 requestId,
        bytes memory caSignature,
        string memory notaryDid
    ) external;

    function mintNotarization(
        uint256 requestId,
        string memory ipfsCid,
        string memory citizenDid
    ) external returns (uint256);

    function revokeNotarization(uint256 requestId, string memory reason) external;
    
    function getRequest(uint256 requestId) external view returns (NotarizationRequest memory);
}
