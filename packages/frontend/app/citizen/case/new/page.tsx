'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { isAddress } from 'ethers';
import { useWallet } from '@/contexts/WalletContext';
import { useVC } from '@/contexts/VCContext';
import { StepIndicator } from '@/components/StepIndicator';
import { ZKPProofGenerator } from '@/components/ZKPProofGenerator';
import { ZKProofResult, computeDocumentHash } from '@/lib/zkp';
import {
  CaseProfileInfo,
  createCase,
  listCaseProfiles,
  requestWalletChallenge,
  storeCaseAccess,
  uploadCaseDocument,
} from '@/lib/api';
import { apiMessage } from '@/lib/caseLabels';
import { AlertCircle, FileText, Loader2, Upload, Wallet } from 'lucide-react';

const MAX_SIZE = 10 * 1024 * 1024;
const VALIDITY = [
  { label: 'No end date', days: 0 },
  { label: '30 days', days: 30 },
  { label: '1 year', days: 365 },
  { label: '5 years', days: 365 * 5 },
];

/**
 * Open a multi-party notarization. The person opening it is the FIRST party (here: the principal of a power of
 * attorney); the others are invited by wallet address and join with their own age proof.
 */
export default function NewCase() {
  const router = useRouter();
  const { address, signer, connect, connectDemoWallet, isConnecting, demoWalletEnabled } = useWallet();
  const { credential, clearCredential, loaded } = useVC();

  const [profiles, setProfiles] = useState<CaseProfileInfo[]>([]);
  const [profileId, setProfileId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [docHash, setDocHash] = useState('');
  const [others, setOthers] = useState<Record<string, string>>({}); // role name -> wallet address
  const [days, setDays] = useState(0);
  const [step, setStep] = useState(1);
  const [proof, setProof] = useState<ZKProofResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const created = useRef<any>(null);

  useEffect(() => {
    if (loaded && !credential) router.push('/citizen/login');
  }, [loaded, credential, router]);
  useEffect(() => {
    listCaseProfiles()
      .then((p) => {
        setProfiles(p);
        if (p[0]) setProfileId(p[0].id);
      })
      .catch(() => setError('Cannot load the transaction types. Please try again later.'));
  }, []);

  const profile = profiles.find((p) => p.id === profileId);
  // Everyone except the opener (the first role's first seat). Roles with several seats are not offered here.
  const invited = profile ? profile.roles.slice(1) : [];
  const addressesOk = invited.every((r) => isAddress(others[r.name] || '')) && !invited.some((r) => (others[r.name] || '').toLowerCase() === address?.toLowerCase());
  const canContinue = !!profile && !!file && !!docHash && addressesOk;

  const pick = async (f: File) => {
    setError('');
    if (f.size > MAX_SIZE) return setError('The file is too large. Please choose a file under 10 MB.');
    setFile(f);
    setDocHash('');
    try {
      setDocHash(await computeDocumentHash(f));
    } catch {
      setFile(null);
      setError('This file could not be read. Please try another file.');
    }
  };

  const submit = async () => {
    if (!address || !signer || !credential || !proof || !profile || !file) return;
    setBusy(true);
    setError('');
    let uploading = false;
    try {
      if (!created.current) {
        const citizenDid = credential.credentialSubject?.id;
        // 1. wallet challenge: wallet + DID + document + transaction type, single use
        const ch = await requestWalletChallenge({ citizenAddress: address, citizenDid, docHash, documentType: profile.id });
        const { domain, types, message } = ch.typedData;
        const walletSignature = await signer.signTypedData(domain, types, message);
        // 2. the case: the first party is me, then the invited ones in role order
        created.current = await createCase({
          profileId: profile.id,
          docHash,
          docName: file.name,
          expiresAt: days ? new Date(Date.now() + days * 86_400_000).toISOString() : undefined,
          parties: [{ role: profile.roles[0].name, address }, ...invited.map((r) => ({ role: r.name, address: others[r.name] }))],
          citizenDid,
          zkpProof: { proof: proof.proof, publicSignals: proof.publicSignals },
          vc: credential,
          nonce: ch.nonce,
          walletSignature,
        });
        const me = created.current.parties.find((p: any) => p.position === 0);
        storeCaseAccess(created.current.id, { token: created.current.citizenToken, roomId: me.videoRoomId });
      }
      // 3. the document itself (the server checks it is the file that was hashed)
      uploading = true;
      await uploadCaseDocument(created.current.id, file, created.current.citizenToken);
      router.push(`/citizen/case/${created.current.id}`);
    } catch (err: any) {
      if (uploading && created.current) setError('The case was created but the document could not be uploaded. Press the button again to retry.');
      else if (/Invalid Verifiable Credential|Untrusted issuer/i.test(String(err?.response?.data?.message))) {
        clearCredential();
        router.push('/citizen/login');
        return;
      } else setError(apiMessage(err, 'We could not open the case right now. Please try again later.'));
    } finally {
      setBusy(false);
    }
  };

  const walletPanel = (
    <div className="border border-border-default rounded-lg p-5">
      <div className="flex items-start gap-3 mb-4">
        <Wallet className="w-5 h-5 text-accent-primary mt-0.5 shrink-0" />
        <div>
          <p className="font-semibold">Connect a wallet first</p>
          <p className="text-sm text-text-secondary mt-1">
            Your age proof is tied to your wallet, and you will sign the document with it.{demoWalletEnabled ? ' For the demo, choose the demo wallet.' : ''}
          </p>
        </div>
      </div>
      <div className="flex flex-col sm:flex-row gap-3">
        <button onClick={connect} disabled={isConnecting} className="btn-primary flex-1">{isConnecting ? 'Connecting…' : 'Connect MetaMask'}</button>
        {demoWalletEnabled && <button onClick={connectDemoWallet} disabled={isConnecting} className="btn-secondary flex-1">Use demo wallet</button>}
      </div>
    </div>
  );

  return (
    <div className="flex-1 container mx-auto px-4 py-10 max-w-2xl">
      <h1 className="text-3xl font-bold mb-2 text-center">Open a notarization with several parties</h1>
      <p className="text-text-secondary text-center mb-8">You open it as the first party; the others are invited and join with their own wallet.</p>
      <StepIndicator steps={[{ id: 1, label: 'Document and parties' }, { id: 2, label: 'Confirm age' }, { id: 3, label: 'Open the case' }]} currentStep={step} />

      <div className="mt-10 glass-card rounded-xl p-6 space-y-5">
        {step === 1 && (
          <>
            <label className="block">
              <span className="text-sm text-text-secondary">Type of transaction</span>
              <select value={profileId} onChange={(e) => setProfileId(e.target.value)} className="input w-full mt-1">
                {profiles.map((p) => <option key={p.id} value={p.id}>{p.id} · {p.name.replace(/_/g, ' ').toLowerCase()}</option>)}
              </select>
            </label>
            {profile && (
              <div className="text-sm bg-primary-bg border border-border-default rounded-lg p-4 space-y-1">
                <p>{profile.description}</p>
                <p className="text-text-secondary">Signing: {profile.signing === 'SEQUENTIAL' ? 'in order, ' + profile.roles.map((r) => r.label).join(' then ') : 'in any order'}.</p>
                <p className="text-text-secondary">Legal basis: {profile.legalBasis.join('; ')}</p>
              </div>
            )}

            <div>
              <span className="text-sm text-text-secondary">Document</span>
              <label className="mt-1 flex items-center gap-3 border border-dashed border-border-default rounded-lg p-4 cursor-pointer hover:border-accent-primary">
                {file ? <FileText className="w-5 h-5 text-accent-primary" /> : <Upload className="w-5 h-5 text-text-secondary" />}
                <span className="text-sm truncate">{file ? file.name : 'Choose the document (PDF or image, up to 10 MB)'}</span>
                <input type="file" className="hidden" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
              </label>
              {file && <p className="text-xs font-mono text-text-secondary mt-1 break-all">{docHash ? `SHA-256 ${docHash}` : 'Computing fingerprint…'}</p>}
            </div>

            <div className="space-y-3">
              <p className="text-sm text-text-secondary">Parties</p>
              {profile && (
                <p className="text-sm bg-primary-bg border border-border-default rounded-lg p-3">
                  <strong>{profile.roles[0].label}</strong>: you ({address ? address.slice(0, 10) + '…' : 'connect your wallet in the next step'})
                </p>
              )}
              {invited.map((r) => (
                <label key={r.name} className="block">
                  <span className="text-sm">{r.label}: wallet address</span>
                  <input
                    value={others[r.name] || ''}
                    onChange={(e) => setOthers({ ...others, [r.name]: e.target.value.trim() })}
                    placeholder="0x…"
                    className="input w-full mt-1 font-mono text-sm"
                  />
                  {others[r.name] && !isAddress(others[r.name]) && <span className="text-xs text-status-error">This is not a valid wallet address.</span>}
                </label>
              ))}
            </div>

            <label className="block">
              <span className="text-sm text-text-secondary">Valid for</span>
              <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="input w-full mt-1">
                {VALIDITY.map((v) => <option key={v.days} value={v.days}>{v.label}</option>)}
              </select>
            </label>

            {error && <p role="alert" className="text-sm text-status-error">{error}</p>}
            <button disabled={!canContinue} onClick={() => setStep(2)} className="btn-primary w-full py-3">Continue</button>
          </>
        )}

        {step === 2 && (address ? <ZKPProofGenerator holderAddress={address} onProofGenerated={(p) => { setProof(p); setTimeout(() => setStep(3), 800); }} /> : walletPanel)}

        {step === 3 && (
          <>
            <h2 className="text-xl font-bold">Review and open the case</h2>
            <ul className="text-sm space-y-2">
              <li><span className="text-text-secondary">Type:</span> {profile?.id}</li>
              <li><span className="text-text-secondary">Document:</span> {file?.name}</li>
              <li><span className="text-text-secondary">Your wallet:</span> <span className="font-mono">{address}</span></li>
              {invited.map((r) => <li key={r.name}><span className="text-text-secondary">{r.label}:</span> <span className="font-mono">{others[r.name]}</span></li>)}
            </ul>
            {!address ? walletPanel : (
              <>
                {error && (
                  <div role="alert" className="flex items-start gap-2 p-3 rounded-lg border border-status-error/40 bg-status-error/10 text-status-error text-sm">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
                <button onClick={submit} disabled={busy} className="btn-primary w-full py-3.5 text-base">
                  {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> Opening…</> : 'Sign and open the case'}
                </button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
