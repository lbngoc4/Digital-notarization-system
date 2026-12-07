'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useVC } from '@/contexts/VCContext';
import { VCWallet } from '@/components/VCWallet';
import { ArrowRight, LogOut, Lock } from 'lucide-react';
import Link from 'next/link';

export default function CitizenWallet() {
  const router = useRouter();
  const { credential, clearCredential, loaded } = useVC();

  useEffect(() => {
    if (loaded && !credential) {
      router.push('/citizen/login');
    }
  }, [loaded, credential, router]);

  if (!credential) return null;

  return (
    <div className="flex-1 container mx-auto px-4 py-12 flex flex-col items-center">
      <div className="w-full max-w-md">
        <div className="mb-6">
          <h1 className="text-3xl font-bold mb-2">Welcome, {credential.credentialSubject.fullName}</h1>
          <p className="text-text-secondary">
            Your identity has been verified. You can now start the notarization process.
          </p>
        </div>

        <VCWallet />

        <div className="mt-6 space-y-3">
          <Link href="/citizen/request" className="btn-primary w-full py-3.5 text-base">
            Start notarization <ArrowRight className="w-5 h-5" />
          </Link>
          <Link href="/citizen/case/new" className="btn-secondary w-full py-3">
            Notarization with several parties (power of attorney)
          </Link>
          <button onClick={clearCredential} className="btn-secondary w-full py-3">
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>

        <div className="mt-8 p-4 bg-primary-card border border-border-default rounded-xl flex items-start gap-3 text-sm text-text-secondary">
          <Lock className="w-5 h-5 shrink-0 mt-0.5 text-accent-primary" />
          <p>
            <strong className="text-text-primary">Your information is protected.</strong>{' '}
            This profile is stored on your device and is only used to verify your identity when you submit a request.
            Your birth date and ID number are not written to the public record; only a confirmation that you are over 18 is.
          </p>
        </div>
      </div>
    </div>
  );
}
