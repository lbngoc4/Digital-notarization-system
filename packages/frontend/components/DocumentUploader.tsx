'use client';
import { useState, useRef } from 'react';
import { Upload, File, X, Check, Loader2 } from 'lucide-react';
import { computeDocumentHash } from '@/lib/zkp';

interface DocumentUploaderProps {
  onUploadSuccess: (data: { file: File; docHash: string; documentType: string }) => void;
}

// Single-party papers only. Anything with several parties (power of attorney, sale, will, inheritance) uses the
// multi-party flow. Codes match the signature-certification list on the backend.
// code = what is stored and sent to the server; label = what the citizen sees
const DOC_TYPES = [
  { code: 'DECLARATION', label: 'Declaration' },
  { code: 'COMMITMENT', label: 'Commitment letter' },
  { code: 'APPLICATION', label: 'Application' },
  { code: 'PERSONAL_PAPER', label: 'Personal paper' },
];

const MAX_SIZE = 10 * 1024 * 1024; // 10 MB

export function DocumentUploader({ onUploadSuccess }: DocumentUploaderProps) {
  const [file, setFile] = useState<File | null>(null);
  const [docHash, setDocHash] = useState<string>('');
  const [docType, setDocType] = useState<string>(DOC_TYPES[0].code);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (selectedFile: File) => {
    setError('');
    if (selectedFile.size > MAX_SIZE) {
      setError('The file is too large. Please choose a file under 10 MB.');
      return;
    }
    setFile(selectedFile);
    setDocHash('');
    setIsProcessing(true);
    try {
      setDocHash(await computeDocumentHash(selectedFile));
    } catch (e) {
      console.error(e);
      setFile(null);
      setError('This file could not be read. Please try another file.');
    } finally {
      setIsProcessing(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const ready = !!file && !!docHash && !isProcessing;

  return (
    <div className="glass-card rounded-xl p-6">
      <h2 className="text-xl font-bold mb-5">Upload the document to notarize</h2>

      <div className="mb-5">
        <label htmlFor="doc-type" className="block text-sm font-medium mb-1.5">Document type</label>
        <select id="doc-type" value={docType} onChange={(e) => setDocType(e.target.value)} className="input">
          {DOC_TYPES.map((type) => (
            <option key={type.code} value={type.code}>{type.label}</option>
          ))}
        </select>
      </div>

      {!file ? (
        <div
          role="button"
          tabIndex={0}
          className={
            'border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ' +
            (isDragging ? 'border-accent-primary bg-accent-primary/5' : 'border-border-default hover:border-accent-primary/60 hover:bg-primary-bg')
          }
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileInputRef.current?.click()}
        >
          <input
            type="file"
            className="hidden"
            ref={fileInputRef}
            onChange={(e) => e.target.files && e.target.files[0] && handleFile(e.target.files[0])}
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
          />
          <Upload className="w-9 h-9 text-text-secondary mx-auto mb-3" />
          <p className="font-medium mb-1">Click to choose a file or drag it here</p>
          <p className="text-sm text-text-secondary">PDF, Word, JPG or PNG, up to 10 MB</p>
        </div>
      ) : (
        <div className="bg-primary-bg border border-border-default rounded-lg p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 bg-accent-primary/10 text-accent-primary rounded-lg">
                <File className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="font-medium truncate">{file.name}</p>
                <p className="text-xs text-text-secondary mt-0.5 flex items-center gap-1.5">
                  {formatSize(file.size)} ·{' '}
                  {isProcessing ? (
                    <span className="flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> Checking file…</span>
                  ) : (
                    <span className="flex items-center gap-1 text-status-success"><Check className="w-3 h-3" /> File is ready</span>
                  )}
                </p>
              </div>
            </div>
            <button
              onClick={() => { setFile(null); setDocHash(''); }}
              title="Choose another file"
              aria-label="Choose another file"
              className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-border-default"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-status-error">{error}</p>}

      <p className="mt-4 text-xs text-text-secondary">
        The document itself stays on your computer. Only a unique fingerprint of the document is recorded,
        so it can be matched later.
      </p>

      <button
        onClick={() => ready && onUploadSuccess({ file: file!, docHash, documentType: docType })}
        disabled={!ready}
        className="btn-primary w-full py-3 mt-5"
      >
        Continue
      </button>
    </div>
  );
}
