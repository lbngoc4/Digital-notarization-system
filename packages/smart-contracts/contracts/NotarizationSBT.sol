// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/utils/Strings.sol";
import "@openzeppelin/contracts/utils/Base64.sol";
import "./interfaces/IERC5192.sol";

/// @title NotarizationSBT - ERC-5192 Soulbound Token for Digital Notarization
/// @notice Implements Vietnam's Digital Notarization Law 2024 (Luật Công chứng 2024)
/// @dev Non-transferable by design. One token per completed notarization.
///      Only the workflow contract can mint, and the token's status, time and block are set HERE, not by the caller.
contract NotarizationSBT is ERC721, IERC5192, Ownable2Step {
    /// @notice Legal basis shown with every notarization (a constant, not stored per token)
    string public constant LEGAL_REFERENCE = "Law on Notarization 2024";

    uint256 private _tokenIdCounter;
    address public workflowContract;
    /// @notice Once true, the workflow contract can never be changed again (it is the only minting authority)
    bool public workflowLocked;

    enum NotarizationStatus { ACTIVE, REVOKED, EXPIRED }

    struct NotarizationRecord {
        bytes32 docHash;          // SHA-256 of the notarized document
        bytes32 videoSessionHash; // hash of the sealed video-session record
        string ipfsCid;           // IPFS CID of the (encrypted) document
        string notaryDid;         // DID of the notary officer
        bytes notarySignature;    // CA signature bytes (ECDSA r||s)
        uint256 digitalTimestamp; // block.timestamp of notarization (set by this contract)
        uint256 blockNumber;      // block number (set by this contract)
        NotarizationStatus status;
        string citizenDid;        // DID of the citizen
        string documentType;      // e.g. "PROPERTY_DEED", "WILL", "POWER_OF_ATTORNEY"
    }

    mapping(uint256 => NotarizationRecord) private _records;

    event NotarizationMinted(uint256 indexed tokenId, address indexed recipient, bytes32 indexed docHash, uint256 timestamp);
    event NotarizationRevoked(uint256 indexed tokenId, string reason, uint256 timestamp);
    event WorkflowContractUpdated(address oldWorkflow, address newWorkflow);
    event WorkflowLocked(address workflow);

    modifier onlyWorkflow() {
        require(msg.sender == workflowContract, "SBT: caller is not the workflow contract");
        _;
    }

    constructor(address initialOwner, address initialWorkflow) ERC721("DigitalNotarization", "DNOT") Ownable(initialOwner) {
        workflowContract = initialWorkflow;
    }

    /// @notice Point the SBT at its workflow contract (deployment time). Disabled for good after `lockWorkflow`.
    function setWorkflowContract(address _workflow) external onlyOwner {
        require(!workflowLocked, "SBT: workflow is locked");
        require(_workflow != address(0), "SBT: zero workflow");
        address old = workflowContract;
        workflowContract = _workflow;
        emit WorkflowContractUpdated(old, _workflow);
    }

    /// @notice Irreversibly fix the workflow contract, so not even the owner can re-point minting authority.
    function lockWorkflow() external onlyOwner {
        require(!workflowLocked, "SBT: workflow is locked");
        workflowLocked = true;
        emit WorkflowLocked(workflowContract);
    }

    function mint(address to, NotarizationRecord memory record) external onlyWorkflow returns (uint256) {
        _tokenIdCounter += 1;
        uint256 tokenId = _tokenIdCounter;

        // Facts the SBT can know for itself are not taken from the caller
        record.status = NotarizationStatus.ACTIVE;
        record.digitalTimestamp = block.timestamp;
        record.blockNumber = block.number;

        _records[tokenId] = record;
        _mint(to, tokenId);

        emit Locked(tokenId);
        emit NotarizationMinted(tokenId, to, record.docHash, block.timestamp);

        return tokenId;
    }

    function revoke(uint256 tokenId, string memory reason) external {
        require(msg.sender == owner() || msg.sender == workflowContract, "SBT: caller not authorized to revoke");
        require(_ownerOf(tokenId) != address(0), "SBT: non-existent token");
        require(_records[tokenId].status == NotarizationStatus.ACTIVE, "SBT: not active");

        _records[tokenId].status = NotarizationStatus.REVOKED;

        emit NotarizationRevoked(tokenId, reason, block.timestamp);
    }

    function getRecord(uint256 tokenId) external view returns (NotarizationRecord memory) {
        require(_ownerOf(tokenId) != address(0), "SBT: non-existent token");
        return _records[tokenId];
    }

    function locked(uint256 tokenId) external view override returns (bool) {
        require(_ownerOf(tokenId) != address(0), "SBT: non-existent token");
        return true;
    }

    function supportsInterface(bytes4 interfaceId) public view override returns (bool) {
        return interfaceId == type(IERC5192).interfaceId || super.supportsInterface(interfaceId);
    }

    // ---- Soulbound: no transfers and no approvals --------------------------------------------

    function transferFrom(address, address, uint256) public virtual override {
        revert("SBT: non-transferable");
    }

    function approve(address, uint256) public virtual override {
        revert("SBT: non-transferable");
    }

    function setApprovalForAll(address, bool) public virtual override {
        revert("SBT: non-transferable");
    }

    function _update(address to, uint256 tokenId, address auth) internal virtual override returns (address) {
        address from = _ownerOf(tokenId);
        require(from == address(0) || to == address(0), "SBT: non-transferable");
        return super._update(to, tokenId, auth);
    }

    function tokenURI(uint256 tokenId) public view virtual override returns (string memory) {
        require(_ownerOf(tokenId) != address(0), "SBT: non-existent token");
        NotarizationRecord memory record = _records[tokenId];

        string memory json = string(abi.encodePacked(
            '{"name": "Digital Notarization #', Strings.toString(tokenId), '",',
            '"description": "Soulbound Token for Notarization Document Hash: ', Strings.toHexString(uint256(record.docHash), 32), '",',
            '"attributes": [',
            '{"trait_type": "Document Type", "value": "', _escapeJson(record.documentType), '"},',
            '{"trait_type": "Status", "value": "', uint256(record.status) == 0 ? "ACTIVE" : (uint256(record.status) == 1 ? "REVOKED" : "EXPIRED"), '"}',
            ']}'
        ));

        return string(abi.encodePacked("data:application/json;base64,", Base64.encode(bytes(json))));
    }

    /// @dev Escape `"`, `\` and control characters so user-supplied strings cannot break the JSON.
    function _escapeJson(string memory input) internal pure returns (string memory) {
        bytes memory b = bytes(input);
        bytes memory out = new bytes(b.length * 2);
        uint256 j;
        for (uint256 i = 0; i < b.length; i++) {
            bytes1 c = b[i];
            if (c == 0x22 || c == 0x5c) {
                out[j++] = 0x5c;
                out[j++] = c;
            } else if (uint8(c) >= 0x20) {
                out[j++] = c;
            }
            // control characters (< 0x20) are dropped
        }
        bytes memory trimmed = new bytes(j);
        for (uint256 k = 0; k < j; k++) trimmed[k] = out[k];
        return string(trimmed);
    }
}
