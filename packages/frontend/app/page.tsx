'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Video, Award, Search, ArrowRight, LogIn, FileUp } from 'lucide-react';

const STEPS = [
  { icon: LogIn, title: 'Sign in', text: 'Use your BNeID digital identity account.' },
  { icon: FileUp, title: 'Send your document', text: 'Upload the document to notarize and confirm you are over 18.' },
  { icon: Video, title: 'Meet a notary', text: 'Work with the notary on a video call, from home.' },
  { icon: Award, title: 'Get your certificate', text: 'Receive an electronic notarization certificate you can look up at any time.' },
];

const BENEFITS = [
  { icon: ShieldCheck, title: 'Your personal data stays private', text: 'Your birth date and ID number are not written to the public record; only a confirmation that you are over 18 is.' },
  { icon: Video, title: 'No trip to the office', text: 'The whole session with the notary happens over video.' },
  { icon: Award, title: 'Certificates cannot be altered', text: 'The result is stored securely and nobody can change it afterwards.' },
];

export default function Home() {
  const router = useRouter();
  const [query, setQuery] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/verify?q=${encodeURIComponent(q)}` : '/verify');
  };

  return (
    <div className="flex-1 flex flex-col">
      {/* Hero */}
      <section className="bg-primary-card border-b border-border-default">
        <div className="container mx-auto px-4 sm:px-6 py-16 md:py-24 max-w-3xl text-center">
          <h1 className="text-4xl md:text-5xl font-bold text-text-primary leading-tight mb-5">
            Online notarization,<br />
            <span className="text-accent-primary">fast and secure</span>
          </h1>
          <p className="text-lg text-text-secondary mb-9 max-w-2xl mx-auto">
            Upload your document, meet a notary by video and receive an electronic certificate,
            without visiting a notary office.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/citizen/login" className="btn-primary text-base px-7 py-3 w-full sm:w-auto">
              Start notarization <ArrowRight className="w-5 h-5" />
            </Link>
            <Link href="/verify" className="btn-secondary text-base px-7 py-3 w-full sm:w-auto">
              Verify a certificate
            </Link>
          </div>
          <p className="mt-6 text-sm text-text-secondary">
            Are you a notary?{' '}
            <Link href="/notary/dashboard" className="text-accent-primary font-medium hover:underline">
              Go to your workspace
            </Link>
          </p>
        </div>
      </section>

      {/* How it works */}
      <section className="container mx-auto px-4 sm:px-6 py-16">
        <h2 className="text-2xl font-bold text-center mb-10">How it works</h2>
        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="glass-card rounded-xl p-6">
              <div className="flex items-center gap-3 mb-3">
                <span className="w-8 h-8 rounded-full bg-accent-primary/10 text-accent-primary font-bold text-sm flex items-center justify-center">
                  {i + 1}
                </span>
                <Icon className="w-5 h-5 text-text-secondary" />
              </div>
              <h3 className="font-semibold mb-1">{title}</h3>
              <p className="text-sm text-text-secondary leading-relaxed">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Benefits */}
      <section className="bg-primary-card border-y border-border-default">
        <div className="container mx-auto px-4 sm:px-6 py-16">
          <h2 className="text-2xl font-bold text-center mb-10">Why use this service</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            {BENEFITS.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex gap-4">
                <div className="w-11 h-11 shrink-0 rounded-lg bg-accent-primary/10 text-accent-primary flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold mb-1">{title}</h3>
                  <p className="text-sm text-text-secondary leading-relaxed">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Lookup */}
      <section className="container mx-auto px-4 sm:px-6 py-16 max-w-2xl">
        <div className="glass-card rounded-xl p-8 text-center">
          <h2 className="text-xl font-bold mb-2">Look up a notarization certificate</h2>
          <p className="text-text-secondary mb-6 text-sm">
            Enter a certificate number or a document code to check whether a document has been notarized.
          </p>
          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. CC-2026-000001 or 0x3a4b…"
              className="input flex-1"
              aria-label="Certificate number or document code"
            />
            <button type="submit" className="btn-primary">
              <Search className="w-4 h-4" /> Look up
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
