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
    fullName: string;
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

export interface ZkAttestation {
  birthYear: string;
  citizenId: string;
  didHash: string;
  signature: { R8x: string; R8y: string; S: string };
  issuerPublicKey: { x: string; y: string };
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
  /** Issuer-signed attestation used as the private input of the age proof */
  zkAttestation: ZkAttestation | null;
  /** false until the stored credential has been read from localStorage (avoids a false "not logged in") */
  loaded: boolean;
  storeCredential: (vc: VerifiableCredential, did: string, token: string, info: CitizenInfo, zk: ZkAttestation | null) => void;
  clearCredential: () => void;
}

const VCContext = createContext<VCContextType>({
  credential: null, holderDid: null, accessToken: null, citizenInfo: null, zkAttestation: null, loaded: false,
  storeCredential: () => {}, clearCredential: () => {},
});

export function VCProvider({ children }: { children: React.ReactNode }) {
  const [credential, setCredential] = useState<VerifiableCredential | null>(null);
  const [holderDid, setHolderDid] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [citizenInfo, setCitizenInfo] = useState<CitizenInfo | null>(null);
  const [zkAttestation, setZkAttestation] = useState<ZkAttestation | null>(null);
  const [loaded, setLoaded] = useState(false);
  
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
        setZkAttestation(data.zkAttestation ?? null);
      }
    } catch {}
    setLoaded(true);
  }, []);
  
  const storeCredential = useCallback((vc: VerifiableCredential, did: string, token: string, info: CitizenInfo, zk: ZkAttestation | null) => {
    setCredential(vc);
    setHolderDid(did);
    setAccessToken(token);
    setCitizenInfo(info);
    setZkAttestation(zk);
    localStorage.setItem('bneid_vc', JSON.stringify({ credential: vc, holderDid: did, accessToken: token, citizenInfo: info, zkAttestation: zk }));
  }, []);
  
  const clearCredential = useCallback(() => {
    setCredential(null); setHolderDid(null); setAccessToken(null); setCitizenInfo(null); setZkAttestation(null);
    localStorage.removeItem('bneid_vc');
    localStorage.removeItem('vneid_vc');
  }, []);
  
  return (
    <VCContext.Provider value={{ credential, holderDid, accessToken, citizenInfo, zkAttestation, loaded, storeCredential, clearCredential }}>
      {children}
    </VCContext.Provider>
  );
}

export const useVC = () => useContext(VCContext);
