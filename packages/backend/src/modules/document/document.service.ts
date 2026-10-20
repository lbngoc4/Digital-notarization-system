import { Injectable, Logger } from '@nestjs/common';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';

@Injectable()
export class DocumentService {
  private readonly logger = new Logger(DocumentService.name);
  
  async processDocument(fileBuffer: Buffer, fileName: string): Promise<{
    docHash: string;
    ipfsCid: string;
    encryptedSize: number;
  }> {
    // Compute SHA-256 hash of document
    const docHash = bytesToHex(sha256(fileBuffer));
    
    // In a real system, this would:
    // 1. Encrypt with citizen's public key
    // 2. Upload to IPFS via Helia
    // 3. Return the CID
    // For demo, generate a mock IPFS CID
    const mockCid = `Qm${bytesToHex(sha256(new TextEncoder().encode(docHash + fileName))).slice(0, 44)}`;
    
    this.logger.log(`Document processed: ${fileName} -> hash: ${docHash.slice(0, 16)}... CID: ${mockCid.slice(0, 16)}...`);
    
    return {
      docHash,
      ipfsCid: mockCid,
      encryptedSize: fileBuffer.length,
    };
  }
  
  async verifyDocumentHash(docHash: string, fileBuffer: Buffer): Promise<boolean> {
    const computedHash = bytesToHex(sha256(fileBuffer));
    return computedHash === docHash;
  }
}
