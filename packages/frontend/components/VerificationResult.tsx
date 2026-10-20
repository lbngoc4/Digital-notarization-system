'use client';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle, Clock, Hash, Fingerprint, FileText, Link as LinkIcon } from 'lucide-react';

interface VerificationResultProps {
  isValid: boolean;
  data: any | null;
}

export function VerificationResult({ isValid, data }: VerificationResultProps) {
  if (!data) return null;

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`mt-8 glass-card rounded-2xl overflow-hidden border-2 ${
        isValid ? 'border-status-success/50 shadow-[0_0_30px_rgba(16,185,129,0.15)]' : 'border-status-error/50 shadow-[0_0_30px_rgba(239,68,68,0.15)]'
      }`}
    >
      <div className={`p-6 flex items-center gap-4 ${
        isValid ? 'bg-status-success/10' : 'bg-status-error/10'
      }`}>
        {isValid ? (
          <CheckCircle2 className="w-12 h-12 text-status-success shrink-0" />
        ) : (
          <XCircle className="w-12 h-12 text-status-error shrink-0" />
        )}
        <div>
          <h3 className={`text-2xl font-bold ${isValid ? 'text-status-success' : 'text-status-error'}`}>
            {isValid ? 'Valid Notarization' : 'Invalid or Revoked'}
          </h3>
          <p className="text-text-secondary mt-1">
            {isValid 
              ? 'This document was successfully notarized and is recorded on the blockchain.' 
              : 'This record could not be found or has been explicitly revoked by the issuer.'}
          </p>
        </div>
      </div>

      {isValid && (
        <div className="p-6 space-y-6 bg-primary-card/50">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <p className="text-xs text-text-secondary uppercase tracking-wider mb-1 flex items-center gap-1"><FileText className="w-3 h-3" /> Document Info</p>
                <div className="bg-primary-bg rounded-lg p-3 border border-border-default">
                  <p className="font-medium text-white mb-1">{data.documentType || 'Legal Document'}</p>
                  <p className="text-xs text-text-secondary break-all font-mono">Hash: {data.docHash}</p>
                </div>
              </div>
              
              <div>
                <p className="text-xs text-text-secondary uppercase tracking-wider mb-1 flex items-center gap-1"><Fingerprint className="w-3 h-3" /> Parties Involved</p>
                <div className="bg-primary-bg rounded-lg p-3 border border-border-default space-y-3">
                  <div>
                    <span className="text-xs text-text-secondary block mb-1">Citizen (ZKP Verified):</span>
                    <span className="text-sm font-mono text-white truncate block">{data.citizenDid}</span>
                  </div>
                  <div>
                    <span className="text-xs text-text-secondary block mb-1">Notary Officer:</span>
                    <span className="text-sm font-mono text-white truncate block">{data.notaryDid}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-xs text-text-secondary uppercase tracking-wider mb-1 flex items-center gap-1"><Hash className="w-3 h-3" /> Token Details</p>
                <div className="bg-primary-bg rounded-lg p-3 border border-border-default flex justify-between items-center">
                  <div>
                    <span className="text-xs text-text-secondary block mb-1">SBT Token ID</span>
                    <span className="text-lg font-bold text-accent-primary">#{data.tokenId || '1024'}</span>
                  </div>
                  <div className="status-badge active">Active</div>
                </div>
              </div>
              
              <div>
                <p className="text-xs text-text-secondary uppercase tracking-wider mb-1 flex items-center gap-1"><Clock className="w-3 h-3" /> Timestamp</p>
                <div className="bg-primary-bg rounded-lg p-3 border border-border-default">
                  <p className="text-sm text-white">{new Date(Number(data.timestamp || Date.now() / 1000) * 1000).toLocaleString()}</p>
                  <p className="text-xs text-text-secondary mt-1">Block: {data.blockNumber || '18492014'}</p>
                </div>
              </div>

              {data.ipfsCid && (
                <div>
                  <p className="text-xs text-text-secondary uppercase tracking-wider mb-1 flex items-center gap-1"><LinkIcon className="w-3 h-3" /> Storage</p>
                  <a href={`https://ipfs.io/ipfs/${data.ipfsCid}`} target="_blank" rel="noopener noreferrer" className="block bg-primary-bg rounded-lg p-3 border border-border-default hover:border-accent-primary transition-colors group">
                    <p className="text-sm text-white group-hover:text-accent-primary transition-colors flex items-center justify-between">
                      View Encrypted Payload <ExternalLink className="w-4 h-4" />
                    </p>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}

function ExternalLink(props: any) {
  return (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
      <polyline points="15 3 21 3 21 9"></polyline>
      <line x1="10" y1="14" x2="21" y2="3"></line>
    </svg>
  );
}
