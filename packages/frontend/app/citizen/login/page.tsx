'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useVC, VerifiableCredential } from '@/contexts/VCContext';
import { Shield, KeyRound, Loader2, Info } from 'lucide-react';
import { motion } from 'framer-motion';

export default function CitizenLogin() {
  const router = useRouter();
  const { storeCredential } = useVC();
  const [citizenId, setCitizenId] = useState('001090123456');
  const [otp, setOtp] = useState('123456');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const mockCitizens = [
    { id: '001090123456', name: 'Nguyễn Văn A', yob: 1990 },
    { id: '079198654321', name: 'Trần Thị B', yob: 1998 },
    { id: '048205112233', name: 'Lê Hoàng C', yob: 2005 },
    { id: '001215998877', name: 'Phạm D (Under 18)', yob: 2015 },
  ];

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      // Mock API call to BNeID
      await new Promise(r => setTimeout(r, 1500));
      
      const citizen = mockCitizens.find(c => c.id === citizenId);
      if (!citizen) throw new Error('Citizen ID not found in system.');
      if (otp !== '123456') throw new Error('Invalid OTP.');

      // Generate a mock VC directly here to save time
      const mockVC: VerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        id: `urn:uuid:${crypto.randomUUID()}`,
        type: ['VerifiableCredential', 'BNeIDIdentityCredential'],
        issuer: { id: 'did:bneid:authority', name: 'BNeID Identity System' },
        issuanceDate: new Date().toISOString(),
        expirationDate: new Date(Date.now() + 31536000000).toISOString(), // +1 year
        credentialSubject: {
          id: `did:citizen:${citizenId}`,
          citizenIdHash: '0x' + crypto.randomUUID().replace(/-/g, ''), // Fake hash
          fullName: citizen.name,
          birthYear: citizen.yob,
          isAbove18: (new Date().getFullYear() - citizen.yob) >= 18,
          nationality: 'Việt Nam',
          residenceProvince: 'Hà Nội',
        },
        proof: {
          type: 'Ed25519Signature2018',
          created: new Date().toISOString(),
          verificationMethod: 'did:bneid:authority#key-1',
          proofPurpose: 'assertionMethod',
          proofValue: 'z3...mock...signature'
        }
      };

      storeCredential(
        mockVC, 
        mockVC.credentialSubject.id, 
        'mock_jwt_token', 
        { citizenId, fullName: citizen.name, birthYear: citizen.yob }
      );
      
      router.push('/citizen/wallet');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-4xl grid md:grid-cols-2 gap-6"
      >
        <div className="glass-card p-8 rounded-2xl border border-accent-primary/20 flex flex-col justify-center relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10">
            <Shield className="w-48 h-48" />
          </div>
          
          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-8">
              <div className="w-12 h-12 bg-red-600 rounded-lg flex items-center justify-center text-yellow-400 text-2xl font-bold shadow-lg">
                ★
              </div>
              <div>
                <h1 className="text-2xl font-bold text-text-primary">Đăng nhập BNeID</h1>
                <p className="text-text-secondary">Cổng công dân điện tử</p>
              </div>
            </div>

            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-2">
                  Số Định danh cá nhân / CCCD
                </label>
                <input
                  type="text"
                  value={citizenId}
                  onChange={e => setCitizenId(e.target.value)}
                  className="w-full bg-primary-bg border border-border-default rounded-xl px-4 py-3 focus:outline-none focus:border-accent-primary focus:ring-1 focus:ring-accent-primary transition-all text-text-primary font-mono tracking-wider"
                  placeholder="12 digits"
                  maxLength={12}
                  required
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-2">
                  Mã OTP
                </label>
                <div className="relative">
                  <input
                    type="password"
                    value={otp}
                    onChange={e => setOtp(e.target.value)}
                    className="w-full bg-primary-bg border border-border-default rounded-xl px-4 py-3 pl-11 focus:outline-none focus:border-accent-primary focus:ring-1 focus:ring-accent-primary transition-all text-text-primary font-mono tracking-wider"
                    placeholder="6 digits"
                    maxLength={6}
                    required
                  />
                  <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-text-secondary" />
                </div>
                <p className="text-xs text-accent-primary mt-2 flex items-center gap-1">
                  <Info className="w-3 h-3" /> Demo OTP: 123456
                </p>
              </div>

              {error && (
                <div className="p-3 bg-status-error/10 border border-status-error/30 rounded-lg text-sm text-status-error">
                  {error}
                </div>
              )}

              <button 
                type="submit" 
                disabled={loading}
                className="btn-primary w-full py-3.5 flex justify-center items-center gap-2 mt-4"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Đăng nhập'}
              </button>
            </form>
          </div>
        </div>

        <div className="glass-card p-6 rounded-2xl border border-border-default flex flex-col justify-center">
          <h3 className="font-bold text-lg mb-4 text-white">Mock Test Accounts</h3>
          <p className="text-sm text-text-secondary mb-4">
            Use these pre-configured accounts to test the application flows.
          </p>
          
          <div className="space-y-3">
            {mockCitizens.map(c => (
              <div 
                key={c.id} 
                onClick={() => setCitizenId(c.id)}
                className="bg-primary-bg p-3 rounded-xl border border-border-default hover:border-accent-primary/50 cursor-pointer transition-colors flex justify-between items-center group"
              >
                <div>
                  <p className="font-medium text-white group-hover:text-accent-primary transition-colors">{c.name}</p>
                  <p className="text-xs text-text-secondary">YOB: {c.yob} • {new Date().getFullYear() - c.yob >= 18 ? 'Adult' : 'Minor'}</p>
                </div>
                <p className="font-mono text-sm text-slate-400 bg-slate-800/50 px-2 py-1 rounded">{c.id}</p>
              </div>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
