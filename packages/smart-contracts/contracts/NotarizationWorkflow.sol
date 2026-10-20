// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "./NotarizationSBT.sol";
import "./ZKPVerifier.sol";

/// @title NotarizationWorkflow - State Machine for Notarization Process
/// @notice Implements the full lifecycle: INITIATED -> VIDEO_VERIFIED -> SIGNED_CA -> NOTARIZED_MINTED -> REVOKED
contract NotarizationWorkflow is AccessControl {
    bytes32 public constant NOTARY_ROLE = keccak256("NOTARY_ROLE");
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    enum WorkflowState { INITIATED, VIDEO_VERIFIED, SIGNED_CA, NOTARIZED_MINTED, REVOKED }

    struct NotarizationRequest {
        uint256 id;
        address citizenAddress;
        string citizenDid;
        string docHash;
        string documentType;
        bytes32 citizenIdCommitmentHash; // From ZKP
        WorkflowState state;
        uint256 createdAt;
        uint256 updatedAt;
        // ZKP proof data
        uint[2] zkpProofA;
        uint[2][2] zkpProofB;
        uint[2] zkpProofC;
        uint[3] zkpPublicSignals;
        // Video session data
        string videoSessionHash;
        uint256 videoSessionStart;
        uint256 videoSessionEnd;
        // CA signature
        bytes caSignature;
        address notaryAddress;
        string notaryDid;
        // SBT
        uint256 sbtTokenId;
        string ipfsCid;
    }

    NotarizationSBT public sbtContract;
    Groth16Verifier public zkpVerifier;
    bool public useMockZKP = true;
    uint256 private _requestCounter;

    mapping(uint256 => NotarizationRequest) public requests;

    event RequestInitiated(uint256 indexed requestId, string citizenDid, string docHash);
    event VideoSessionRecorded(uint256 indexed requestId, string videoSessionHash);
    event CASignatureSubmitted(uint256 indexed requestId, string notaryDid);
    event NotarizationCompleted(uint256 indexed requestId, uint256 indexed tokenId, string citizenDid);
    event NotarizationRevoked(uint256 indexed requestId, string reason);

    constructor(address _sbtContract, address _zkpVerifier, address admin) {
        sbtContract = NotarizationSBT(_sbtContract);
        zkpVerifier = Groth16Verifier(_zkpVerifier);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ADMIN_ROLE, admin);
    }

    function setMockZKPMode(bool _mode) external onlyRole(ADMIN_ROLE) {
        useMockZKP = _mode;
    }

    function addNotary(address notary) external onlyRole(ADMIN_ROLE) {
        grantRole(NOTARY_ROLE, notary);
    }

    function removeNotary(address notary) external onlyRole(ADMIN_ROLE) {
        revokeRole(NOTARY_ROLE, notary);
    }

    function initiateRequest(
        string memory citizenDid,
        string memory docHash,
        string memory documentType,
        uint[2] calldata pA,
        uint[2][2] calldata pB,
        uint[2] calldata pC,
        uint[3] calldata pubSignals
    ) external returns (uint256) {
        if (useMockZKP) {
            require(zkpVerifier.mockVerifyProof(pubSignals), "ZKP: Invalid mock proof");
        } else {
            require(zkpVerifier.verifyAgeAndIdentityProof(pA, pB, pC, pubSignals), "ZKP: Invalid proof");
        }

        _requestCounter += 1;
        uint256 requestId = _requestCounter;

        NotarizationRequest storage req = requests[requestId];
        req.id = requestId;
        req.citizenAddress = msg.sender;
        req.citizenDid = citizenDid;
        req.docHash = docHash;
        req.documentType = documentType;
        req.citizenIdCommitmentHash = bytes32(pubSignals[1]);
        req.state = WorkflowState.INITIATED;
        req.createdAt = block.timestamp;
        req.updatedAt = block.timestamp;
        req.zkpProofA = pA;
        req.zkpProofB = pB;
        req.zkpProofC = pC;
        req.zkpPublicSignals = pubSignals;

        emit RequestInitiated(requestId, citizenDid, docHash);

        return requestId;
    }

    function recordVideoSession(
        uint256 requestId,
        string memory videoSessionHash,
        uint256 sessionStart,
        uint256 sessionEnd
    ) external onlyRole(NOTARY_ROLE) {
        NotarizationRequest storage req = requests[requestId];
        require(req.state == WorkflowState.INITIATED, "Workflow: invalid state");

        req.videoSessionHash = videoSessionHash;
        req.videoSessionStart = sessionStart;
        req.videoSessionEnd = sessionEnd;
        req.state = WorkflowState.VIDEO_VERIFIED;
        req.updatedAt = block.timestamp;
        req.notaryAddress = msg.sender;

        emit VideoSessionRecorded(requestId, videoSessionHash);
    }

    function submitCASignature(
        uint256 requestId,
        bytes memory caSignature,
        string memory notaryDid
    ) external onlyRole(NOTARY_ROLE) {
        NotarizationRequest storage req = requests[requestId];
        require(req.state == WorkflowState.VIDEO_VERIFIED, "Workflow: invalid state");
        require(caSignature.length > 0, "Workflow: signature empty");

        req.caSignature = caSignature;
        req.notaryDid = notaryDid;
        req.state = WorkflowState.SIGNED_CA;
        req.updatedAt = block.timestamp;

        emit CASignatureSubmitted(requestId, notaryDid);
    }

    function mintNotarization(
        uint256 requestId,
        string memory ipfsCid,
        string memory citizenDid
    ) external onlyRole(NOTARY_ROLE) returns (uint256) {
        NotarizationRequest storage req = requests[requestId];
        require(req.state == WorkflowState.SIGNED_CA, "Workflow: invalid state");
        require(keccak256(bytes(req.citizenDid)) == keccak256(bytes(citizenDid)), "Workflow: citizen DID mismatch");

        req.ipfsCid = ipfsCid;
        
        NotarizationSBT.NotarizationRecord memory record = NotarizationSBT.NotarizationRecord({
            docHash: req.docHash,
            videoSessionHash: req.videoSessionHash,
            ipfsCid: ipfsCid,
            notaryDid: req.notaryDid,
            notarySignature: req.caSignature,
            digitalTimestamp: block.timestamp,
            blockNumber: block.number,
            status: NotarizationSBT.NotarizationStatus.ACTIVE,
            citizenDid: req.citizenDid,
            documentType: req.documentType,
            legalReference: "Law on Notarization 2024"
        });

        uint256 tokenId = sbtContract.mint(req.citizenAddress, record);
        req.sbtTokenId = tokenId;
        req.state = WorkflowState.NOTARIZED_MINTED;
        req.updatedAt = block.timestamp;

        emit NotarizationCompleted(requestId, tokenId, citizenDid);
        
        return tokenId;
    }

    function revokeNotarization(uint256 requestId, string memory reason) external onlyRole(ADMIN_ROLE) {
        NotarizationRequest storage req = requests[requestId];
        req.state = WorkflowState.REVOKED;
        req.updatedAt = block.timestamp;

        if (req.sbtTokenId > 0) {
            sbtContract.revoke(req.sbtTokenId, reason);
        }

        emit NotarizationRevoked(requestId, reason);
    }

    function getRequest(uint256 requestId) external view returns (NotarizationRequest memory) {
        require(requests[requestId].id != 0, "Workflow: request does not exist");
        return requests[requestId];
    }
}
