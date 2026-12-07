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
  getCase,
  listCaseProfiles,
  requestWalletChallenge,
  storeCaseAccess,
  uploadCaseDocument,
} from '@/lib/api';
import { apiMessage } from '@/lib/caseLabels';
import { AlertCircle, FileText, Loader2, Upload, Wallet } from 'lucide-react';

const MAX_SIZE = 10 * 1024 * 1024;
const CHANNEL_LABEL: Record<string, string> = { IN_PERSON: 'In person at the office', E_DIRECT: 'Electronic, at the office', E_REMOTE: 'Remote (video)' };
const addresses_dup = (list: string[]) => new Set(list).size !== list.length;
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
  const [seatsBy, setSeatsBy] = useState<Record<string, string[]>>({}); // role name -> wallet addresses of the OTHER seats
  const [assetRef, setAssetRef] = useState('');
  const [days, setDays] = useState(0);
  const [channel, setChannel] = useState('E_DIRECT');
  const [urgent, setUrgent] = useState(false);
  const [needsWitness, setNeedsWitness] = useState(false);
  const [step, setStep] = useState(1);
  const [proof, setProof] = useState<ZKProofResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const created = useRef<any>(null);
  // Amending or cancelling an issued certificate: a new case with the same parties, linked to it
  const [amend, setAmend] = useState<{ id: string; kind: 'AMEND' | 'CANCEL' } | null>(null);

  useEffect(() => {
    if (loaded && !credential) router.push('/citizen/login');
  }, [loaded, credential, router]);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const amendsId = q.get('amends');
    const kind = q.get('kind') === 'CANCEL' ? 'CANCEL' : 'AMEND';
    listCaseProfiles()
      .then(async (p) => {
        setProfiles(p);
        if (p[0]) setProfileId(p[0].id);
        if (amendsId) {
          try {
            const orig = await getCase(amendsId);
            const pr = p.find((x) => x.id === orig.profileId);
            if (!pr) return;
            setProfileId(pr.id);
            setAmend({ id: amendsId, kind });
            // everyone who signed, in the order of the roles; the first seat (me, the opener) is not an invitation
            const next: Record<string, string[]> = {};
            pr.roles.forEach((r, i) => {
              const seats = orig.parties.filter((x) => x.role === r.name).map((x) => x.address);
              next[r.name] = i === 0 ? seats.slice(1) : seats;
            });
            setSeatsBy(next);
          } catch {
            setError('The certificate to amend could not be read: open it from your own case page.');
          }
        }
      })
      .catch(() => setError('Cannot load the transaction types. Please try again later.'));
  }, []);

  const profile = profiles.find((p) => p.id === profileId);
  // Everyone except the opener (the first seat of the first role); roles with several seats get "Add another".
  // The first seat of the first role is the opener. Other seats: the rest of the first role up to its minimum, every
  // other role up to its minimum; "add another" goes up to the maximum.
  const seatsOf = (r: { name: string; min: number }, i: number) => seatsBy[r.name] ?? Array(i === 0 ? Math.max(0, r.min - 1) : r.min).fill('');
  const invited = profile ? profile.roles.flatMap((r, i) => seatsOf(r, i).map((addr, k) => ({ role: r, addr, index: i, k }))) : [];
  const lower = invited.map((s) => s.addr.toLowerCase());
  const addressesOk = invited.every((s) => isAddress(s.addr)) && !lower.includes((address || '').toLowerCase()) && new Set(lower).size === lower.length;
  const assetOk = !profile?.assetRef || !!amend || assetRef.trim().length >= 4;
  const setSeat = (roleName: string, i: number, k: number, value: string) => {
    const r = profile!.roles[i];
    const next = [...seatsOf(r, i)];
    next[k] = value.trim();
    setSeatsBy({ ...seatsBy, [roleName]: next });
  };
  const witnessSeats = profile?.witnessRole ? invited.filter((s) => s.role.name === profile.witnessRole).length : 0;
  const witnessOk = !needsWitness || witnessSeats > 0;
  const canContinue = !!profile && !!file && !!docHash && addressesOk && assetOk && witnessOk;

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
          expiresAt: days && !urgent ? new Date(Date.now() + days * 86_400_000).toISOString() : undefined,
          channel,
          urgent: urgent || undefined,
          needsWitness: needsWitness || undefined,
          assetRef: profile.assetRef && !amend ? assetRef.trim() : undefined,
          amendsCaseId: amend?.id,
          amendKind: amend?.kind,
          parties: [{ role: profile.roles[0].name, address }, ...invited.map((s) => ({ role: s.role.name, address: s.addr }))],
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
              <select value={profileId} disabled={!!amend} onChange={(e) => { const next = profiles.find((p) => p.id === e.target.value); setProfileId(e.target.value); setSeatsBy({}); setAssetRef(''); setUrgent(false); setNeedsWitness(false); setChannel(next && !next.channels.includes('E_DIRECT') ? next.channels[0] : 'E_DIRECT'); }} className="input w-full mt-1">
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

            {amend && <p className="text-sm bg-primary-bg border border-border-default rounded-lg p-3">You are asking to <strong>{amend.kind === 'CANCEL' ? 'cancel' : 'amend'}</strong> an issued certificate. Upload the {amend.kind === 'CANCEL' ? 'document that cancels it' : 'amending document'}; everyone who signed the original must join and sign.</p>}
            {profile?.assetRef && !amend && (
              <label className="block">
                <span className="text-sm text-text-secondary">{profile.assetRef.label}</span>
                <input value={assetRef} onChange={(e) => setAssetRef(e.target.value)} maxLength={40} placeholder="e.g. BD100001" className="input w-full mt-1 font-mono text-sm" />
                <span className="text-xs text-text-secondary">The registry is checked and the asset is locked while this case is open. {profile.assetRef.kind === 'ESTATE' ? 'Demo certificates: CT100001 (clear), CT200001 (court case).' : 'Demo assets: BD100001, BD100002 (clear), BD200001 (restrained), BD200002 (mortgaged).'}</span>
              </label>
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
              {invited.map((s) => (
                <label key={s.role.name + s.k} className="block">
                  <span className="text-sm">{s.role.label}{s.index === 0 || s.role.max > 1 ? ` (${s.index === 0 ? s.k + 2 : s.k + 1})` : ''}: wallet address</span>
                  <input
                    value={s.addr}
                    onChange={(e) => setSeat(s.role.name, s.index, s.k, e.target.value)}
                    placeholder="0x…"
                    className="input w-full mt-1 font-mono text-sm"
                  />
                  {s.addr && !isAddress(s.addr) && <span className="text-xs text-status-error">This is not a valid wallet address.</span>}
                </label>
              ))}
              {profile?.roles.map((r, i) => {
                const have = seatsOf(r, i).length + (i === 0 ? 1 : 0);
                return have < r.max ? (
                  <button key={r.name} type="button" onClick={() => setSeatsBy({ ...seatsBy, [r.name]: [...seatsOf(r, i), ''] })} className="btn-secondary text-sm">
                    Add another: {r.label.toLowerCase()}
                  </button>
                ) : null;
              })}
              {invited.length > 0 && addresses_dup(lower) && <p className="text-xs text-status-error">Each party needs a different wallet.</p>}
            </div>

            {profile && (
              <label className="block">
                <span className="text-sm text-text-secondary">How the notarization is conducted</span>
                <select value={channel} onChange={(e) => setChannel(e.target.value)} className="input w-full mt-1">
                  {profile.channels.map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}
                </select>
                {!profile.channels.includes('E_REMOTE') && <span className="text-xs text-text-secondary">This kind of transaction cannot be notarized remotely; the contract refuses it.</span>}
              </label>
            )}

            {profile?.witnessRole && (
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={needsWitness} onChange={(e) => setNeedsWitness(e.target.checked)} className="mt-1" />
                <span>A witness is needed (for example the person cannot read or sign). Add them above as {profile.roles.find((r) => r.name === profile.witnessRole)?.label.toLowerCase()}.
                  {needsWitness && !witnessOk && <span className="block text-status-error">Add at least one witness wallet.</span>}</span>
              </label>
            )}

            {!!profile?.urgentValidityDays && (
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} className="mt-1" />
                <span>Urgent (the person is in danger of death): the certificate is valid for {profile.urgentValidityDays} days only.</span>
              </label>
            )}

            {!urgent && (
              <label className="block">
                <span className="text-sm text-text-secondary">Valid for</span>
                <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="input w-full mt-1">
                  {VALIDITY.map((v) => <option key={v.days} value={v.days}>{v.label}</option>)}
                </select>
              </label>
            )}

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
              {profile?.assetRef && <li><span className="text-text-secondary">{profile.assetRef.label}:</span> <span className="font-mono">{assetRef.trim().toUpperCase()}</span></li>}
              {invited.map((s) => <li key={s.role.name + s.k}><span className="text-text-secondary">{s.role.label}:</span> <span className="font-mono">{s.addr}</span></li>)}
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
