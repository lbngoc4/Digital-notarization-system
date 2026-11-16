'use client';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useWallet } from '@/contexts/WalletContext';
import { useVC } from '@/contexts/VCContext';
import { StepIndicator } from '@/components/StepIndicator';
import { DocumentUploader } from '@/components/DocumentUploader';
import { ZKPProofGenerator } from '@/components/ZKPProofGenerator';
import { ZKProofResult } from '@/lib/zkp';
import { initiateNotarization, requestWalletChallenge, storeCitizenToken, uploadRequestDocument } from '@/lib/api';
import { Wallet, Copy, CheckCircle2, AlertCircle, Loader2, FileText, BadgeCheck } from 'lucide-react';

export default function RequestNotarization() {
  const router = useRouter();
  const { address, signer, connect, connectDemoWallet, isConnecting, isDemoWallet, demoWalletEnabled } = useWallet();
  const { credential, clearCredential, loaded } = useVC();

  const [currentStep, setCurrentStep] = useState(1);
  const [documentData, setDocumentData] = useState<{ file: File; docHash: string; documentType: string } | null>(null);
  const [proofData, setProofData] = useState<ZKProofResult | null>(null);
  const [roomId, setRoomId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  // Kept so a failed document upload can be retried without creating (and signing) a second request
  const createdRef = useRef<any>(null);

  useEffect(() => {
    if (loaded && !credential) {
      router.push('/citizen/login');
    }
  }, [loaded, credential, router]);

  const steps = [
    { id: 1, label: 'Upload document' },
    { id: 2, label: 'Confirm age' },
    { id: 3, label: 'Send request' },
  ];

  const handleUploadSuccess = (data: any) => {
    setDocumentData(data);
    setCurrentStep(2);
  };

  const handleProofGenerated = (proof: ZKProofResult) => {
    setProofData(proof);
    setTimeout(() => setCurrentStep(3), 1000); // let the user see the success state
  };

  const handleSubmit = async () => {
    if (!address) return;
    if (!credential || !proofData || !documentData) {
      setError('Some required information is missing. Please start again from the first step.');
      return;
    }

    setIsSubmitting(true);
    setError('');
    let uploading = false;
    try {
      if (!createdRef.current) {
        if (!signer) throw new Error('NO_SIGNER');
        const citizenDid = credential.credentialSubject?.id;
        const fields = {
          citizenAddress: address,
          citizenDid,
          docHash: documentData.docHash,
          documentType: documentData.documentType,
        };

        // 1. Prove control of the wallet: sign a single-use challenge that names the wallet, the DID and the document
        const challenge = await requestWalletChallenge(fields);
        const { domain, types, message } = challenge.typedData;
        const walletSignature = await signer.signTypedData(domain, types, message);

        // 2. Send the request. The server verifies the signature, the credential and the age proof,
        //    chooses the video room code itself, and returns the citizen's access token for it.
        const made = await initiateNotarization({
          ...fields,
          docName: documentData.file.name,
          zkpProof: { proof: proofData.proof, publicSignals: proofData.publicSignals },
          vc: credential,
          nonce: challenge.nonce,
          walletSignature,
        });
        createdRef.current = made;
        storeCitizenToken(made.videoRoomId, made.citizenToken);
      }
      const created = createdRef.current!;

      // 3. Send the document itself. The server checks it is exactly the file that was hashed, then stores it encrypted.
      uploading = true;
      await uploadRequestDocument(created.id, documentData.file, created.citizenToken);

      setRoomId(created.videoRoomId);
      setCurrentStep(4);
    } catch (err: any) {
      if (uploading && createdRef.current) {
        // The request exists already: pressing the button again only retries the upload
        setError('Your request was created, but the document could not be uploaded. Please press the button again to retry.');
        console.error(err?.response?.data?.message || err);
      } else if (err?.response?.status === 409) {
        setError('This document already has an active notarization request.');
      } else if (err?.code === 'ACTION_REJECTED' || err?.code === 4001) {
        setError('You declined to sign. Signing with your wallet is required to send the request.');
      } else if (!err?.response) {
        setError('Cannot reach the server. Please check your connection and try again.');
      } else {
        const raw = err.response.data?.message;
        const msg: string = Array.isArray(raw) ? raw.join(', ') : raw || '';
        if (/Invalid Verifiable Credential|Untrusted issuer/i.test(msg)) {
          // The stored credential is stale (issuer key changed or it expired): ask the user to sign in again
          clearCredential();
          router.push('/citizen/login');
          return;
        }
        setError('We could not accept your request right now. Please try again later.');
        console.error(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyRoomId = () => {
    navigator.clipboard?.writeText(roomId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // The age proof is bound to the wallet, so the wallet must be connected before the proof is created
  const walletPanel = (
    <div className="border border-border-default rounded-lg p-5">
      <div className="flex items-start gap-3 mb-4">
        <Wallet className="w-5 h-5 text-accent-primary mt-0.5 shrink-0" />
        <div>
          <p className="font-semibold">Connect a wallet first</p>
          <p className="text-sm text-text-secondary mt-1">
            Your age proof is tied to your wallet, and your notarization certificate will be sent to it. {demoWalletEnabled ? ' If you are just trying the demo, choose the demo wallet.' : ''}
          </p>
        </div>
      </div>
      <div className="flex flex-col sm:flex-row gap-3">
        <button onClick={connect} disabled={isConnecting} className="btn-primary flex-1">
          {isConnecting ? 'Connecting…' : 'Connect MetaMask'}
        </button>
        {demoWalletEnabled && (
          <button onClick={connectDemoWallet} disabled={isConnecting} className="btn-secondary flex-1">
            Use demo wallet
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex-1 container mx-auto px-4 py-10 max-w-2xl">
      <h1 className="text-3xl font-bold mb-2 text-center">Notarization request</h1>
      <p className="text-text-secondary text-center mb-8">Complete 3 short steps to send your document to a notary.</p>

      {currentStep <= 3 && <StepIndicator steps={steps} currentStep={currentStep} />}

      <div className="mt-10">
        {currentStep === 1 && <DocumentUploader onUploadSuccess={handleUploadSuccess} />}

        {currentStep === 2 && (
          address ? (
            <ZKPProofGenerator holderAddress={address} onProofGenerated={handleProofGenerated} />
          ) : (
            <div className="glass-card rounded-xl p-6">{walletPanel}</div>
          )
        )}

        {currentStep === 3 && (
          <div className="glass-card rounded-xl p-6">
            <h2 className="text-xl font-bold mb-5">Review and send your request</h2>

            <div className="space-y-3 mb-6">
              <div className="bg-primary-bg rounded-lg p-4 border border-border-default flex items-center gap-3">
                <FileText className="w-5 h-5 text-accent-primary shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs text-text-secondary">Document to notarize</p>
                  <p className="font-medium truncate">{documentData?.documentType} · {documentData?.file.name}</p>
                </div>
              </div>
              <div className="bg-primary-bg rounded-lg p-4 border border-border-default flex items-center gap-3">
                <BadgeCheck className="w-5 h-5 text-status-success shrink-0" />
                <div>
                  <p className="text-xs text-text-secondary">Age</p>
                  <p className="font-medium">Confirmed: over 18</p>
                </div>
              </div>
            </div>

            {!address ? (
              walletPanel
            ) : (
              <div className="space-y-4">
                <div className="p-3 bg-primary-bg rounded-lg border border-border-default text-sm flex flex-wrap items-center justify-between gap-2">
                  <span className="text-text-secondary">{isDemoWallet ? 'Demo wallet in use' : 'Wallet in use'}</span>
                  <span className="font-mono text-xs">{address}</span>
                </div>

                {error && (
                  <div role="alert" className="flex items-start gap-2 p-3 rounded-lg border border-status-error/40 bg-status-error/10 text-status-error text-sm">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button onClick={handleSubmit} disabled={isSubmitting} className="btn-primary w-full py-3.5 text-base">
                  {isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Sending request…</> : 'Send notarization request'}
                </button>
              </div>
            )}
          </div>
        )}

        {currentStep === 4 && (
          <div className="glass-card rounded-xl p-8 text-center">
            <div className="w-16 h-16 bg-status-success/10 rounded-full flex items-center justify-center mx-auto mb-5">
              <CheckCircle2 className="w-9 h-9 text-status-success" />
            </div>
            <h2 className="text-2xl font-bold mb-2">Request sent successfully</h2>
            <p className="text-text-secondary mb-7">
              A notary will pick up your request. Go to the video waiting room to work with the notary as soon as they are ready.
            </p>

            <div className="bg-primary-bg border border-border-default rounded-lg p-5 mb-7 max-w-xs mx-auto">
              <p className="text-sm text-text-secondary mb-1">Notarization room code</p>
              <div className="text-3xl font-mono font-bold tracking-widest text-accent-primary mb-3">{roomId}</div>
              <button onClick={copyRoomId} className="btn-secondary w-full text-sm py-2">
                {copied ? <CheckCircle2 className="w-4 h-4 text-status-success" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied' : 'Copy room code'}
              </button>
            </div>

            <button onClick={() => router.push(`/citizen/room/${roomId}`)} className="btn-primary px-8 py-3.5 text-base">
              Go to video waiting room
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
