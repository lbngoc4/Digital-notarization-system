'use client';
import { motion } from 'framer-motion';
import { Award, Download, ExternalLink, ShieldCheck } from 'lucide-react';

interface SBTCertificateProps {
  tokenId: string;
  docHash: string;
  timestamp: string;
  notaryDid: string;
  documentType: string;
}

export function SBTCertificate({ tokenId, docHash, timestamp, notaryDid, documentType }: SBTCertificateProps) {
  const formatDate = (ts: string) => {
    return new Date(Number(ts) * 1000).toLocaleString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric',
      hour: '2-digit', minute: '2-digit', timeZoneName: 'short'
    });
  };

  const handleDownload = () => {
    window.print();
  };

  return (
    <div className="flex flex-col items-center">
      <motion.div 
        initial={{ opacity: 0, y: 20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, type: 'spring' }}
        className="relative w-full max-w-lg mx-auto bg-gradient-to-br from-slate-900 to-[#0a1128] border-2 border-[#10b981]/30 rounded-2xl overflow-hidden shadow-[0_0_40px_rgba(16,185,129,0.15)] group print:shadow-none print:border-slate-300"
      >
        {/* Animated shine effect */}
        <div className="absolute top-0 -inset-full h-full w-1/2 z-0 block transform -skew-x-12 bg-gradient-to-r from-transparent via-white/10 to-transparent opacity-40 group-hover:animate-[shimmer_2s_infinite]" />
        
        {/* Corner decorations */}
        <div className="absolute top-0 left-0 w-16 h-16 border-t-2 border-l-2 border-[#10b981]/50 rounded-tl-xl m-2" />
        <div className="absolute top-0 right-0 w-16 h-16 border-t-2 border-r-2 border-[#10b981]/50 rounded-tr-xl m-2" />
        <div className="absolute bottom-0 left-0 w-16 h-16 border-b-2 border-l-2 border-[#10b981]/50 rounded-bl-xl m-2" />
        <div className="absolute bottom-0 right-0 w-16 h-16 border-b-2 border-r-2 border-[#10b981]/50 rounded-br-xl m-2" />

        <div className="relative z-10 p-8 pt-10 text-center">
          <div className="mx-auto w-20 h-20 bg-gradient-to-br from-[#10b981] to-[#047857] rounded-full flex items-center justify-center mb-6 shadow-lg shadow-[#10b981]/30">
            <Award className="w-10 h-10 text-white" />
          </div>
          
          <h2 className="text-3xl font-bold tracking-widest text-[#10b981] mb-2 uppercase" style={{ fontFamily: 'serif' }}>
            Notarized
          </h2>
          <div className="inline-block px-3 py-1 bg-accent-primary/20 text-accent-primary text-xs font-bold rounded-full mb-8 border border-accent-primary/30 uppercase tracking-wider">
            Soulbound - Non-Transferable
          </div>

          <div className="space-y-5 text-left bg-black/20 p-5 rounded-xl border border-white/5 backdrop-blur-sm print:bg-white print:border-slate-200">
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">Document Type</p>
              <p className="font-semibold text-lg text-white print:text-black">{documentType}</p>
            </div>
            
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">Document Hash (SHA-256)</p>
              <p className="font-mono text-sm text-slate-300 break-all bg-black/30 p-2 rounded print:text-slate-800 print:bg-slate-50">
                {docHash}
              </p>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">Token ID</p>
                <p className="font-mono font-medium text-white print:text-black">#{tokenId}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">Timestamp</p>
                <p className="font-medium text-white print:text-black text-sm">{formatDate(timestamp)}</p>
              </div>
            </div>

            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">Notary Officer DID</p>
              <p className="font-mono text-xs text-accent-secondary truncate bg-accent-secondary/10 p-2 rounded print:text-black">
                {notaryDid}
              </p>
            </div>
          </div>
          
          <div className="mt-8 flex items-center justify-center gap-2 text-[#10b981] opacity-80">
            <ShieldCheck className="w-5 h-5" />
            <span className="text-sm font-medium">Secured by Ethereum Blockchain</span>
          </div>
        </div>
      </motion.div>

      <div className="mt-8 flex gap-4 print:hidden">
        <button onClick={handleDownload} className="btn-secondary flex items-center gap-2">
          <Download className="w-4 h-4" /> Download PNG
        </button>
        <button className="btn-primary flex items-center gap-2 bg-[#10b981] hover:bg-[#059669]">
          <ExternalLink className="w-4 h-4" /> View on Explorer
        </button>
      </div>
    </div>
  );
}
