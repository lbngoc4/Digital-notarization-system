import { v4 as uuidv4 } from 'uuid';
import * as ed from '@noble/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import base64url from 'base64url';
import { IssuerKeyPair } from './did.service';
import { IssuedCredential, MockCitizen } from '../types';

export class VCIssuerService {
  private issuerKeypair: IssuerKeyPair;
  private issuerDid: string;

  constructor(issuerKeypair: IssuerKeyPair, issuerDid: string) {
    this.issuerKeypair = issuerKeypair;
    this.issuerDid = issuerDid;
  }

  private sortObjectKeys(obj: any): any {
    if (typeof obj !== 'object' || obj === null) return obj;
    if (Array.isArray(obj)) return obj.map(item => this.sortObjectKeys(item));
    return Object.keys(obj)
      .sort()
      .reduce((result: any, key: string) => {
        result[key] = this.sortObjectKeys(obj[key]);
        return result;
      }, {});
  }

  async issueIdentityCredential(citizen: MockCitizen, holderDid: string): Promise<IssuedCredential> {
    const currentYear = new Date().getFullYear();
    const isAbove18 = currentYear - citizen.birthYear >= 18;
    const citizenIdHashHex = Array.from(sha256(new TextEncoder().encode(citizen.citizenId)))
      .map(b => b.toString(16).padStart(2, '0')).join('');
    
    const provinceCode = citizen.citizenId.substring(0, 3);
    const provinceMap: Record<string, string> = { '001': 'Hanoi', '079': 'Ho Chi Minh', '031': 'Hai Phong', '025': 'Thai Binh' };
    const residenceProvince = provinceMap[provinceCode] || 'Unknown';

    const unsignedVc: Omit<IssuedCredential, 'proof'> = {
      '@context': ['https://www.w3.org/2018/credentials/v1', 'https://w3id.org/security/suites/ed25519-2020/v1'],
      id: `urn:uuid:${uuidv4()}`,
      type: ['VerifiableCredential', 'IdentityCredential', 'BNeIDCredential'],
      issuer: {
        id: this.issuerDid,
        name: 'BNeID National Identity Authority',
        country: 'VN'
      },
      issuanceDate: new Date().toISOString(),
      expirationDate: new Date(Date.now() + 5 * 365 * 24 * 60 * 60 * 1000).toISOString(),
      credentialSubject: {
        id: holderDid,
        citizenIdHash: citizenIdHashHex,
        fullName: citizen.fullName,
        birthYear: citizen.birthYear,
        isAbove18,
        address: citizen.address,
        nationality: 'Vietnamese',
        residenceProvince,
        credentialStatus: {
          id: `https://bneid.gov.vn/credentials/status/${uuidv4()}`,
          type: 'RevocationList2020Status'
        }
      }
    };

    const canonicalData = JSON.stringify(this.sortObjectKeys(unsignedVc));
    const dataHash = sha256(new TextEncoder().encode(canonicalData));
    const signature = await ed.signAsync(dataHash, this.issuerKeypair.privateKey);

    return {
      ...unsignedVc,
      proof: {
        type: 'Ed25519Signature2020',
        created: new Date().toISOString(),
        verificationMethod: this.issuerKeypair.verificationMethod,
        proofPurpose: 'assertionMethod',
        proofValue: base64url(Buffer.from(signature))
      }
    };
  }

  async verifyCredential(vc: IssuedCredential): Promise<{ valid: boolean; errors: string[] }> {
    try {
      const { proof, ...unsignedVc } = vc;
      const canonicalData = JSON.stringify(this.sortObjectKeys(unsignedVc));
      const dataHash = sha256(new TextEncoder().encode(canonicalData));
      
      const signature = base64url.toBuffer(proof.proofValue);
      const publicKey = this.issuerKeypair.publicKey;
      
      const isValid = await ed.verifyAsync(signature, dataHash, publicKey);
      if (isValid) return { valid: true, errors: [] };
      return { valid: false, errors: ['Invalid signature'] };
    } catch (e: any) {
      return { valid: false, errors: [e.message] };
    }
  }
}
