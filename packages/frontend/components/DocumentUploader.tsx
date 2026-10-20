'use client';
import { useState, useRef } from 'react';
import { Upload, File, X, Check, FileText } from 'lucide-react';
import { computeDocumentHash } from '@/lib/zkp';

interface DocumentUploaderProps {
  onUploadSuccess: (data: { file: File, docHash: string, documentType: string }) => void;
}

export function DocumentUploader({ onUploadSuccess }: DocumentUploaderProps) {
  const [file, setFile] = useState<File | null>(null);
  const [docHash, setDocHash] = useState<string>('');
  const [docType, setDocType] = useState<string>('Property Deed');
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const docTypes = [
    'Property Deed', 'Will', 'Power of Attorney', 'Business Contract', 'Marriage Certificate', 'Other'
  ];

  const handleFile = async (selectedFile: File) => {
    setFile(selectedFile);
    setIsProcessing(true);
    try {
      // Small delay to show UI state
      await new Promise(r => setTimeout(r, 800));
      const hash = await computeDocumentHash(selectedFile);
      setDocHash(hash);
    } catch (e) {
      console.error(e);
    } finally {
      setIsProcessing(false);
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleContinue = () => {
    if (file && docHash) {
      onUploadSuccess({ file, docHash, documentType: docType });
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="glass-card rounded-2xl p-6 border border-border-default">
      <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
        <FileText className="text-accent-primary" />
        Document Details
      </h3>

      <div className="mb-6">
        <label className="block text-sm font-medium text-text-secondary mb-2 uppercase tracking-wide">
          Document Type
        </label>
        <div className="relative">
          <select 
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            className="w-full bg-primary-bg border border-border-default rounded-xl px-4 py-3 text-white appearance-none focus:outline-none focus:border-accent-primary transition-colors"
          >
            {docTypes.map(type => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
          <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-text-secondary">
            ▼
          </div>
        </div>
      </div>

      {!file ? (
        <div 
          className={`border-2 border-dashed rounded-xl p-8 text-center transition-all duration-300 ${
            isDragging ? 'border-accent-primary bg-accent-primary/5' : 'border-slate-700 hover:border-slate-500 hover:bg-slate-800/50'
          }`}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <input 
            type="file" 
            className="hidden" 
            ref={fileInputRef} 
            onChange={(e) => e.target.files && handleFile(e.target.files[0])}
            accept=".pdf,.doc,.docx,.jpg,.png"
          />
          <div className="w-16 h-16 bg-primary-bg rounded-full flex items-center justify-center mx-auto mb-4 border border-border-default">
            <Upload className="w-8 h-8 text-text-secondary" />
          </div>
          <p className="text-lg font-medium mb-1">Click to upload or drag and drop</p>
          <p className="text-sm text-text-secondary">PDF, DOCX, JPG or PNG (max. 10MB)</p>
        </div>
      ) : (
        <div className="bg-primary-bg border border-border-default rounded-xl p-5 mb-6">
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-accent-primary/20 text-accent-primary rounded-lg">
                <File className="w-6 h-6" />
              </div>
              <div>
                <p className="font-medium truncate max-w-[200px] sm:max-w-xs">{file.name}</p>
                <p className="text-xs text-text-secondary mt-0.5">{formatSize(file.size)}</p>
              </div>
            </div>
            <button 
              onClick={() => { setFile(null); setDocHash(''); }}
              className="p-1 text-text-secondary hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="bg-primary-card rounded-lg p-3 text-sm font-mono break-all">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-text-secondary text-xs uppercase font-sans tracking-wider">SHA-256 Hash:</span>
              {isProcessing && <span className="text-xs text-accent-primary flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-accent-primary animate-pulse" /> Computing...</span>}
              {!isProcessing && docHash && <Check className="w-3 h-3 text-status-success" />}
            </div>
            <span className={docHash ? 'text-white' : 'text-slate-600'}>
              {docHash || '0x................................................................'}
            </span>
          </div>
        </div>
      )}

      <button 
        onClick={handleContinue}
        disabled={!file || !docHash || isProcessing}
        className={`w-full py-3 rounded-lg font-medium transition-all duration-300 mt-4 flex items-center justify-center gap-2 ${
          file && docHash && !isProcessing 
            ? 'btn-primary' 
            : 'bg-primary-bg text-text-secondary border border-border-default cursor-not-allowed'
        }`}
      >
        {isProcessing ? 'Processing File...' : 'Continue'}
      </button>
    </div>
  );
}
