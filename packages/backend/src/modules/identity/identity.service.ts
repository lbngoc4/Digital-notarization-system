import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { sha256 } from '@noble/hashes/sha256';
import { hexToBytes } from '@noble/hashes/utils';
import { ed25519 } from '@noble/curves/ed25519';

@Injectable()
export class IdentityService {
  private readonly logger = new Logger(IdentityService.name);
  
  constructor(private configService: ConfigService) {}
  
  private trustedIssuer?: { did: string; publicKey: Uint8Array };

  private sortObjectKeys(obj: any): any {
    if (typeof obj !== 'object' || obj === null) return obj;
    if (Array.isArray(obj)) return obj.map((item) => this.sortObjectKeys(item));
    return Object.keys(obj)
      .sort()
      .reduce((result: any, key: string) => {
        result[key] = this.sortObjectKeys(obj[key]);
        return result;
      }, {});
  }

  // Fetch (and cache) the trusted issuer DID + Ed25519 public key
  private async getTrustedIssuer(forceRefresh = false): Promise<{ did: string; publicKey: Uint8Array }> {
    if (this.trustedIssuer && !forceRefresh) return this.trustedIssuer;
    const bneidUrl = this.configService.get('mockBneidUrl') || this.configService.get('mockVneidUrl');
    const { data } = await axios.get(`${bneidUrl}/api/bneid/credentials/issuer-info`);
    this.trustedIssuer = { did: data.did, publicKey: hexToBytes(data.publicKey) };
    return this.trustedIssuer;
  }

  /**
   * Verify a W3C VC locally: Ed25519 signature, trusted issuer, expiry.
   * The issuer's public key is trusted configuration, never taken from the VC itself.
   */
  async verifyVC(credential: any): Promise<{ valid: boolean; errors: string[] }> {
    try {
      if (!credential || !credential.proof?.proofValue) {
        return { valid: false, errors: ['Missing credential or proof'] };
      }
      if (credential.expirationDate && new Date(credential.expirationDate).getTime() < Date.now()) {
        return { valid: false, errors: ['Credential expired'] };
      }
      const issuerId = typeof credential.issuer === 'string' ? credential.issuer : credential.issuer?.id;
      const { proof, ...unsignedVc } = credential;
      const dataHash = sha256(new TextEncoder().encode(JSON.stringify(this.sortObjectKeys(unsignedVc))));
      const signature = new Uint8Array(Buffer.from(proof.proofValue, 'base64url'));

      const check = (issuer: { did: string; publicKey: Uint8Array }): string | null => {
        if (issuerId !== issuer.did) return 'Untrusted issuer';
        return ed25519.verify(signature, dataHash, issuer.publicKey) ? null : 'Invalid signature';
      };

      // Use the cached issuer first; on failure refresh once in case the issuer rotated its key.
      let error = check(await this.getTrustedIssuer());
      if (error) error = check(await this.getTrustedIssuer(true));
      return error ? { valid: false, errors: [error] } : { valid: true, errors: [] };
    } catch (e: any) {
      this.logger.error(`Failed to verify VC: ${e.message}`);
      return { valid: false, errors: ['VC verification failed'] };
    }
  }
}
