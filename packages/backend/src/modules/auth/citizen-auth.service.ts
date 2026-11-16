import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { verifyTypedData } from 'ethers';

export interface ChallengeFields {
  citizenAddress: string;
  citizenDid: string;
  docHash: string;
  documentType: string;
}

interface StoredChallenge extends ChallengeFields {
  expiresAt: number; // unix seconds
}

const TTL_SECONDS = 5 * 60;
const MAX_PENDING = 5000;

const TYPES = {
  NotarizationRequest: [
    { name: 'citizen', type: 'address' },
    { name: 'citizenDid', type: 'string' },
    { name: 'docHash', type: 'string' },
    { name: 'documentType', type: 'string' },
    { name: 'nonce', type: 'string' },
    { name: 'expiresAt', type: 'uint256' },
  ],
};

/**
 * Proves that whoever submits a notarization request controls the wallet it names, and that they meant THIS
 * request. The citizen signs an EIP-712 message that contains their address, their DID, the document hash and a
 * single-use server nonce. This ties DID, wallet and document together at initiation time.
 *
 * Not proven here: that the person at the wallet is the one BNeID authenticated. That link is made by the
 * issuer's attestation (bound to the DID) together with the ZK proof (bound to the wallet and the DID).
 */
@Injectable()
export class CitizenAuthService {
  private pending = new Map<string, StoredChallenge>();

  constructor(private readonly config: ConfigService) {}

  private get domain() {
    return { name: 'BNeID Notarization', version: '1', chainId: Number(this.config.get('chainId') ?? 31337) };
  }

  private sweep(now: number) {
    for (const [k, v] of this.pending) if (v.expiresAt < now) this.pending.delete(k);
  }

  createChallenge(fields: ChallengeFields) {
    const now = Math.floor(Date.now() / 1000);
    this.sweep(now);
    if (this.pending.size >= MAX_PENDING) {
      throw new HttpException('Too many pending challenges, try again shortly', HttpStatus.TOO_MANY_REQUESTS);
    }
    const nonce = randomBytes(16).toString('hex');
    const expiresAt = now + TTL_SECONDS;
    this.pending.set(nonce, { ...fields, citizenAddress: fields.citizenAddress.toLowerCase(), expiresAt });
    return {
      nonce,
      expiresAt,
      // The client signs exactly this with signTypedData(domain, types, message)
      typedData: {
        domain: this.domain,
        types: TYPES,
        message: {
          citizen: fields.citizenAddress,
          citizenDid: fields.citizenDid,
          docHash: fields.docHash,
          documentType: fields.documentType,
          nonce,
          expiresAt,
        },
      },
    };
  }

  /** Check the signature against the challenge the server issued. A nonce works once. */
  verifyAndConsume(nonce: string, signature: string, fields: ChallengeFields): void {
    const stored = this.pending.get(nonce);
    this.pending.delete(nonce); // single use, even when verification fails
    const now = Math.floor(Date.now() / 1000);
    if (!stored || stored.expiresAt < now) throw new BadRequestException('Wallet challenge expired or already used');

    // The request must be exactly what the challenge was issued for
    if (
      stored.citizenAddress !== fields.citizenAddress.toLowerCase() ||
      stored.citizenDid !== fields.citizenDid ||
      stored.docHash !== fields.docHash ||
      stored.documentType !== fields.documentType
    ) {
      throw new BadRequestException('Request does not match the signed challenge');
    }

    let recovered: string;
    try {
      recovered = verifyTypedData(
        this.domain,
        TYPES,
        {
          citizen: fields.citizenAddress,
          citizenDid: stored.citizenDid,
          docHash: stored.docHash,
          documentType: stored.documentType,
          nonce,
          expiresAt: stored.expiresAt,
        },
        signature,
      );
    } catch {
      throw new BadRequestException('Invalid wallet signature');
    }
    if (recovered.toLowerCase() !== stored.citizenAddress) {
      throw new BadRequestException('Wallet signature does not match the citizen address');
    }
  }
}
