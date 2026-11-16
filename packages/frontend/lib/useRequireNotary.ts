'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useNotaryAuth } from '@/contexts/NotaryAuthContext';

/**
 * Use on notary-only pages. Redirects to the notary sign-in page when nobody is signed in,
 * and remembers where to come back to. `ready` is true only for a signed-in notary.
 */
export function useRequireNotary() {
  const { notary, loaded } = useNotaryAuth();
  const router = useRouter();

  useEffect(() => {
    if (loaded && !notary) {
      router.replace('/notary/login?next=' + encodeURIComponent(window.location.pathname));
    }
  }, [loaded, notary, router]);

  return { notary, ready: loaded && !!notary };
}
