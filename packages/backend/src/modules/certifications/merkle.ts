import { keccak256 } from 'ethers';

/** Binary Merkle tree over 32-byte leaves with sorted-pair hashing; an odd node is carried up unchanged. */
const pair = (a: string, b: string) => {
  const [x, y] = BigInt(a) < BigInt(b) ? [a, b] : [b, a];
  return keccak256('0x' + x.slice(2) + y.slice(2));
};

export function merkleRoot(leaves: string[]): string {
  if (leaves.length === 0) throw new Error('A tree needs at least one leaf');
  let layer = leaves;
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) next.push(i + 1 === layer.length ? layer[i] : pair(layer[i], layer[i + 1]));
    layer = next;
  }
  return layer[0];
}

/** The sibling hashes from the leaf up to the root (a level where the node was carried up adds none) */
export function merkleProof(leaves: string[], index: number): string[] {
  if (index < 0 || index >= leaves.length) throw new Error('No such leaf');
  const proof: string[] = [];
  let layer = leaves;
  let i = index;
  while (layer.length > 1) {
    const sibling = i % 2 === 0 ? i + 1 : i - 1;
    if (sibling < layer.length) proof.push(layer[sibling]);
    const next: string[] = [];
    for (let k = 0; k < layer.length; k += 2) next.push(k + 1 === layer.length ? layer[k] : pair(layer[k], layer[k + 1]));
    layer = next;
    i = Math.floor(i / 2);
  }
  return proof;
}

export function verifyMerkleProof(leaf: string, proof: string[], root: string): boolean {
  let h = leaf;
  for (const p of proof) h = pair(h, p);
  return h.toLowerCase() === root.toLowerCase();
}
