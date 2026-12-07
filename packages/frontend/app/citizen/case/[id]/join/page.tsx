'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useWallet } from '@/contexts/WalletContext';
import { useVC } from '@/contexts/VCContext';
import { ZKPProofGenerator } from '@/components/ZKPProofGenerator';
import { ZKProofResult } from '@/lib/zkp';
import { getCaseInvitation, joinCase, requestWalletChallenge, storeCaseAccess } from '@/lib/api';
import { apiMessage, shortAddr } from '@/lib/caseLabels';
import { AlertCircle, Loader2, Wallet } from 'lucide-react';

type Invitation = Awaited<ReturnType<typeof getCaseInvitation>>;

/** An invited party takes their seat: sign in with BNeID, connect the invited wallet, prove age, join. */
export default function JoinCase() {
  const { id } = useParams() as { id: string };
  const router = useRouter();
  const { address, signer, connect, connectDemoWallet, isConnecting, demoWalletEnabled } = useWallet();
  const { credential, clearCredential, loaded } = useVC();
  const [inv, setInv] = useState<Invitation | null>(null);
  const [missing, setMissing] = useState(false);
  const [proof, setProof] = useState<ZKProofResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getCaseInvitation(id).then(setInv).catch(() => setMissing(true));
  }, [id]);

  const seat = inv?.seats.find((s) => s.address.toLowerCase() === address?.toLowerCase());
  const readyToProve = !!inv && !!address && seat?.status === 'INVITED' && inv.state === 'INITIATED';

  const submit = async () => {
    if (!address || !signer || !credential || !proof || !inv) return;
    setBusy(true);
    setError('');
    try {
      const citizenDid = credential.credentialSubject?.id;
      const ch = await requestWalletChallenge({ citizenAddress: address, citizenDid, docHash: inv.docHash, documentType: inv.profileId });
      const { domain, types, message } = ch.typedData;
      const walletSignature = await signer.signTypedData(domain, types, message);
      const joined = await joinCase(id, {
        citizenAddress: address,
        citizenDid,
        zkpProof: { proof: proof.proof, publicSignals: proof.publicSignals },
        vc: credential,
        nonce: ch.nonce,
        walletSignature,
      });
      const me = joined.parties.find((p) => p.address.toLowerCase() === address.toLowerCase())!;
      storeCaseAccess(id, { token: joined.citizenToken, roomId: me.videoRoomId });
      router.push(`/citizen/case/${id}`);
    } catch (err: any) {
      if (/Invalid Verifiable Credential|Untrusted issuer/i.test(String(err?.response?.data?.message))) {
        clearCredential();
        router.push('/citizen/login');
        return;
      }
      setError(apiMessage(err, 'We could not add you to the case right now. Please try again later.'));
    } finally {
      setBusy(false);
    }
  };

  if (missing) return <div className="flex-1 container mx-auto px-4 py-12 max-w-xl">This invitation does not exist. Please check the link you were given.</div>;
  if (!inv || !loaded) return <div className="flex-1 container mx-auto px-4 py-12 max-w-xl"><Loader2 className="w-5 h-5 animate-spin" /></div>;

  return (
    <div className="flex-1 container mx-auto px-4 py-10 max-w-xl">
      <h1 className="text-3xl font-bold mb-2">You are invited to a notarization</h1>
      <p className="text-text-secondary mb-6">
        {inv.profileName.replace(/_/g, ' ').toLowerCase()} · {inv.docName || 'document'}. Take your seat with your own wallet: nobody can sign or join in your place.
      </p>

      <div className="glass-card rounded-xl p-6 space-y-5">
        <ul className="text-sm space-y-1">
          {inv.seats.map((s) => (
            <li key={s.position} className="flex justify-between">
              <span>{s.role.replace(/_/g, ' ').toLowerCase()} <span className="font-mono text-xs text-text-secondary">{shortAddr(s.address)}</span></span>
              <span className={s.status === 'JOINED' ? 'text-status-success' : 'text-text-secondary'}>{s.status === 'JOINED' ? 'joined' : 'waiting'}</span>
            </li>
          ))}
        </ul>

        {!credential ? (
          <div className="text-sm">
            <p className="mb-3">Sign in with BNeID first, then open this link again.</p>
            <Link href="/citizen/login" className="btn-primary inline-block">Sign in with BNeID</Link>
          </div>
        ) : !address ? (
          <div className="border border-border-default rounded-lg p-5">
            <div className="flex items-start gap-3 mb-4">
              <Wallet className="w-5 h-5 text-accent-primary mt-0.5 shrink-0" />
              <p className="text-sm">Connect the wallet you were invited with.{demoWalletEnabled ? ' For the demo, choose the demo wallet.' : ''}</p>
            </div>
            <div className="flex gap-3">
              <button onClick={connect} disabled={isConnecting} className="btn-primary flex-1">Connect MetaMask</button>
              {demoWalletEnabled && <button onClick={connectDemoWallet} disabled={isConnecting} className="btn-secondary flex-1">Use demo wallet</button>}
            </div>
          </div>
        ) : !seat ? (
          <p role="alert" className="text-sm text-status-error">The wallet {shortAddr(address)} is not invited to this case. Connect the wallet you were invited with.</p>
        ) : seat.status === 'JOINED' ? (
          <p className="text-sm">This seat has been taken already. <Link href={`/citizen/case/${id}`} className="underline">Open the case</Link></p>
        ) : inv.state !== 'INITIATED' ? (
          <p className="text-sm">This case is no longer accepting parties.</p>
        ) : !proof ? (
          readyToProve && <ZKPProofGenerator holderAddress={address} onProofGenerated={setProof} />
        ) : (
          <>
            {error && (
              <div role="alert" className="flex items-start gap-2 p-3 rounded-lg border border-status-error/40 bg-status-error/10 text-status-error text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /><span>{error}</span>
              </div>
            )}
            <button onClick={submit} disabled={busy} className="btn-primary w-full py-3.5">
              {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> Joining…</> : 'Sign and take my seat'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
