'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getRequestByRoom } from '@/lib/api';

export type WorkflowState = 'INITIATED' | 'VIDEO_VERIFIED' | 'SIGNED_CA' | 'NOTARIZED_MINTED' | 'REVOKED';

/** Map backend workflow state to the 1..4 step shown in both the notary and citizen UIs. */
export function stepFromState(state?: WorkflowState): number {
  switch (state) {
    case 'VIDEO_VERIFIED': return 2;
    case 'SIGNED_CA': return 3;
    case 'NOTARIZED_MINTED': return 4;
    default: return 1;
  }
}

/**
 * Backend is the single source of truth for a room's notarization request.
 * Both the notary and the citizen poll it, so their progress stays in sync.
 */
export function useRoomRequest(roomId: string, intervalMs = 2000) {
  const [request, setRequest] = useState<any | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const [loading, setLoading] = useState(true);
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const data = await getRequestByRoom(roomId);
      if (!alive.current) return;
      setRequest(data);
      setNotFound(false);
      setUnreachable(false);
    } catch (err: any) {
      if (!alive.current) return;
      if (err?.response?.status === 404) {
        setNotFound(true);
        setUnreachable(false);
      } else if (err?.response?.status === 429) {
        // Rate limited: transient, keep the last data and retry on the next poll
      } else {
        setUnreachable(true);
      }
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    alive.current = true;
    refresh();
    const t = setInterval(refresh, intervalMs);
    return () => {
      alive.current = false;
      clearInterval(t);
    };
  }, [refresh, intervalMs]);

  return { request, notFound, unreachable, loading, refresh, step: stepFromState(request?.state) };
}
