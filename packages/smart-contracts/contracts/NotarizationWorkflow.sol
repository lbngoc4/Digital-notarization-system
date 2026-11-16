// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/extensions/AccessControlDefaultAdminRules.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "./NotarizationSBT.sol";
import "./interfaces/IGroth16Verifier.sol";

/// @title NotarizationWorkflow - State Machine for Notarization Process
/// @notice Lifecycle: INITIATED -> VIDEO_VERIFIED -> SIGNED_CA -> NOTARIZED_MINTED, and REVOKED from any state.
/// @dev Safety properties enforced here:
///      - every step requires the request to exist (an unknown id is NOT "INITIATED")
///      - a document hash has at most one active (non-revoked) request, so one document cannot be notarized twice
///      - one notary carries a request from the video step to the mint
///      - the default admin can only be changed through a delayed two-step handover (AccessControlDefaultAdminRules)
///      - the whole flow can be paused; revoking stays possible while paused
contract NotarizationWorkflow is AccessControlDefaultAdminRules, Pausable {
    bytes32 public constant NOTARY_ROLE = keccak256("NOTARY_ROLE");
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    enum WorkflowState { INITIATED, VIDEO_VERIFIED, SIGNED_CA, NOTARIZED_MINTED, REVOKED }

    struct NotarizationRequest {
        uint256 id;
        address citizenAddress;
        string citizenDid;
        bytes32 docHash;
        string documentType;
        bytes32 citizenIdCommitmentHash; // From ZKP
        WorkflowState state;
        uint256 createdAt;
        uint256 updatedAt;
        // Video session data
        bytes32 videoSessionHash;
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

    uint256 public constant MAX_DID_LENGTH = 256;
    uint256 public constant MAX_DOC_TYPE_LENGTH = 64;
    uint256 public constant MAX_CID_LENGTH = 128;
    uint256 public constant MAX_SIGNATURE_LENGTH = 512;
    /// @notice Clock skew allowed between the off-chain video session and the chain
    uint256 public constant TIME_TOLERANCE = 5 minutes;

    NotarizationSBT public immutable sbtContract;
    IGroth16Verifier public immutable zkpVerifier;

    /// @notice Minimum age enforced by the circuit's public `minAge` signal.
    uint256 public constant MIN_AGE = 18;
    /// @notice BabyJubJub public key (x, y) of the trusted BNeID issuer. Proofs must be signed-over by this key.
    uint256[2] public trustedIssuerKey;
    uint256 private _requestCounter;

    mapping(uint256 => NotarizationRequest) public requests;
    /// @notice The active (non-revoked) request for a document hash, or 0 if none
    mapping(bytes32 => uint256) public activeRequestOf;

    event RequestInitiated(uint256 indexed requestId, address indexed citizen, bytes32 indexed docHash, string citizenDid);
    event VideoSessionRecorded(uint256 indexed requestId, bytes32 videoSessionHash);
    event CASignatureSubmitted(uint256 indexed requestId, string notaryDid);
    event NotarizationCompleted(uint256 indexed requestId, uint256 indexed tokenId, string citizenDid);
    event NotarizationRevoked(uint256 indexed requestId, bytes32 indexed docHash, string reason);
    event TrustedIssuerKeySet(uint256 x, uint256 y);

    modifier exists(uint256 requestId) {
        require(requests[requestId].id != 0, "Workflow: request does not exist");
        _;
    }

    /// @param adminTransferDelay seconds a change of default admin must wait before it can be accepted
    constructor(address _sbtContract, address _zkpVerifier, address admin, uint48 adminTransferDelay)
        AccessControlDefaultAdminRules(adminTransferDelay, admin)
    {
        sbtContract = NotarizationSBT(_sbtContract);
        zkpVerifier = IGroth16Verifier(_zkpVerifier);
        _grantRole(ADMIN_ROLE, admin);
    }

    // ---- administration -----------------------------------------------------------------------

    /// @notice Set (or rotate) the issuer key the age proofs must be verified against.
    function setTrustedIssuerKey(uint256 x, uint256 y) external onlyRole(ADMIN_ROLE) {
        require(x != 0 && y != 0, "Workflow: empty issuer key");
        trustedIssuerKey = [x, y];
        emit TrustedIssuerKeySet(x, y);
    }

    function addNotary(address notary) external onlyRole(ADMIN_ROLE) {
        _grantRole(NOTARY_ROLE, notary);
    }

    function removeNotary(address notary) external onlyRole(ADMIN_ROLE) {
        _revokeRole(NOTARY_ROLE, notary);
    }

    /// @notice Emergency stop for new work. Revocation remains possible.
    function pause() external onlyRole(ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(ADMIN_ROLE) {
        _unpause();
    }

    // ---- workflow -----------------------------------------------------------------------------

    /// @notice Open a request. Anyone may relay it, but the ZK proof is bound to `citizen`,
    ///         so a proof cannot be used for another wallet. The SBT is minted to `citizen`.
    ///         A document hash can have only one active request.
    /// @param pubSignals [issuerAx, issuerAy, currentYear, minAge, commitment, holderAddress, didHash]
    function initiateRequest(
        address citizen,
        string calldata citizenDid,
        bytes32 docHash,
        string calldata documentType,
        uint[2] calldata pA,
        uint[2][2] calldata pB,
        uint[2] calldata pC,
        uint[7] calldata pubSignals
    ) external whenNotPaused returns (uint256) {
        require(citizen != address(0), "Workflow: zero citizen");
        require(docHash != bytes32(0), "Workflow: empty document hash");
        require(bytes(citizenDid).length > 0 && bytes(citizenDid).length <= MAX_DID_LENGTH, "Workflow: bad DID length");
        require(bytes(documentType).length > 0 && bytes(documentType).length <= MAX_DOC_TYPE_LENGTH, "Workflow: bad document type length");
        require(activeRequestOf[docHash] == 0, "Workflow: document already has an active notarization");

        require(trustedIssuerKey[0] != 0, "Workflow: issuer key not set");
        require(pubSignals[0] == trustedIssuerKey[0] && pubSignals[1] == trustedIssuerKey[1], "ZKP: untrusted issuer");
        require(pubSignals[2] == _currentYear(), "ZKP: wrong year");
        require(pubSignals[3] == MIN_AGE, "ZKP: wrong minimum age");
        require(pubSignals[5] == uint256(uint160(citizen)), "ZKP: proof bound to another address");
        // The attestation was issued to this DID (sha256(did) >> 8, computed identically by issuer and browser)
        require(pubSignals[6] == uint256(sha256(bytes(citizenDid))) >> 8, "ZKP: proof bound to another DID");
        require(zkpVerifier.verifyProof(pA, pB, pC, pubSignals), "ZKP: Invalid proof");

        _requestCounter += 1;
        uint256 requestId = _requestCounter;
        activeRequestOf[docHash] = requestId;

        NotarizationRequest storage req = requests[requestId];
        req.id = requestId;
        req.citizenAddress = citizen;
        req.citizenDid = citizenDid;
        req.docHash = docHash;
        req.documentType = documentType;
        req.citizenIdCommitmentHash = bytes32(pubSignals[4]);
        req.state = WorkflowState.INITIATED;
        req.createdAt = block.timestamp;
        req.updatedAt = block.timestamp;

        emit RequestInitiated(requestId, citizen, docHash, citizenDid);

        return requestId;
    }

    function recordVideoSession(
        uint256 requestId,
        bytes32 videoSessionHash,
        uint256 sessionStart,
        uint256 sessionEnd
    ) external onlyRole(NOTARY_ROLE) whenNotPaused exists(requestId) {
        NotarizationRequest storage req = requests[requestId];
        require(req.state == WorkflowState.INITIATED, "Workflow: invalid state");
        require(videoSessionHash != bytes32(0), "Workflow: empty video hash");
        // Unix seconds. A positive-length session that happened after the request existed and not in the future.
        require(sessionStart < sessionEnd, "Workflow: bad session interval");
        require(sessionStart + TIME_TOLERANCE >= req.createdAt, "Workflow: session predates the request");
        require(sessionEnd <= block.timestamp + TIME_TOLERANCE, "Workflow: session ends in the future");

        req.videoSessionHash = videoSessionHash;
        req.videoSessionStart = sessionStart;
        req.videoSessionEnd = sessionEnd;
        req.state = WorkflowState.VIDEO_VERIFIED;
        req.updatedAt = block.timestamp;
        req.notaryAddress = msg.sender; // this notary carries the request to the end

        emit VideoSessionRecorded(requestId, videoSessionHash);
    }

    function submitCASignature(
        uint256 requestId,
        bytes calldata caSignature,
        string calldata notaryDid
    ) external onlyRole(NOTARY_ROLE) whenNotPaused exists(requestId) {
        NotarizationRequest storage req = requests[requestId];
        require(req.state == WorkflowState.VIDEO_VERIFIED, "Workflow: invalid state");
        require(msg.sender == req.notaryAddress, "Workflow: not the notary of this request");
        require(caSignature.length > 0 && caSignature.length <= MAX_SIGNATURE_LENGTH, "Workflow: bad signature length");
        require(bytes(notaryDid).length > 0 && bytes(notaryDid).length <= MAX_DID_LENGTH, "Workflow: bad DID length");

        req.caSignature = caSignature;
        req.notaryDid = notaryDid;
        req.state = WorkflowState.SIGNED_CA;
        req.updatedAt = block.timestamp;

        emit CASignatureSubmitted(requestId, notaryDid);
    }

    function mintNotarization(uint256 requestId, string calldata ipfsCid)
        external
        onlyRole(NOTARY_ROLE)
        whenNotPaused
        exists(requestId)
        returns (uint256)
    {
        NotarizationRequest storage req = requests[requestId];
        require(req.state == WorkflowState.SIGNED_CA, "Workflow: invalid state");
        require(msg.sender == req.notaryAddress, "Workflow: not the notary of this request");
        require(bytes(ipfsCid).length <= MAX_CID_LENGTH, "Workflow: CID too long");

        req.ipfsCid = ipfsCid;

        // status, timestamp and block number are filled in by the SBT itself
        NotarizationSBT.NotarizationRecord memory record = NotarizationSBT.NotarizationRecord({
            docHash: req.docHash,
            videoSessionHash: req.videoSessionHash,
            ipfsCid: ipfsCid,
            notaryDid: req.notaryDid,
            notarySignature: req.caSignature,
            digitalTimestamp: 0,
            blockNumber: 0,
            status: NotarizationSBT.NotarizationStatus.ACTIVE,
            citizenDid: req.citizenDid,
            documentType: req.documentType
        });

        uint256 tokenId = sbtContract.mint(req.citizenAddress, record);
        req.sbtTokenId = tokenId;
        req.state = WorkflowState.NOTARIZED_MINTED;
        req.updatedAt = block.timestamp;

        emit NotarizationCompleted(requestId, tokenId, req.citizenDid);

        return tokenId;
    }

    /// @notice Cancel a pending request or revoke a completed notarization. Frees the document hash.
    function revokeNotarization(uint256 requestId, string calldata reason) external onlyRole(ADMIN_ROLE) exists(requestId) {
        NotarizationRequest storage req = requests[requestId];
        require(req.state != WorkflowState.REVOKED, "Workflow: already revoked");

        req.state = WorkflowState.REVOKED;
        req.updatedAt = block.timestamp;
        if (activeRequestOf[req.docHash] == requestId) activeRequestOf[req.docHash] = 0;

        if (req.sbtTokenId > 0) {
            sbtContract.revoke(req.sbtTokenId, reason);
        }

        emit NotarizationRevoked(requestId, req.docHash, reason);
    }

    // ---- views --------------------------------------------------------------------------------

    /// @dev Calendar year of block.timestamp (UTC). Howard Hinnant's civil_from_days algorithm.
    function _currentYear() internal view returns (uint256) {
        uint256 z = block.timestamp / 1 days + 719468;
        uint256 era = z / 146097;
        uint256 doe = z - era * 146097;
        uint256 yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
        uint256 y = yoe + era * 400;
        uint256 doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        uint256 mp = (5 * doy + 2) / 153;
        uint256 m = mp < 10 ? mp + 3 : mp - 9;
        return m <= 2 ? y + 1 : y;
    }

    function currentYear() external view returns (uint256) {
        return _currentYear();
    }

    function getRequest(uint256 requestId) external view exists(requestId) returns (NotarizationRequest memory) {
        return requests[requestId];
    }
}
