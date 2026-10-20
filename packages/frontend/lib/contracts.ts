import { ethers } from 'ethers';

const WORKFLOW_ABI = [
  'function initiateRequest(string citizenDid, string docHash, string documentType, uint[2] pA, uint[2][2] pB, uint[2] pC, uint[3] pubSignals) external returns (uint256)',
  'function getRequest(uint256 requestId) external view returns (tuple(uint256 id, address citizenAddress, string citizenDid, string docHash, string documentType, bytes32 citizenIdCommitmentHash, uint8 state, uint256 createdAt, uint256 updatedAt, uint[2] zkpProofA, uint[2][2] zkpProofB, uint[2] zkpProofC, uint[3] zkpPublicSignals, string videoSessionHash, uint256 videoSessionStart, uint256 videoSessionEnd, bytes caSignature, address notaryAddress, string notaryDid, uint256 sbtTokenId, string ipfsCid))',
];

const SBT_ABI = [
  'function getRecord(uint256 tokenId) external view returns (tuple(string docHash, string videoSessionHash, string ipfsCid, string notaryDid, bytes notarySignature, uint256 digitalTimestamp, uint256 blockNumber, uint8 status, string citizenDid, string documentType, string legalReference))',
  'function ownerOf(uint256 tokenId) external view returns (address)',
  'function locked(uint256 tokenId) external view returns (bool)',
  'function totalSupply() external view returns (uint256)',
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
