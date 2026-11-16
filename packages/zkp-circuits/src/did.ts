import { createHash } from 'crypto';

/**
 * Field-element form of a DID: sha256(did) >> 8 (248 bits, always below the BN254 field).
 * Must match the issuer, the Solidity contract (`uint256(sha256(bytes(did))) >> 8`) and the browser.
 */
export function didToField(did: string): string {
  const h = BigInt('0x' + createHash('sha256').update(did, 'utf8').digest('hex'));
  return (h >> BigInt(8)).toString();
}
