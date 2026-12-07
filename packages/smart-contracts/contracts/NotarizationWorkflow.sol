// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/extensions/AccessControlDefaultAdminRules.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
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
///      - a request runs under a registered PROFILE (the rules of one kind of transaction, anchored by its hash):
///        the parties it needs, whether they sign in order, and how long the result may be valid. The original
///        single-citizen flow is the built-in profile LEGACY_SINGLE (no party signatures, one party).
///      - every party of a multi-party case proves its own age (ZK) and signs the document hash itself (EIP-712);
///        the notary can only carry the case forward once ALL parties have joined and signed.
contract NotarizationWorkflow is AccessControlDefaultAdminRules, Pausable, EIP712 {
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

    uint256 private constant MAX_DID_LENGTH = 256;
    uint256 private constant MAX_DOC_TYPE_LENGTH = 64;
    uint256 private constant MAX_CID_LENGTH = 128;
    uint256 private constant MAX_SIGNATURE_LENGTH = 512;
    /// @notice Clock skew allowed between the off-chain video session and the chain
    uint256 private constant TIME_TOLERANCE = 5 minutes;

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
    /// @notice The active request on an asset (hash of its identity, e.g. a land plot), or 0. One asset, one notarization at a time,
    ///         whatever the document hash is. Freed when the request is revoked.
    mapping(bytes32 => uint256) public activeRequestOfAsset;
    /// @notice The asset a request locked (zero = none)
    mapping(uint256 => bytes32) public assetOfRequest;

    // ---- profiles and parties -----------------------------------------------------------------

    /// @notice Built-in profile of the original single-citizen flow
    bytes32 public constant LEGACY_PROFILE = keccak256("LEGACY_SINGLE");
    bytes32 private constant LEGACY_PROFILE_HASH = keccak256("LEGACY_SINGLE@1");
    uint256 private constant MAX_PARTIES = 16;
    uint256 private constant MAX_ROLES = 8;
    bytes32 private constant PARTY_SIGN_TYPEHASH =
        keccak256("PartySign(uint256 requestId,uint256 partyIndex,bytes32 docHash,bytes32 profileHash)");

    struct RoleRule {
        bytes32 role; // e.g. keccak256("PRINCIPAL"); the order of the roles in a profile is the signing order
        uint8 min;
        uint8 max;
    }

    struct Profile {
        string name; // becomes the document type of the certificate
        bytes32 hash; // hash of the full off-chain rule set (version included): proof of "which rules applied"
        bool registered;
        bool active;
        bool sequential; // parties must sign in order (role order, then position)
        bool partySignatures; // every party must sign the document hash before the notary seals
        uint64 maxValidity; // longest allowed validity in seconds; 0 = no cap
        uint8 channels; // allowed channels as a bit mask: 1 << channel (0 in person, 1 direct electronic, 2 remote)
        bool sealedRecord; // the certificate token carries no type and no DID (a will)
        uint32 minNotice; // seconds the case must stay open before the notary may seal it (a public notice); 0 = none
        RoleRule[] roles;
    }

    struct Invitee {
        address wallet;
        bytes32 role;
    }

    /// @dev One Groth16 age proof with its public signals
    struct Proof {
        uint[2] pA;
        uint[2][2] pB;
        uint[2] pC;
        uint[7] pubSignals;
    }

    struct Party {
        address wallet;
        bytes32 role;
        bytes32 commitment; // from the party's ZK proof; zero until the party joins
        bool joined;
        uint64 joinedAt;
        uint64 signedAt; // zero until the party signed
        string did;
    }

    struct CaseInfo {
        bytes32 profileId;
        bytes32 profileHash;
        uint64 expiresAt; // 0 = does not expire
        uint8 channel; // how the case is conducted; checked against the profile when the case is opened
        uint64 noticeEnd; // the notary cannot seal before this moment (0 = no notice period)
        uint8 partyCount;
        uint8 joinedCount;
        uint8 signedCount;
        bool partySignaturesRequired;
        bytes32 partiesRoot; // Merkle root of keccak(wallet, role, commitment); set when the notary seals
    }

    mapping(bytes32 => Profile) private _profiles;
    mapping(uint256 => CaseInfo) public caseInfo;
    mapping(uint256 => Party[]) private _parties;
    /// @dev party position + 1 by wallet, per request (0 = not a party)
    mapping(uint256 => mapping(address => uint256)) private _partySlot;
    mapping(uint256 => mapping(bytes32 => bool)) private _commitmentUsed;

    event RequestInitiated(uint256 indexed requestId, address indexed citizen, bytes32 indexed docHash, string citizenDid);
    event VideoSessionRecorded(uint256 indexed requestId, bytes32 videoSessionHash);
    event CASignatureSubmitted(uint256 indexed requestId, string notaryDid);
    event NotarizationCompleted(uint256 indexed requestId, uint256 indexed tokenId, string citizenDid);
    event NotarizationRevoked(uint256 indexed requestId, bytes32 indexed docHash, string reason);
    event TrustedIssuerKeySet(uint256 x, uint256 y);
    event ProfileRegistered(bytes32 indexed profileId, string name, bytes32 profileHash);
    event ProfileActiveSet(bytes32 indexed profileId, bool active);
    event CaseOpened(uint256 indexed requestId, bytes32 indexed profileId, uint8 partyCount, uint64 expiresAt);
    event PartyJoined(uint256 indexed requestId, uint256 partyIndex, address indexed wallet, bytes32 role);
    event PartySigned(uint256 indexed requestId, uint256 partyIndex, address indexed wallet, bytes signature);

    // Custom errors of the profile / multi-party flow (the original single-citizen flow keeps its revert strings)
    error BadProfileId();
    error ProfileAlreadyRegistered();
    error EmptyProfileHash();
    error BadProfileName();
    error BadRoleCount();
    error EmptyRole();
    error BadRoleBounds();
    error DuplicateRole();
    error UnknownProfile();
    error ProfileIsNotActive();
    error BadPartyCount();
    error ExpiryInThePast();
    error ValidityTooLong();
    error ZeroParty();
    error DuplicateParty();
    error RoleNotInProfile();
    error PartiesOutOfRoleOrder();
    error WrongNumberOfPartiesForARole();
    error RequestExpired();
    error NotAnInvitedParty();
    error PartyAlreadyJoined();
    error SamePersonAlreadyInThisCase();
    error ThisProfileHasNoPartySignatures();
    error NoSuchParty();
    error PartyAlreadySigned();
    error NotThisPartysTurn();
    error SignatureIsNotFromThisParty();
    error NotAllPartiesHaveJoined();
    error NotAllPartiesHaveSigned();
    error AssetAlreadyInUse();
    error ChannelNotAllowed();
    error BadChannels();
    error NoticeNotOver();

    modifier exists(uint256 requestId) {
        require(requests[requestId].id != 0, "Workflow: request does not exist");
        _;
    }

    /// @param adminTransferDelay seconds a change of default admin must wait before it can be accepted
    constructor(address _sbtContract, address _zkpVerifier, address admin, uint48 adminTransferDelay)
        AccessControlDefaultAdminRules(adminTransferDelay, admin)
        EIP712("NotarizationWorkflow", "1")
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

    /// @notice Register the rules of one kind of transaction. A profile is immutable: a new version is a new id.
    function registerProfile(
        bytes32 profileId,
        string calldata name,
        bytes32 profileHash,
        RoleRule[] calldata roles,
        bool sequential,
        bool partySignatures,
        uint64 maxValidity,
        uint8 channels,
        bool sealedRecord,
        uint32 minNotice
    ) external onlyRole(ADMIN_ROLE) {
        if (!(profileId != bytes32(0) && profileId != LEGACY_PROFILE)) revert BadProfileId();
        if (!(!_profiles[profileId].registered)) revert ProfileAlreadyRegistered();
        if (!(profileHash != bytes32(0))) revert EmptyProfileHash();
        if (!(bytes(name).length > 0 && bytes(name).length <= MAX_DOC_TYPE_LENGTH)) revert BadProfileName();
        if (!(roles.length > 0 && roles.length <= MAX_ROLES)) revert BadRoleCount();
        if (!(channels != 0 && channels < 8)) revert BadChannels();

        Profile storage p = _profiles[profileId];
        p.name = name;
        p.hash = profileHash;
        p.registered = true;
        p.active = true;
        p.sequential = sequential;
        p.partySignatures = partySignatures;
        p.maxValidity = maxValidity;
        p.channels = channels;
        p.sealedRecord = sealedRecord;
        p.minNotice = minNotice;
        for (uint256 i = 0; i < roles.length; i++) {
            if (!(roles[i].role != bytes32(0))) revert EmptyRole();
            if (!(roles[i].max >= 1 && roles[i].max >= roles[i].min)) revert BadRoleBounds();
            for (uint256 j = 0; j < i; j++) if (!(roles[j].role != roles[i].role)) revert DuplicateRole();
            p.roles.push(roles[i]);
        }
        emit ProfileRegistered(profileId, name, profileHash);
    }

    /// @notice Stop (or resume) opening new cases under a profile. Cases already open are not affected.
    function setProfileActive(bytes32 profileId, bool active) external onlyRole(ADMIN_ROLE) {
        if (!(_profiles[profileId].registered)) revert UnknownProfile();
        _profiles[profileId].active = active;
        emit ProfileActiveSet(profileId, active);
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

        _verifyProof(citizen, citizenDid, pA, pB, pC, pubSignals);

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

        caseInfo[requestId] = CaseInfo({
            profileId: LEGACY_PROFILE,
            profileHash: LEGACY_PROFILE_HASH,
            expiresAt: 0,
            channel: 2,
            noticeEnd: 0,
            partyCount: 1,
            joinedCount: 1,
            signedCount: 0,
            partySignaturesRequired: false,
            partiesRoot: bytes32(0)
        });

        emit RequestInitiated(requestId, citizen, docHash, citizenDid);

        return requestId;
    }

    /// @dev Everything a ZK age proof must satisfy, for one party. Reverts with a reason when it does not.
    function _verifyProof(
        address citizen,
        string calldata citizenDid,
        uint[2] calldata pA,
        uint[2][2] calldata pB,
        uint[2] calldata pC,
        uint[7] calldata pubSignals
    ) internal view {
        require(trustedIssuerKey[0] != 0, "Workflow: issuer key not set");
        require(pubSignals[0] == trustedIssuerKey[0] && pubSignals[1] == trustedIssuerKey[1], "ZKP: untrusted issuer");
        require(pubSignals[2] == _currentYear(), "ZKP: wrong year");
        require(pubSignals[3] == MIN_AGE, "ZKP: wrong minimum age");
        require(pubSignals[5] == uint256(uint160(citizen)), "ZKP: proof bound to another address");
        // The attestation was issued to this DID (sha256(did) >> 8, computed identically by issuer and browser)
        require(pubSignals[6] == uint256(sha256(bytes(citizenDid))) >> 8, "ZKP: proof bound to another DID");
        require(zkpVerifier.verifyProof(pA, pB, pC, pubSignals), "ZKP: Invalid proof");
    }

    // ---- multi-party cases --------------------------------------------------------------------

    /// @notice Open a case under a profile. The full list of parties is fixed here (so a stranger cannot take a
    ///         seat), and the first invitee is the opener: their proof is checked now and the SBT is minted to
    ///         them. The others join with `joinCase`.
    /// @param expiresAt 0, or the moment the certificate stops being valid (within the profile's cap)
    /// @param assetKey 0, or the hash of the identity of the asset the transaction is about: it is locked until revoked
    /// @param channel 0 in person, 1 direct electronic, 2 remote: refused when the profile does not allow it (a will is never remote)
    function initiateCase(
        bytes32 profileId,
        bytes32 docHash,
        bytes32 assetKey,
        uint8 channel,
        uint64 expiresAt,
        Invitee[] calldata invitees,
        string calldata openerDid,
        Proof calldata proof
    ) external whenNotPaused returns (uint256) {
        Profile storage profile = _profiles[profileId];
        if (!(profile.registered)) revert UnknownProfile();
        if (!(profile.active)) revert ProfileIsNotActive();
        if (!(channel < 3 && (profile.channels >> channel) & 1 == 1)) revert ChannelNotAllowed();
        require(docHash != bytes32(0), "Workflow: empty document hash");
        require(bytes(openerDid).length > 0 && bytes(openerDid).length <= MAX_DID_LENGTH, "Workflow: bad DID length");
        require(activeRequestOf[docHash] == 0, "Workflow: document already has an active notarization");
        if (!(invitees.length > 0 && invitees.length <= MAX_PARTIES)) revert BadPartyCount();
        if (expiresAt != 0) {
            if (!(expiresAt > block.timestamp)) revert ExpiryInThePast();
            if (!(profile.maxValidity == 0 || expiresAt <= block.timestamp + profile.maxValidity)) revert ValidityTooLong();
        }
        _verifyProof(invitees[0].wallet, openerDid, proof.pA, proof.pB, proof.pC, proof.pubSignals);

        _requestCounter += 1;
        uint256 requestId = _requestCounter;
        activeRequestOf[docHash] = requestId;
        if (assetKey != bytes32(0)) {
            if (!(activeRequestOfAsset[assetKey] == 0)) revert AssetAlreadyInUse();
            activeRequestOfAsset[assetKey] = requestId;
            assetOfRequest[requestId] = assetKey;
        }
        _seatParties(requestId, profile, invitees);

        NotarizationRequest storage req = requests[requestId];
        req.id = requestId;
        req.citizenAddress = invitees[0].wallet;
        req.citizenDid = openerDid;
        req.docHash = docHash;
        req.documentType = profile.name;
        req.citizenIdCommitmentHash = bytes32(proof.pubSignals[4]);
        req.state = WorkflowState.INITIATED;
        req.createdAt = block.timestamp;
        req.updatedAt = block.timestamp;

        Party storage opener = _parties[requestId][0];
        opener.commitment = bytes32(proof.pubSignals[4]);
        opener.joined = true;
        opener.joinedAt = uint64(block.timestamp);
        opener.did = openerDid;
        _commitmentUsed[requestId][opener.commitment] = true;

        caseInfo[requestId] = CaseInfo({
            profileId: profileId,
            profileHash: profile.hash,
            expiresAt: expiresAt,
            channel: channel,
            noticeEnd: profile.minNotice == 0 ? 0 : uint64(block.timestamp) + profile.minNotice,
            partyCount: uint8(invitees.length),
            joinedCount: 1,
            signedCount: 0,
            partySignaturesRequired: profile.partySignatures,
            partiesRoot: bytes32(0)
        });

        emit RequestInitiated(requestId, invitees[0].wallet, docHash, openerDid);
        emit CaseOpened(requestId, profileId, uint8(invitees.length), expiresAt);
        emit PartyJoined(requestId, 0, invitees[0].wallet, invitees[0].role);
        return requestId;
    }

    /// @dev Checks the invitee list against the profile (known roles, in profile order, within min/max, distinct
    ///      wallets) and records the seats.
    function _seatParties(uint256 requestId, Profile storage profile, Invitee[] calldata invitees) private {
        uint256 roleCount = profile.roles.length;
        uint8[] memory counts = new uint8[](roleCount);
        uint256 lastRole = 0;
        for (uint256 i = 0; i < invitees.length; i++) {
            address wallet = invitees[i].wallet;
            if (!(wallet != address(0))) revert ZeroParty();
            if (!(_partySlot[requestId][wallet] == 0)) revert DuplicateParty();

            uint256 r = 0;
            while (r < roleCount && profile.roles[r].role != invitees[i].role) r++;
            if (!(r < roleCount)) revert RoleNotInProfile();
            if (!(r >= lastRole)) revert PartiesOutOfRoleOrder();
            lastRole = r;
            counts[r] += 1;

            _partySlot[requestId][wallet] = i + 1;
            _parties[requestId].push();
            Party storage party = _parties[requestId][i];
            party.wallet = wallet;
            party.role = invitees[i].role;
        }
        for (uint256 r = 0; r < roleCount; r++) {
            if (!(counts[r] >= profile.roles[r].min && counts[r] <= profile.roles[r].max)) revert WrongNumberOfPartiesForARole();
        }
    }

    /// @notice An invited party proves their age and takes their seat. Anyone may relay it: the proof is bound
    ///         to `wallet`, and `wallet` must be on the invitation list of this case.
    function joinCase(uint256 requestId, address wallet, string calldata did, Proof calldata proof)
        external
        whenNotPaused
        exists(requestId)
    {
        NotarizationRequest storage req = requests[requestId];
        require(req.state == WorkflowState.INITIATED, "Workflow: invalid state");
        CaseInfo storage info = caseInfo[requestId];
        if (!(!_expired(info))) revert RequestExpired();
        require(bytes(did).length > 0 && bytes(did).length <= MAX_DID_LENGTH, "Workflow: bad DID length");

        uint256 slot = _partySlot[requestId][wallet];
        if (!(slot != 0)) revert NotAnInvitedParty();
        Party storage party = _parties[requestId][slot - 1];
        if (!(!party.joined)) revert PartyAlreadyJoined();

        _verifyProof(wallet, did, proof.pA, proof.pB, proof.pC, proof.pubSignals);
        bytes32 commitment = bytes32(proof.pubSignals[4]);
        // One real person cannot take two seats of the same case
        if (!(!_commitmentUsed[requestId][commitment])) revert SamePersonAlreadyInThisCase();
        _commitmentUsed[requestId][commitment] = true;

        party.commitment = commitment;
        party.joined = true;
        party.joinedAt = uint64(block.timestamp);
        party.did = did;
        info.joinedCount += 1;
        req.updatedAt = block.timestamp;

        emit PartyJoined(requestId, slot - 1, wallet, party.role);
    }

    /// @notice A party signs the document hash itself (EIP-712, PartySign). Anyone may relay the signature, but it
    ///         must recover to that party's wallet. Allowed once the notary has verified everyone (VIDEO_VERIFIED).
    ///         With a sequential profile, party i signs only after parties 0..i-1.
    function submitPartySignature(uint256 requestId, uint256 partyIndex, bytes calldata signature)
        external
        whenNotPaused
        exists(requestId)
    {
        NotarizationRequest storage req = requests[requestId];
        require(req.state == WorkflowState.VIDEO_VERIFIED, "Workflow: invalid state");
        CaseInfo storage info = caseInfo[requestId];
        if (!(info.partySignaturesRequired)) revert ThisProfileHasNoPartySignatures();
        if (!(!_expired(info))) revert RequestExpired();
        if (!(partyIndex < _parties[requestId].length)) revert NoSuchParty();
        require(signature.length == 65, "Workflow: bad signature length");

        Party storage party = _parties[requestId][partyIndex];
        if (!(party.signedAt == 0)) revert PartyAlreadySigned();
        if (_profiles[info.profileId].sequential) {
            if (!(info.signedCount == partyIndex)) revert NotThisPartysTurn();
        }

        bytes32 digest = _hashTypedDataV4(
            keccak256(abi.encode(PARTY_SIGN_TYPEHASH, requestId, partyIndex, req.docHash, info.profileHash))
        );
        if (!(ECDSA.recover(digest, signature) == party.wallet)) revert SignatureIsNotFromThisParty();

        party.signedAt = uint64(block.timestamp);
        info.signedCount += 1;
        req.updatedAt = block.timestamp;
        emit PartySigned(requestId, partyIndex, party.wallet, signature);
    }

    function _expired(CaseInfo storage info) private view returns (bool) {
        return info.expiresAt != 0 && block.timestamp >= info.expiresAt;
    }

    /// @dev Binary Merkle root over keccak(wallet, role, commitment), sorted-pair hashing (an odd node is carried up)
    function _partiesRoot(uint256 requestId) private view returns (bytes32) {
        Party[] storage ps = _parties[requestId];
        uint256 n = ps.length;
        bytes32[] memory layer = new bytes32[](n);
        for (uint256 i = 0; i < n; i++) layer[i] = keccak256(abi.encode(ps[i].wallet, ps[i].role, ps[i].commitment));
        while (n > 1) {
            uint256 m = 0;
            for (uint256 i = 0; i < n; i += 2) {
                if (i + 1 == n) {
                    layer[m++] = layer[i];
                } else {
                    (bytes32 a, bytes32 b) = layer[i] < layer[i + 1] ? (layer[i], layer[i + 1]) : (layer[i + 1], layer[i]);
                    layer[m++] = keccak256(abi.encodePacked(a, b));
                }
            }
            n = m;
        }
        return layer[0];
    }

    function recordVideoSession(
        uint256 requestId,
        bytes32 videoSessionHash,
        uint256 sessionStart,
        uint256 sessionEnd
    ) external onlyRole(NOTARY_ROLE) whenNotPaused exists(requestId) {
        NotarizationRequest storage req = requests[requestId];
        require(req.state == WorkflowState.INITIATED, "Workflow: invalid state");
        CaseInfo storage info = caseInfo[requestId];
        if (!(info.joinedCount == info.partyCount)) revert NotAllPartiesHaveJoined();
        if (!(!_expired(info))) revert RequestExpired();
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
        CaseInfo storage info = caseInfo[requestId];
        if (!(block.timestamp >= info.noticeEnd)) revert NoticeNotOver();
        if (!(!info.partySignaturesRequired || info.signedCount == info.partyCount)) revert NotAllPartiesHaveSigned();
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
        CaseInfo storage info = caseInfo[requestId];
        if (!(!_expired(info))) revert RequestExpired();

        req.ipfsCid = ipfsCid;
        if (info.profileId != LEGACY_PROFILE) info.partiesRoot = _partiesRoot(requestId);

        // A sealed profile (a will) puts neither the DID nor the type on the token
        bool hidden = _profiles[info.profileId].sealedRecord;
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
            citizenDid: hidden ? "" : req.citizenDid,
            documentType: hidden ? "SEALED" : req.documentType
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
        bytes32 asset = assetOfRequest[requestId];
        if (asset != bytes32(0) && activeRequestOfAsset[asset] == requestId) activeRequestOfAsset[asset] = 0;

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

    function getProfile(bytes32 profileId) external view returns (Profile memory) {
        if (!(_profiles[profileId].registered)) revert UnknownProfile();
        return _profiles[profileId];
    }

    function getParties(uint256 requestId) external view exists(requestId) returns (Party[] memory) {
        return _parties[requestId];
    }

    /// @notice Completed and, when it has an expiry, not past it. A revoked certificate is never valid.
    function isValid(uint256 requestId) external view exists(requestId) returns (bool) {
        return requests[requestId].state == WorkflowState.NOTARIZED_MINTED && !_expired(caseInfo[requestId]);
    }

    function getRequest(uint256 requestId) external view exists(requestId) returns (NotarizationRequest memory) {
        return requests[requestId];
    }
}
