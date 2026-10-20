'use client';
import { useState } from 'react';
import { Search, Hash, QrCode, FileText, ChevronDown } from 'lucide-react';
import { VerificationResult } from '@/components/VerificationResult';

export default function VerifyPortal() {
  const [searchMode, setSearchMode] = useState<'token' | 'hash'>('token');
  const [searchValue, setSearchValue] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchValue.trim()) return;
    
    setIsVerifying(true);
    setHasSearched(true);
    setResult(null);
    
    try {
      // Mock API call to backend/blockchain
      await new Promise(r => setTimeout(r, 1500));
      
      // Fake logic: if it starts with 0x and we are searching by hash, it's valid
      // If it's a number and we search by token, it's valid
      const isValid = 
        (searchMode === 'hash' && searchValue.startsWith('0x')) ||
        (searchMode === 'token' && !isNaN(Number(searchValue)));
        
      if (isValid) {
        setResult({
          valid: true,
          data: {
            tokenId: searchMode === 'token' ? searchValue : '1024',
            docHash: searchMode === 'hash' ? searchValue : '0x3a4b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b',
            citizenDid: 'did:citizen:001090123456',
            notaryDid: 'did:notary:vnpt_ca_01',
            documentType: 'Property Deed',
            timestamp: Math.floor(Date.now() / 1000) - 86400, // 1 day ago
            blockNumber: 18492014,
            ipfsCid: 'QmXyZ123...'
          }
        });
      } else {
        setResult({ valid: false, data: {} });
      }
    } catch (err) {
      setResult({ valid: false, data: {} });
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="flex-1 container mx-auto px-4 py-12 flex flex-col items-center">
      <div className="w-full max-w-3xl text-center mb-10">
        <h1 className="text-4xl font-bold mb-4">Verify Notarization</h1>
        <p className="text-xl text-text-secondary">
          Instantly verify the authenticity of a digital document using cryptographic proofs on the blockchain.
        </p>
      </div>

      <div className="w-full max-w-3xl glass-card rounded-2xl p-6 md:p-8 border border-border-default shadow-[0_8px_30px_rgb(0,0,0,0.12)]">
        {/* Search Mode Tabs */}
        <div className="flex p-1 bg-primary-bg rounded-xl mb-6 max-w-md mx-auto border border-border-default">
          <button 
            onClick={() => { setSearchMode('token'); setSearchValue(''); setResult(null); setHasSearched(false); }}
            className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-2 ${
              searchMode === 'token' ? 'bg-primary-card text-text-primary shadow-sm border border-border-default' : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Hash className="w-4 h-4" /> SBT Token ID
          </button>
          <button 
            onClick={() => { setSearchMode('hash'); setSearchValue(''); setResult(null); setHasSearched(false); }}
            className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-2 ${
              searchMode === 'hash' ? 'bg-primary-card text-text-primary shadow-sm border border-border-default' : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <FileText className="w-4 h-4" /> Document Hash
          </button>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleVerify} className="relative mb-8">
          <input 
            type="text" 
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder={searchMode === 'token' ? "Enter Soulbound Token ID (e.g. 1024)" : "Enter SHA-256 Document Hash (0x...)"}
            className="w-full bg-primary-bg border-2 border-border-default focus:border-accent-primary rounded-xl pl-6 pr-32 py-5 text-lg transition-all focus:outline-none focus:ring-4 focus:ring-accent-primary/20 text-text-primary font-mono"
            required
          />
          <button 
            type="submit"
            disabled={isVerifying || !searchValue.trim()}
            className="absolute right-2 top-2 bottom-2 bg-gradient-to-r from-accent-primary to-accent-secondary hover:from-blue-500 hover:to-violet-500 text-white font-medium px-6 rounded-lg transition-all disabled:opacity-50 flex items-center gap-2"
          >
            {isVerifying ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <Search className="w-5 h-5" />
                <span className="hidden sm:inline">Verify</span>
              </>
            )}
          </button>
        </form>

        {/* Results */}
        {hasSearched && !isVerifying && result && (
          <VerificationResult isValid={result.valid} data={result.data} />
        )}

        {/* How it works info */}
        {!hasSearched && (
          <div className="mt-12 bg-primary-bg rounded-xl border border-border-default overflow-hidden">
            <div className="p-4 bg-primary-card border-b border-border-default flex items-center gap-3">
              <QrCode className="w-5 h-5 text-accent-primary" />
              <h3 className="font-bold">How Verification Works</h3>
            </div>
            <div className="p-6 grid md:grid-cols-3 gap-6">
              <div className="space-y-2">
                <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center font-bold text-sm mb-3">1</div>
                <h4 className="font-medium text-white text-sm">Cryptographic Hash</h4>
                <p className="text-xs text-text-secondary leading-relaxed">
                  Documents are never stored on the blockchain. Only a SHA-256 cryptographic hash representing the exact contents is recorded.
                </p>
              </div>
              <div className="space-y-2">
                <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center font-bold text-sm mb-3">2</div>
                <h4 className="font-medium text-white text-sm">Zero-Knowledge Proof</h4>
                <p className="text-xs text-text-secondary leading-relaxed">
                  The citizen's identity is verified using ZKP, proving they met criteria (e.g. age ≥ 18) without revealing their personal data.
                </p>
              </div>
              <div className="space-y-2">
                <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center font-bold text-sm mb-3">3</div>
                <h4 className="font-medium text-white text-sm">Soulbound Token</h4>
                <p className="text-xs text-text-secondary leading-relaxed">
                  The notarization is minted as an ERC-5192 Soulbound Token that cannot be transferred, ensuring permanent attribution.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
