'use client';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { NotaryProfile, clearNotary, getNotaryMe, getStoredNotary, loginNotary, storeNotary } from '@/lib/api';

interface NotaryAuthContextType {
  notary: NotaryProfile | null;
  /** false until the stored session has been read and checked with the server */
  loaded: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
}

const NotaryAuthContext = createContext<NotaryAuthContextType>({
  notary: null,
  loaded: false,
  login: async () => {},
  logout: () => {},
});

export function NotaryAuthProvider({ children }: { children: React.ReactNode }) {
  const [notary, setNotary] = useState<NotaryProfile | null>(null);
  const [loaded, setLoaded] = useState(false);

  // Restore the session on page load, but only trust it if the server still accepts the token
  useEffect(() => {
    const session = getStoredNotary();
    if (!session) {
      setLoaded(true);
      return;
    }
    getNotaryMe()
      .then((profile) => setNotary(profile))
      .catch((err) => {
        // A 401 is handled (token cleared) by the api layer; for network errors keep the session optimistically
        if (err?.response) clearNotary();
        else setNotary(session.notary);
      })
      .finally(() => setLoaded(true));
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const session = await loginNotary(username, password);
    storeNotary(session);
    setNotary(session.notary);
  }, []);

  const logout = useCallback(() => {
    clearNotary();
    setNotary(null);
  }, []);

  return <NotaryAuthContext.Provider value={{ notary, loaded, login, logout }}>{children}</NotaryAuthContext.Provider>;
}

export const useNotaryAuth = () => useContext(NotaryAuthContext);
