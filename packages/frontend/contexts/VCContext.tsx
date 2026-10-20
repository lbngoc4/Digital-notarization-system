'use client';
import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';

export interface VerifiableCredential {
  '@context': string[];
  id: string;
  type: string[];
  issuer: { id: string; name: string };
  issuanceDate: string;
  expirationDate: string;
  credentialSubject: {
    id: string;
    citizenIdHash: string;
    fullName: string;
    birthYear: number;
    isAbove18: boolean;
    nationality: string;
    residenceProvince: string;
  };
  proof: {
    type: string;
    created: string;
    verificationMethod: string;
    proofPurpose: string;
    proofValue: string;
  };
}

export interface CitizenInfo {
  citizenId: string;
  fullName: string;
  birthYear: number;
}

interface VCContextType {
  credential: VerifiableCredential | null;
  holderDid: string | null;
  accessToken: string | null;
  citizenInfo: CitizenInfo | null;
  storeCredential: (vc: VerifiableCredential, did: string, token: string, info: CitizenInfo) => void;
  clearCredential: () => void;
}

const VCContext = createContext<VCContextType>({
  credential: null, holderDid: null, accessToken: null, citizenInfo: null,
  storeCredential: () => {}, clearCredential: () => {},
});

export function VCProvider({ children }: { children: React.ReactNode }) {
  const [credential, setCredential] = useState<VerifiableCredential | null>(null);
  const [holderDid, setHolderDid] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [citizenInfo, setCitizenInfo] = useState<CitizenInfo | null>(null);
  
  useEffect(() => {
    // Load from localStorage on mount
    try {
      const stored = localStorage.getItem('bneid_vc') || localStorage.getItem('vneid_vc');
      if (stored) {
        const data = JSON.parse(stored);
        setCredential(data.credential);
        setHolderDid(data.holderDid);
        setAccessToken(data.accessToken);
        setCitizenInfo(data.citizenInfo);
      }
    } catch {}
  }, []);
  
  const storeCredential = useCallback((vc: VerifiableCredential, did: string, token: string, info: CitizenInfo) => {
    setCredential(vc);
    setHolderDid(did);
    setAccessToken(token);
    setCitizenInfo(info);
    localStorage.setItem('bneid_vc', JSON.stringify({ credential: vc, holderDid: did, accessToken: token, citizenInfo: info }));
  }, []);
  
  const clearCredential = useCallback(() => {
    setCredential(null); setHolderDid(null); setAccessToken(null); setCitizenInfo(null);
    localStorage.removeItem('bneid_vc');
    localStorage.removeItem('vneid_vc');
  }, []);
  
  return (
    <VCContext.Provider value={{ credential, holderDid, accessToken, citizenInfo, storeCredential, clearCredential }}>
      {children}
    </VCContext.Provider>
  );
}

export const useVC = () => useContext(VCContext);
