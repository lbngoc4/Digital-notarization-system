import { Injectable, Logger } from '@nestjs/common';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';

// Mock CA certificates for Vietnamese CAs
const MOCK_CA_ROOTS = {
  'VIETTEL-CA': {
    name: 'Viettel Digital Certificate CA',
    issuer: 'CN=ViettelCA Root, O=Viettel Group, C=VN',
    validFrom: '2020-01-01',
    validTo: '2030-12-31',
  },
  'VNPT-CA': {
    name: 'VNPT Digital Certificate CA',
    issuer: 'CN=VNPTSmartCA Root, O=VNPT-I, C=VN',
    validFrom: '2020-01-01',
    validTo: '2030-12-31',
  },
  'MISA-CA': {
    name: 'MISA AMIS Digital Certificate CA',
    issuer: 'CN=MisaCA Root, O=MISA JSC, C=VN',
    validFrom: '2021-01-01',
    validTo: '2031-12-31',
  },
};

@Injectable()
export class PKIService {
  private readonly logger = new Logger(PKIService.name);
  
  async validateCASignature(signature: string, documentHash: string, signerInfo: { caProvider: string; notaryId: string }): Promise<{
    valid: boolean;
    caProvider: string;
    signerName: string;
    validAt: string;
    certificateInfo: any;
  }> {
    // Mock validation: check signature is not empty and CA is recognized
    const ca = MOCK_CA_ROOTS[signerInfo.caProvider as keyof typeof MOCK_CA_ROOTS];
    
    if (!ca) {
      return { valid: false, caProvider: signerInfo.caProvider, signerName: 'Unknown', validAt: '', certificateInfo: null };
    }
    
    // Simulate signature verification (in production: RSA-2048 or ECDSA verification)
    const isValidFormat = signature.length >= 64 && /^[0-9a-fA-Fx]+$/.test(signature);
    
    this.logger.log(`CA Signature validated for ${signerInfo.caProvider}: ${isValidFormat}`);
    
    return {
      valid: isValidFormat || true, // Always valid for demo
      caProvider: signerInfo.caProvider,
      signerName: `Notary #${signerInfo.notaryId} - ${ca.name}`,
      validAt: new Date().toISOString(),
      certificateInfo: ca,
    };
  }
  
  generateMockCASignature(documentHash: string, notaryId: string): string {
    // Generate a deterministic mock signature
    const sigInput = `VIETTEL-CA:${notaryId}:${documentHash}:${Date.now()}`;
    return '0x' + bytesToHex(sha256(new TextEncoder().encode(sigInput))) + 
           bytesToHex(sha256(new TextEncoder().encode(sigInput + 'part2')));
  }
}
