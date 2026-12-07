// Plain-language labels for the multi-party case screens.
import type { CaseView } from './api';

export const roleLabel = (view: { profile?: CaseView["profile"] } | null | undefined, role: string) =>
  view?.profile?.roles.find((r) => r.name === role)?.label ?? role;

export const caseStateLabel = (state: CaseView['state']) =>
  ({
    INITIATED: 'Waiting for everyone to join and for the notary to verify',
    VIDEO_VERIFIED: 'Verified by the notary: the parties sign now',
    SIGNED_CA: 'All parties signed; the notary has sealed it',
    NOTARIZED_MINTED: 'Certificate issued',
    REVOKED: 'Revoked',
  })[state] ?? state;

export const shortAddr = (a?: string) => (a && a.length > 14 ? a.slice(0, 8) + '…' + a.slice(-6) : a || '—');

/** Errors from the server carry their own explanation; fall back to a generic text. */
export function apiMessage(err: any, fallback: string): string {
  const raw = err?.response?.data?.message;
  const msg: string = Array.isArray(raw) ? raw.join(', ') : raw || '';
  if (err?.code === 'ACTION_REJECTED' || err?.code === 4001) return 'You declined to sign with your wallet.';
  if (!err?.response) return 'Cannot reach the server. Please check your connection and try again.';
  return err.response.status >= 400 && err.response.status < 500 && msg ? msg : fallback;
}
