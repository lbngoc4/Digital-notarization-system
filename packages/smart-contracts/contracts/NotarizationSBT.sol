// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "./interfaces/IERC5192.sol";
import "@openzeppelin/contracts/utils/Strings.sol";

/// @title NotarizationSBT - ERC-5192 Soulbound Token for Digital Notarization
/// @notice Implements Vietnam's Digital Notarization Law 2024 (Luật Công chứng 2024)
/// @dev Non-transferable by design. Represents a completed notarization event.
contract NotarizationSBT is ERC721, IERC5192, Ownable {
    uint256 private _tokenIdCounter;
    address public workflowContract;

    struct NotarizationRecord {
        string docHash;           // SHA-256 of the notarized document
        string videoSessionHash;  // SHA-256 of the video recording metadata
        string ipfsCid;           // IPFS CID of the encrypted document
        string notaryDid;         // DID of the notary officer
        bytes notarySignature;    // CA signature bytes
        uint256 digitalTimestamp; // block.timestamp of notarization
        uint256 blockNumber;      // block number
        NotarizationStatus status;
        string citizenDid;        // DID of the citizen
        string documentType;      // e.g., "PROPERTY_DEED", "WILL", "POWER_OF_ATTORNEY"
        string legalReference;    // Reference to Luật Công chứng 2024 article
    }

    enum NotarizationStatus { ACTIVE, REVOKED, EXPIRED }

    mapping(uint256 => NotarizationRecord) private _records;
    mapping(uint256 => string) private _tokenURIs;

    event NotarizationMinted(uint256 indexed tokenId, address indexed recipient, string docHash, uint256 timestamp);
    event NotarizationRevoked(uint256 indexed tokenId, string reason, uint256 timestamp);
    event WorkflowContractUpdated(address oldWorkflow, address newWorkflow);

    modifier onlyWorkflow() {
        require(msg.sender == workflowContract, "SBT: caller is not the workflow contract");
        _;
    }

    constructor(address initialOwner, address initialWorkflow) ERC721("DigitalNotarization", "DNOT") Ownable(initialOwner) {
        workflowContract = initialWorkflow;
    }

    function setWorkflowContract(address _workflow) external onlyOwner {
        address old = workflowContract;
        workflowContract = _workflow;
        emit WorkflowContractUpdated(old, _workflow);
    }

    function mint(address to, NotarizationRecord memory record) external onlyWorkflow returns (uint256) {
        _tokenIdCounter += 1;
        uint256 tokenId = _tokenIdCounter;

        _records[tokenId] = record;
        _mint(to, tokenId);
        
        emit Locked(tokenId);
        emit NotarizationMinted(tokenId, to, record.docHash, block.timestamp);

        return tokenId;
    }

    function revoke(uint256 tokenId, string memory reason) external {
        require(msg.sender == owner() || msg.sender == workflowContract, "SBT: caller not authorized to revoke");
        require(_ownerOf(tokenId) != address(0), "SBT: non-existent token");
        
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

    // Override transfer functions to make it Soulbound
    function transferFrom(address from, address to, uint256 tokenId) public virtual override {
        revert("SBT: non-transferable");
    }

    // OpenZeppelin 5.0 updates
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
            '"description": "Soulbound Token for Notarization Document Hash: ', record.docHash, '",',
            '"attributes": [',
            '{"trait_type": "Document Type", "value": "', record.documentType, '"},',
            '{"trait_type": "Status", "value": "', uint256(record.status) == 0 ? "ACTIVE" : (uint256(record.status) == 1 ? "REVOKED" : "EXPIRED"), '"}',
            ']}'
        ));
        
        // normally we would base64 encode this
        return string(abi.encodePacked("data:application/json;utf8,", json));
    }
}
