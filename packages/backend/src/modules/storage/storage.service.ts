import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { rawCidV1 } from './cid';
import { decryptEnvelope, encryptEnvelope, parseMasterKey } from './envelope';

const CID_PATTERN = /^(b[a-z2-7]{20,120}|Qm[1-9A-HJ-NP-Za-km-z]{44})$/;

export interface StoredObject {
  cid: string;
  size: number; // bytes of the stored (encrypted) object
  backend: 'local' | 'ipfs';
}

/**
 * Encrypted object storage.
 *  - Everything is encrypted with a per-object key before it touches the disk or the network.
 *  - Objects are content-addressed by the CID of the ENCRYPTED bytes, so the CID written on-chain reveals nothing
 *    about the content, yet anyone holding the object can check it against that CID.
 *  - Without IPFS_API_URL objects live in a local content-addressed directory. With it they are also pinned to an
 *    IPFS (Kubo) node, and the CID returned by the node is used.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private key?: Buffer;

  constructor(private readonly config: ConfigService) {}

  private get dir(): string {
    return path.resolve(String(this.config.get('storage.dir') ?? './storage'));
  }
  private get ipfsApi(): string {
    return String(this.config.get('storage.ipfsApiUrl') ?? '').replace(/\/$/, '');
  }

  /** Master key from STORAGE_MASTER_KEY. Development without one gets a key generated once and kept beside the data. */
  private masterKey(): Buffer {
    if (this.key) return this.key;
    const configured = String(this.config.get('storage.masterKey') ?? '');
    if (configured) return (this.key = parseMasterKey(configured));

    if (this.config.get('storage.requireMasterKey')) throw new Error('STORAGE_MASTER_KEY is not set');
    const file = path.join(this.dir, '.dev-master-key');
    fs.mkdirSync(this.dir, { recursive: true });
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 });
      this.logger.warn(`STORAGE_MASTER_KEY not set: generated a development key at ${file}`);
    }
    return (this.key = parseMasterKey(fs.readFileSync(file, 'utf8').trim()));
  }

  encrypt(plaintext: Uint8Array, context: string): Buffer {
    return encryptEnvelope(this.masterKey(), plaintext, context);
  }

  decrypt(blob: Uint8Array, context: string): Buffer {
    return decryptEnvelope(this.masterKey(), blob, context);
  }

  private objectPath(cid: string): string {
    if (!CID_PATTERN.test(cid)) throw new Error('Invalid content identifier');
    return path.join(this.dir, 'objects', cid);
  }

  async put(plaintext: Uint8Array, context: string): Promise<StoredObject> {
    const blob = this.encrypt(plaintext, context);
    let cid = rawCidV1(blob);
    let backend: StoredObject['backend'] = 'local';

    if (this.ipfsApi) {
      cid = await this.pinToIpfs(blob);
      backend = 'ipfs';
    }
    const file = this.objectPath(cid);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, blob);
    return { cid, size: blob.length, backend };
  }

  async get(cid: string, context: string): Promise<Buffer> {
    const file = this.objectPath(cid);
    let blob: Buffer;
    if (fs.existsSync(file)) {
      blob = fs.readFileSync(file);
    } else if (this.ipfsApi) {
      blob = await this.catFromIpfs(cid);
    } else {
      throw new Error('Stored object not found');
    }
    // A raw-leaf CID is a hash of the bytes: check it. (IPFS DAG roots are covered by the authenticated encryption.)
    if (cid.startsWith('bafkrei') && rawCidV1(blob) !== cid) throw new Error('Stored object does not match its CID');
    return this.decrypt(blob, context);
  }

  // ---- IPFS (Kubo HTTP API) ----------------------------------------------------------------------

  private async pinToIpfs(blob: Buffer): Promise<string> {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(blob)]), 'object');
    const res = await fetch(`${this.ipfsApi}/api/v0/add?cid-version=1&pin=true`, { method: 'POST', body: form });
    if (!res.ok) throw new Error(`IPFS add failed: HTTP ${res.status}`);
    const body: any = await res.json();
    if (!body?.Hash || !CID_PATTERN.test(body.Hash)) throw new Error('IPFS returned an unexpected response');
    return body.Hash;
  }

  private async catFromIpfs(cid: string): Promise<Buffer> {
    const res = await fetch(`${this.ipfsApi}/api/v0/cat?arg=${encodeURIComponent(cid)}`, { method: 'POST' });
    if (!res.ok) throw new Error(`IPFS cat failed: HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
}
