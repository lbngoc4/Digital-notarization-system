import { ethers } from 'ethers';

const WORKFLOW_ABI = [
  'function initiateRequest(address citizen, string citizenDid, bytes32 docHash, string documentType, uint[2] pA, uint[2][2] pB, uint[2] pC, uint[7] pubSignals) external returns (uint256)',
  'function recordVideoSession(uint256 requestId, bytes32 videoSessionHash, uint256 sessionStart, uint256 sessionEnd) external',
  'function submitCASignature(uint256 requestId, bytes caSignature, string notaryDid) external',
  'function mintNotarization(uint256 requestId, string ipfsCid) external returns (uint256)',
  'function revokeNotarization(uint256 requestId, string reason) external',
  'function activeRequestOf(bytes32 docHash) external view returns (uint256)',
  'function getRequest(uint256 requestId) external view returns (tuple(uint256 id, address citizenAddress, string citizenDid, bytes32 docHash, string documentType, bytes32 citizenIdCommitmentHash, uint8 state, uint256 createdAt, uint256 updatedAt, bytes32 videoSessionHash, uint256 videoSessionStart, uint256 videoSessionEnd, bytes caSignature, address notaryAddress, string notaryDid, uint256 sbtTokenId, string ipfsCid))',
  'event RequestInitiated(uint256 indexed requestId, address indexed citizen, bytes32 indexed docHash, string citizenDid)',
  'event NotarizationCompleted(uint256 indexed requestId, uint256 indexed tokenId, string citizenDid)',
];

const SBT_ABI = [
  'function getRecord(uint256 tokenId) external view returns (tuple(bytes32 docHash, bytes32 videoSessionHash, string ipfsCid, string notaryDid, bytes notarySignature, uint256 digitalTimestamp, uint256 blockNumber, uint8 status, string citizenDid, string documentType))',
  'function LEGAL_REFERENCE() external view returns (string)',
  'function ownerOf(uint256 tokenId) external view returns (address)',
  'function locked(uint256 tokenId) external view returns (bool)',
  'function totalSupply() external view returns (uint256)',
  'event NotarizationMinted(uint256 indexed tokenId, address indexed recipient, bytes32 indexed docHash, uint256 timestamp)',
];

export function getWorkflowContract(signer: ethers.JsonRpcSigner, address: string) {
  return new ethers.Contract(address, WORKFLOW_ABI, signer);
}

export function getSBTContract(provider: ethers.BrowserProvider | ethers.JsonRpcSigner, address: string) {
  return new ethers.Contract(address, SBT_ABI, provider);
}

export const CONTRACT_ADDRESSES = {
  workflow: process.env.NEXT_PUBLIC_WORKFLOW_ADDRESS || '',
  sbt: process.env.NEXT_PUBLIC_SBT_ADDRESS || '',
  verifier: process.env.NEXT_PUBLIC_VERIFIER_ADDRESS || '',
};
