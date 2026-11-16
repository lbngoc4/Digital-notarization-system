import { WorkflowState } from '../../entities/notarization-request.entity';

/** Same order as the contract's `enum WorkflowState`. */
export const CHAIN_STATES: WorkflowState[] = [
  WorkflowState.INITIATED,
  WorkflowState.VIDEO_VERIFIED,
  WorkflowState.SIGNED_CA,
  WorkflowState.NOTARIZED_MINTED,
  WorkflowState.REVOKED,
];

export interface DbRow {
  id: string;
  onChainId: string | null;
  docHash: string;
  state: WorkflowState;
  sbtTokenId?: string | null;
  ipfsCid?: string | null;
}

export interface ChainRow {
  docHash: string;
  state: number | bigint;
  sbtTokenId: number | bigint;
  ipfsCid: string;
}

export type IssueKind =
  | 'MISSING_ON_CHAIN' // the database row points at a request the chain does not have
  | 'DOC_HASH_MISMATCH' // same id, different document: never repaired automatically
  | 'DB_BEHIND' // the chain moved on (a transaction succeeded but the database was not updated): repairable
  | 'DB_AHEAD'; // the database claims more than the chain confirms: needs a human

export interface Issue {
  kind: IssueKind;
  requestId: string;
  onChainId: string | null;
  detail: string;
  /** Fields to write to the database row when repairing (only for DB_BEHIND) */
  patch?: Partial<Pick<DbRow, 'state' | 'sbtTokenId' | 'ipfsCid'>>;
}

/** Compare one database row with its chain counterpart. The chain is the source of truth. */
export function diffRequest(db: DbRow, chain: ChainRow | null): Issue | null {
  const base = { requestId: db.id, onChainId: db.onChainId };
  if (!chain) return { ...base, kind: 'MISSING_ON_CHAIN', detail: 'The chain has no request with this id' };

  if (chain.docHash.toLowerCase() !== db.docHash.toLowerCase()) {
    return { ...base, kind: 'DOC_HASH_MISMATCH', detail: `chain ${chain.docHash} vs database ${db.docHash}` };
  }

  const chainState = CHAIN_STATES[Number(chain.state)];
  const dbIndex = CHAIN_STATES.indexOf(db.state);
  const chainIndex = Number(chain.state);
  if (chainState === db.state) {
    // Same state: minimum sanity check on the minted token
    if (db.state === WorkflowState.NOTARIZED_MINTED && Number(chain.sbtTokenId) !== 0 && String(chain.sbtTokenId) !== String(db.sbtTokenId)) {
      return {
        ...base,
        kind: 'DB_BEHIND',
        detail: `token id is ${chain.sbtTokenId} on chain but ${db.sbtTokenId ?? 'empty'} in the database`,
        patch: { sbtTokenId: String(chain.sbtTokenId) },
      };
    }
    return null;
  }

  // REVOKED is terminal and wins over any earlier state
  const behind = chainState === WorkflowState.REVOKED || (db.state !== WorkflowState.REVOKED && chainIndex > dbIndex);
  if (!behind) {
    return { ...base, kind: 'DB_AHEAD', detail: `database says ${db.state}, chain says ${chainState}` };
  }
  const patch: Issue['patch'] = { state: chainState };
  if (Number(chain.sbtTokenId) !== 0) patch.sbtTokenId = String(chain.sbtTokenId);
  if (chain.ipfsCid && !db.ipfsCid) patch.ipfsCid = chain.ipfsCid;
  return { ...base, kind: 'DB_BEHIND', detail: `database says ${db.state}, chain says ${chainState}`, patch };
}

export interface Orphan {
  onChainId: string;
  docHash: string;
  detail: string;
}

/** Chain requests that no database row refers to (the database write after the transaction failed). */
export function findOrphans(events: { requestId: string; docHash: string }[], rows: DbRow[]): Orphan[] {
  const known = new Set(rows.map((r) => r.onChainId).filter(Boolean) as string[]);
  return events
    .filter((e) => !known.has(e.requestId))
    .map((e) => ({
      onChainId: e.requestId,
      docHash: e.docHash,
      detail: 'Exists on chain but not in the database. The document stays blocked until an admin revokes this request.',
    }));
}
