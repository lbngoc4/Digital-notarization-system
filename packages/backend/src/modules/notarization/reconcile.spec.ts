import { WorkflowState as S } from '../../entities/notarization-request.entity';
import { ChainRow, DbRow, diffRequest, findOrphans } from './reconcile';

const H = '0x' + 'ab'.repeat(32);
const db = (o: Partial<DbRow> = {}): DbRow => ({ id: 'u1', onChainId: '7', docHash: H, state: S.INITIATED, ...o });
const chain = (o: Partial<ChainRow> = {}): ChainRow => ({ docHash: H, state: 0, sbtTokenId: 0n, ipfsCid: '', ...o });

describe('database / chain reconciliation', () => {
  it('reports nothing when both agree', () => {
    expect(diffRequest(db(), chain())).toBeNull();
    expect(diffRequest(db({ state: S.NOTARIZED_MINTED, sbtTokenId: '3' }), chain({ state: 3, sbtTokenId: 3n }))).toBeNull();
  });

  it('compares document hashes case-insensitively', () => {
    expect(diffRequest(db(), chain({ docHash: H.toUpperCase().replace('0X', '0x') }))).toBeNull();
  });

  it('a mint that succeeded on chain but was not saved is repairable', () => {
    const issue = diffRequest(db({ state: S.SIGNED_CA }), chain({ state: 3, sbtTokenId: 9n, ipfsCid: 'bafkreiabc' }));
    expect(issue).toMatchObject({ kind: 'DB_BEHIND', patch: { state: S.NOTARIZED_MINTED, sbtTokenId: '9', ipfsCid: 'bafkreiabc' } });
  });

  it('a revocation on chain wins over any database state', () => {
    expect(diffRequest(db({ state: S.NOTARIZED_MINTED, sbtTokenId: '3' }), chain({ state: 4, sbtTokenId: 3n }))).toMatchObject({
      kind: 'DB_BEHIND',
      patch: { state: S.REVOKED },
    });
  });

  it('a database that is ahead of the chain is reported but never auto-fixed', () => {
    const issue = diffRequest(db({ state: S.SIGNED_CA }), chain({ state: 1 }));
    expect(issue).toMatchObject({ kind: 'DB_AHEAD' });
    expect(issue?.patch).toBeUndefined();
    // a revoked row must not be "repaired" back to life by an older chain state
    expect(diffRequest(db({ state: S.REVOKED }), chain({ state: 2 }))?.kind).toBe('DB_AHEAD');
  });

  it('flags a wrong token id and a missing or different chain request', () => {
    expect(diffRequest(db({ state: S.NOTARIZED_MINTED, sbtTokenId: '1' }), chain({ state: 3, sbtTokenId: 2n }))?.patch).toEqual({ sbtTokenId: '2' });
    expect(diffRequest(db(), null)?.kind).toBe('MISSING_ON_CHAIN');
    const mismatch = diffRequest(db(), chain({ docHash: '0x' + 'cd'.repeat(32) }));
    expect(mismatch?.kind).toBe('DOC_HASH_MISMATCH');
    expect(mismatch?.patch).toBeUndefined();
  });

  it('finds chain requests that have no database row', () => {
    const orphans = findOrphans(
      [{ requestId: '1', docHash: H }, { requestId: '2', docHash: H }],
      [db({ onChainId: '1' }), db({ id: 'u2', onChainId: null })],
    );
    expect(orphans.map((o) => o.onChainId)).toEqual(['2']);
  });
});
