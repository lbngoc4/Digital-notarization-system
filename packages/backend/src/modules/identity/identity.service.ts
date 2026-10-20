import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';

@Injectable()
export class IdentityService {
  private readonly logger = new Logger(IdentityService.name);
  
  constructor(private configService: ConfigService) {}
  
  // Verify a W3C VC by calling the BNeID issuer
  async verifyVC(credential: any): Promise<{ valid: boolean; errors: string[] }> {
    // Call mock BNeID issuer's /verify endpoint
    try {
        const bneidUrl = this.configService.get('mockBneidUrl') || this.configService.get('mockVneidUrl');
        const response = await axios.post(`${bneidUrl}/api/bneid/credentials/verify`, {
            credential
        });
        return response.data;
    } catch (e: any) {
        this.logger.error('Failed to verify VC:', e.message);
        return { valid: false, errors: ['Failed to reach issuer for verification'] };
    }
  }
  
  // Generate ZKP proof for a citizen
  // This is a server-side proof generation (alternative to client-side)
  async generateZKPProof(citizenId: string, birthYear: number): Promise<any> {
    const currentYear = new Date().getFullYear();
    // Generate a citizen secret from their ID (deterministic for demo)
    const secretBytes = sha256(new TextEncoder().encode(citizenId + 'bneid-secret'));
    const secretHex = bytesToHex(secretBytes).slice(0, 32);
    
    // Compute commitment hash (simplified - would use Poseidon in production)
    const rawCitizenIdNum = citizenId.replace(/\D/g, '');
    const commitmentInput = citizenId + secretHex;
    const commitmentHash = bytesToHex(sha256(new TextEncoder().encode(commitmentInput)));
    
    const isAbove18 = currentYear - birthYear >= 18;
    
    if (!isAbove18) {
      throw new BadRequestException('Citizen does not meet age requirement (18+)');
    }
    
    // Return mock proof package (frontend generates real proof via snarkjs)
    return {
      proof: {
        pi_a: ['20491192805390485299153009773594534940189261866228447918068658471970481763042', '9383485363053290200918347156157836566562967994039712273449902621266178545958', '1'],
        pi_b: [['6375614351688725206403948262868962793625744043794305715222011528459656738731', '4252822878758300859123897981450591353533073413197771768651442665752259397132'], ['10505242626370262277552901082094356697409835680220590971873171140371331206856', '21847035105528745403288232691147584728191162732299865338377159692350059136679'], ['1', '0']],
        pi_c: ['15258384748869978601049062025991523770538162278808428484218818901348095697923', '11374952861244048726882867390534174014565785267316613040070267744099847481424', '1'],
        protocol: 'groth16',
        curve: 'bn128',
      },
      publicSignals: [
        isAbove18 ? '1' : '0',
        BigInt('0x' + commitmentHash.slice(0, 62)).toString(), // truncate to fit field
        currentYear.toString(),
      ],
      citizenIdCommitmentHash: commitmentHash,
      isAbove18,
    };
  }
  
  // Fetch citizen info from BNeID issuer using access token
  async fetchCitizenVC(accessToken: string): Promise<any> {
    try {
      const bneidUrl = this.configService.get('mockBneidUrl') || this.configService.get('mockVneidUrl');
      const response = await axios.post(
        `${bneidUrl}/api/bneid/credentials/issue`,
        {},
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      return response.data;
    } catch (error: any) {
      this.logger.error('Failed to fetch citizen VC:', error.message);
      throw new BadRequestException('Failed to fetch Verifiable Credential from BNeID');
    }
  }
}
