import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { createHash, webcrypto } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import * as x509 from '@peculiar/x509';
import { getNotaryAccounts } from '../auth/notary-accounts';

x509.cryptoProvider.set(webcrypto as any);

const { subtle } = webcrypto;
const KEY_ALG = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const SIGN_ALG = { name: 'ECDSA', hash: 'SHA-256' } as const;
const CERT_ALG = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' } as const;

/** The (simulated) Vietnamese certificate authorities. Keys are stored in the CA store, never in the notary's hands. */
const CA_DEFINITIONS: Record<string, { name: string; org: string }> = {
  'VNPT-CA': { name: 'VNPT SmartCA Root', org: 'VNPT-I' },
  'VIETTEL-CA': { name: 'Viettel-CA Root', org: 'Viettel Group' },
  'MISA-CA': { name: 'MISA-CA Root', org: 'MISA JSC' },
};

export interface SignedPayload {
  v: 1;
  requestId: string;
  docHash: string;
  videoSessionHash: string;
  citizenDid: string;
  notaryDid: string;
  caProvider: string;
  signedAt: string; // ISO-8601
  /** Multi-party cases only: the rules the case ran under, and the Merkle root of all its parties */
  profileHash?: string;
  partiesRoot?: string;
  /** sha256 of the organization seal's signature: the notary's signature commits to the seal, so the seal cannot be swapped */
  orgSealHash?: string;
}

/** What the notary office (the organization) signs: the same facts the notary signs, under the office's own certificate. */
export interface OrgSealPayload {
  v: 1;
  requestId: string;
  docHash: string;
  profileHash: string;
  partiesRoot: string;
  orgDid: string;
  caProvider: string;
  signedAt: string;
}

export interface OrgSealEnvelope {
  alg: 'ECDSA-P256-SHA256';
  payload: OrgSealPayload;
  signature: string;
  certChain: string[];
}

/** Simulated RFC 3161 time-stamp token over the digest of the notary's signature (the TSA is simulated). */
export interface TimestampToken {
  alg: 'ECDSA-P256-SHA256';
  payload: { v: 1; digest: string; genTime: string; serial: string; tsa: string; caProvider: string };
  signature: string;
  certChain: string[];
}

export const sha256Hex = (hexOrText: string, isHex = true) =>
  '0x' + createHash('sha256').update(isHex ? Buffer.from(hexOrText.replace(/^0x/, ''), 'hex') : hexOrText).digest('hex');

/** What is stored with a notarization: the signed payload, the signature and the signer's certificate. */
export interface CaEnvelope {
  alg: 'ECDSA-P256-SHA256';
  payload: SignedPayload;
  /** raw r||s, hex (64 bytes) */
  signature: string;
  /** PEM, leaf first. The root is NOT taken from the envelope: it must already be in the trust store. */
  certChain: string[];
}

export interface CaValidation {
  valid: boolean;
  errors: string[];
  caProvider?: string;
  signer?: { subject: string; did?: string; serial: string; notBefore: string; notAfter: string };
}

interface StoredKeyPair { privateKey: string; certificate: string }
interface CaStoreFile {
  cas: Record<string, StoredKeyPair>;
  notaries: Record<string, StoredKeyPair>;
  /** One organization (notary office) certificate per notary account, key held apart from the notary */
  orgs?: Record<string, StoredKeyPair>;
  /** The simulated time-stamping authority */
  tsa?: StoredKeyPair;
  revokedSerials: string[];
}

const sortKeys = (o: any): any =>
  typeof o !== 'object' || o === null
    ? o
    : Array.isArray(o)
      ? o.map(sortKeys)
      : Object.keys(o).sort().reduce((r: any, k) => ((r[k] = sortKeys(o[k])), r), {});

/** Canonical bytes that are signed: sorted-key JSON. */
export const canonicalPayload = (p: SignedPayload) => Buffer.from(JSON.stringify(sortKeys(p)), 'utf8');

export const normalizeCa = (provider: string) => String(provider || '').trim().toUpperCase();

const hex = (b: ArrayBuffer | Uint8Array) => Buffer.from(b as any).toString('hex');
const pemOf = (cert: x509.X509Certificate) => cert.toString('pem');

/**
 * Simulated PKI for notary digital signatures, using real cryptography:
 *  - one self-signed root CA per provider (ECDSA P-256)
 *  - one X.509 certificate per notary, issued by their CA
 *  - signing = ECDSA over the canonical payload, performed in a "remote signing" step where the notary's key
 *    lives in the CA store (like VNPT SmartCA / Viettel-CA remote signing), not in the web app
 *  - validation = certificate chain to a trusted root, validity period, revocation, key usage, and the signature itself
 *
 * What is simulated: the CAs are not the real Vietnamese CAs, and the "HSM" is a JSON file. What is real: every check.
 */
@Injectable()
export class PKIService implements OnModuleInit {
  private readonly logger = new Logger(PKIService.name);
  private store!: CaStoreFile;
  private roots = new Map<string, x509.X509Certificate>(); // by CA provider key
  private notaryKeys = new Map<string, CryptoKey>(); // by notary id
  private notaryCerts = new Map<string, x509.X509Certificate>();
  private orgKeys = new Map<string, CryptoKey>();
  private orgCerts = new Map<string, x509.X509Certificate>();
  private tsaKey!: CryptoKey;
  private tsaCert!: x509.X509Certificate;
  private ready?: Promise<void>;

  constructor() {}

  private get storePath() {
    return process.env.CA_STORE_PATH || path.join(process.cwd(), '.ca-store.json');
  }

  async onModuleInit() {
    await this.init();
  }

  /** Idempotent; also called lazily so unit tests can use the service without the Nest lifecycle. */
  init(): Promise<void> {
    if (!this.ready) this.ready = this.load();
    return this.ready;
  }

  private async load() {
    let store: CaStoreFile = { cas: {}, notaries: {}, revokedSerials: [] };
    try {
      store = JSON.parse(fs.readFileSync(this.storePath, 'utf8'));
    } catch {
      /* first run: build the PKI below */
    }
    let dirty = false;

    // 1. root CAs
    for (const [key, def] of Object.entries(CA_DEFINITIONS)) {
      if (!store.cas[key]) {
        const keys = (await subtle.generateKey(KEY_ALG, true, ['sign', 'verify'])) as CryptoKeyPair;
        const root = await x509.X509CertificateGenerator.createSelfSigned({
          serialNumber: hex(webcrypto.getRandomValues(new Uint8Array(8))),
          name: `CN=${def.name}, O=${def.org}, C=VN`,
          notBefore: new Date(Date.now() - 86_400_000),
          notAfter: new Date(Date.now() + 10 * 365 * 86_400_000),
          signingAlgorithm: CERT_ALG,
          keys,
          extensions: [
            new x509.BasicConstraintsExtension(true, 0, true),
            new x509.KeyUsagesExtension(x509.KeyUsageFlags.keyCertSign | x509.KeyUsageFlags.cRLSign, true),
            await x509.SubjectKeyIdentifierExtension.create(keys.publicKey),
          ],
        });
        store.cas[key] = {
          privateKey: Buffer.from(await subtle.exportKey('pkcs8', keys.privateKey)).toString('base64'),
          certificate: pemOf(root),
        };
        dirty = true;
      }
    }

    // 2. one certificate per notary, issued by their CA
    for (const n of getNotaryAccounts()) {
      const caKey = normalizeCa(n.caProvider);
      if (!CA_DEFINITIONS[caKey]) throw new Error(`Notary ${n.id} uses unknown CA ${n.caProvider}`);
      const existing = store.notaries[n.id];
      const stale = existing && !new x509.X509Certificate(existing.certificate).issuer.includes(CA_DEFINITIONS[caKey].name);
      if (!existing || stale) {
        const caPriv = await subtle.importKey('pkcs8', Buffer.from(store.cas[caKey].privateKey, 'base64'), KEY_ALG, false, ['sign']);
        const caCert = new x509.X509Certificate(store.cas[caKey].certificate);
        const keys = (await subtle.generateKey(KEY_ALG, true, ['sign', 'verify'])) as CryptoKeyPair;
        const leaf = await x509.X509CertificateGenerator.create({
          serialNumber: hex(webcrypto.getRandomValues(new Uint8Array(10))),
          subject: `CN=${n.name}, O=Notary Office, C=VN`,
          issuer: caCert.subject,
          notBefore: new Date(Date.now() - 86_400_000),
          notAfter: new Date(Date.now() + 2 * 365 * 86_400_000),
          signingAlgorithm: CERT_ALG,
          publicKey: keys.publicKey,
          signingKey: caPriv,
          extensions: [
            new x509.BasicConstraintsExtension(false, undefined, true),
            new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature | x509.KeyUsageFlags.nonRepudiation, true),
            new x509.SubjectAlternativeNameExtension([{ type: 'url', value: n.did }]),
            await x509.SubjectKeyIdentifierExtension.create(keys.publicKey),
            await x509.AuthorityKeyIdentifierExtension.create(caCert, false),
          ],
        });
        store.notaries[n.id] = {
          privateKey: Buffer.from(await subtle.exportKey('pkcs8', keys.privateKey)).toString('base64'),
          certificate: pemOf(leaf),
        };
        dirty = true;
      }
    }

    // 3. organization certificates (the office seal) and the time-stamping authority, issued by a CA
    store.orgs = store.orgs ?? {};
    for (const n of getNotaryAccounts()) {
      const caKey = normalizeCa(n.caProvider);
      const existing = store.orgs[n.id];
      const stale = existing && !new x509.X509Certificate(existing.certificate).issuer.includes(CA_DEFINITIONS[caKey].name);
      if (!existing || stale) {
        store.orgs[n.id] = await this.issueLeaf(store, caKey, `CN=${n.name} Notary Office, O=Notary Office, C=VN`, `did:org:${n.id}`, false);
        dirty = true;
      }
    }
    if (!store.tsa) {
      store.tsa = await this.issueLeaf(store, 'VNPT-CA', 'CN=Simulated Time Stamping Authority, O=VNPT-I, C=VN', 'did:tsa:simulated', true);
      dirty = true;
    }

    if (dirty) {
      fs.writeFileSync(this.storePath, JSON.stringify(store, null, 2), { mode: 0o600 });
      this.logger.log(`Generated simulated PKI at ${this.storePath}`);
    }
    this.store = store;

    for (const key of Object.keys(CA_DEFINITIONS)) this.roots.set(key, new x509.X509Certificate(store.cas[key].certificate));
    for (const n of getNotaryAccounts()) {
      this.orgCerts.set(n.id, new x509.X509Certificate(store.orgs![n.id].certificate));
      this.orgKeys.set(n.id, await subtle.importKey('pkcs8', Buffer.from(store.orgs![n.id].privateKey, 'base64'), KEY_ALG, false, ['sign']));
    }
    this.tsaCert = new x509.X509Certificate(store.tsa!.certificate);
    this.tsaKey = await subtle.importKey('pkcs8', Buffer.from(store.tsa!.privateKey, 'base64'), KEY_ALG, false, ['sign']);
    for (const n of getNotaryAccounts()) {
      this.notaryCerts.set(n.id, new x509.X509Certificate(store.notaries[n.id].certificate));
      this.notaryKeys.set(
        n.id,
        await subtle.importKey('pkcs8', Buffer.from(store.notaries[n.id].privateKey, 'base64'), KEY_ALG, false, ['sign']),
      );
    }
  }

  /** CA a notary's certificate was issued by. A notary can only sign with that CA. */
  async caOfNotary(notaryId: string): Promise<string | undefined> {
    await this.init();
    const acct = getNotaryAccounts().find((n) => n.id === notaryId);
    return acct ? normalizeCa(acct.caProvider) : undefined;
  }

  /**
   * Remote signing: the authenticated notary asks their CA to sign the payload with their certificate's key.
   * The payload is built by the server from the stored request, never from client input.
   */
  async signAsNotary(notaryId: string, payload: SignedPayload): Promise<CaEnvelope> {
    await this.init();
    const key = this.notaryKeys.get(notaryId);
    const cert = this.notaryCerts.get(notaryId);
    if (!key || !cert) throw new Error('No certificate for this notary');
    const sig = await subtle.sign(SIGN_ALG, key, canonicalPayload(payload));
    return {
      alg: 'ECDSA-P256-SHA256',
      payload,
      signature: hex(sig),
      certChain: [pemOf(cert)],
    };
  }


  /** A leaf certificate (organization seal or time-stamping authority) issued by one of the simulated CAs. */
  private async issueLeaf(store: CaStoreFile, caKey: string, subject: string, did: string, timestamping: boolean): Promise<StoredKeyPair> {
    const caPriv = await subtle.importKey('pkcs8', Buffer.from(store.cas[caKey].privateKey, 'base64'), KEY_ALG, false, ['sign']);
    const caCert = new x509.X509Certificate(store.cas[caKey].certificate);
    const keys = (await subtle.generateKey(KEY_ALG, true, ['sign', 'verify'])) as CryptoKeyPair;
    const leaf = await x509.X509CertificateGenerator.create({
      serialNumber: hex(webcrypto.getRandomValues(new Uint8Array(10))),
      subject,
      issuer: caCert.subject,
      notBefore: new Date(Date.now() - 86_400_000),
      notAfter: new Date(Date.now() + 2 * 365 * 86_400_000),
      signingAlgorithm: CERT_ALG,
      publicKey: keys.publicKey,
      signingKey: caPriv,
      extensions: [
        new x509.BasicConstraintsExtension(false, undefined, true),
        new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature | x509.KeyUsageFlags.nonRepudiation, true),
        ...(timestamping ? [new x509.ExtendedKeyUsageExtension([x509.ExtendedKeyUsage.timeStamping], true)] : []),
        new x509.SubjectAlternativeNameExtension([{ type: 'url', value: did }]),
        await x509.SubjectKeyIdentifierExtension.create(keys.publicKey),
        await x509.AuthorityKeyIdentifierExtension.create(caCert, false),
      ],
    });
    return { privateKey: Buffer.from(await subtle.exportKey('pkcs8', keys.privateKey)).toString('base64'), certificate: pemOf(leaf) };
  }

  /** Chain, validity at `at`, revocation, usage and DID of a leaf; pushes what is wrong into `errors`. */
  private async checkLeaf(chain: string[], caProvider: string, did: string, at: Date, errors: string[], what: string, timestamping = false) {
    if (!Array.isArray(chain) || chain.length < 1) {
      errors.push(`Missing ${what} certificate`);
      return undefined;
    }
    const leaf = new x509.X509Certificate(chain[0]);
    const root = this.roots.get(normalizeCa(caProvider));
    if (!root) errors.push('Unknown certificate authority');
    else {
      if (leaf.issuer !== root.subject) errors.push(`The ${what} certificate was not issued by the stated CA`);
      if (!(await leaf.verify({ publicKey: root.publicKey, signatureOnly: true }))) errors.push(`The ${what} certificate does not verify against the CA root`);
    }
    if (isNaN(at.getTime()) || !(at >= leaf.notBefore && at <= leaf.notAfter)) errors.push(`The ${what} certificate was not valid at signing time`);
    if (this.store.revokedSerials.includes(leaf.serialNumber)) errors.push(`The ${what} certificate has been revoked`);
    if (leaf.getExtension(x509.BasicConstraintsExtension)?.ca) errors.push(`The ${what} certificate is a CA certificate`);
    const ku = leaf.getExtension(x509.KeyUsagesExtension);
    if (!ku || !(ku.usages & x509.KeyUsageFlags.digitalSignature)) errors.push(`The ${what} certificate is not valid for digital signatures`);
    if (timestamping) {
      const eku = leaf.getExtension(x509.ExtendedKeyUsageExtension);
      if (!eku || !eku.usages.includes(x509.ExtendedKeyUsage.timeStamping)) errors.push('The certificate is not a time-stamping certificate');
    }
    const certDid = leaf.getExtension(x509.SubjectAlternativeNameExtension)?.names.items.find((x) => x.type === 'url')?.value;
    if (certDid !== did) errors.push(`The ${what} certificate does not belong to the identity named in the signature`);
    return leaf;
  }

  /** The notary office signs (organization seal). The key is held apart from the notary, like a CA-held office certificate. */
  async signAsOrg(notaryId: string, payload: OrgSealPayload): Promise<OrgSealEnvelope> {
    await this.init();
    const key = this.orgKeys.get(notaryId);
    const cert = this.orgCerts.get(notaryId);
    if (!key || !cert) throw new Error('No office certificate for this notary');
    const sig = await subtle.sign(SIGN_ALG, key, Buffer.from(JSON.stringify(sortKeys(payload)), 'utf8'));
    return { alg: 'ECDSA-P256-SHA256', payload, signature: hex(sig), certChain: [pemOf(cert)] };
  }

  orgDidOf(notaryId: string) {
    return `did:org:${notaryId}`;
  }

  async validateOrgSeal(
    env: OrgSealEnvelope,
    expected: { requestId: string; docHash: string; profileHash: string; partiesRoot: string },
  ): Promise<CaValidation> {
    await this.init();
    const errors: string[] = [];
    try {
      if (env?.alg !== 'ECDSA-P256-SHA256' || !env.payload || !/^[0-9a-f]{128}$/.test(env.signature || '')) return { valid: false, errors: ['Malformed organization seal'] };
      const p = env.payload;
      const leaf = await this.checkLeaf(env.certChain, p.caProvider, p.orgDid, new Date(p.signedAt), errors, 'organization');
      if (leaf) {
        const pub = await leaf.publicKey.export(KEY_ALG, ['verify']);
        if (!(await subtle.verify(SIGN_ALG, pub, Buffer.from(env.signature, 'hex'), Buffer.from(JSON.stringify(sortKeys(p)), 'utf8')))) {
          errors.push('Organization seal does not match the signed content');
        }
      }
      for (const k of ['requestId', 'docHash', 'profileHash', 'partiesRoot'] as const) {
        if (p[k] !== expected[k]) errors.push(`Organization seal is for a different ${k}`);
      }
      return { valid: errors.length === 0, errors, caProvider: normalizeCa(p.caProvider), signer: leaf ? { subject: leaf.subject, did: p.orgDid, serial: leaf.serialNumber, notBefore: leaf.notBefore.toISOString(), notAfter: leaf.notAfter.toISOString() } : undefined };
    } catch (e: any) {
      this.logger.warn(`Organization seal validation error: ${e.message}`);
      return { valid: false, errors: [...errors, 'Organization seal could not be validated'] };
    }
  }

  /** Simulated RFC 3161: the TSA signs (digest, time, serial). The digest is sha256 of the signature being time-stamped. */
  async timestamp(digest: string): Promise<TimestampToken> {
    await this.init();
    const payload = {
      v: 1 as const,
      digest,
      genTime: new Date().toISOString(),
      serial: hex(webcrypto.getRandomValues(new Uint8Array(8))),
      tsa: 'did:tsa:simulated',
      caProvider: 'VNPT-CA',
    };
    const sig = await subtle.sign(SIGN_ALG, this.tsaKey, Buffer.from(JSON.stringify(sortKeys(payload)), 'utf8'));
    return { alg: 'ECDSA-P256-SHA256', payload, signature: hex(sig), certChain: [pemOf(this.tsaCert)] };
  }

  /** `notBefore` is the time of the signature being stamped: a token older than the signature is a forgery. */
  async validateTimestamp(token: TimestampToken, expected: { digest: string; notBefore: string }): Promise<CaValidation & { genTime?: string }> {
    await this.init();
    const errors: string[] = [];
    try {
      if (token?.alg !== 'ECDSA-P256-SHA256' || !token.payload || !/^[0-9a-f]{128}$/.test(token.signature || '')) return { valid: false, errors: ['Malformed time-stamp token'] };
      const p = token.payload;
      const at = new Date(p.genTime);
      const leaf = await this.checkLeaf(token.certChain, p.caProvider, p.tsa, at, errors, 'time-stamp', true);
      if (leaf) {
        const pub = await leaf.publicKey.export(KEY_ALG, ['verify']);
        if (!(await subtle.verify(SIGN_ALG, pub, Buffer.from(token.signature, 'hex'), Buffer.from(JSON.stringify(sortKeys(p)), 'utf8')))) {
          errors.push('Time-stamp token does not match its content');
        }
      }
      if (p.digest !== expected.digest) errors.push('Time-stamp is for a different signature');
      if (!(at.getTime() >= new Date(expected.notBefore).getTime())) errors.push('Time-stamp is earlier than the signature it stamps');
      if (at.getTime() > Date.now() + 5 * 60_000) errors.push('Time-stamp is in the future');
      return { valid: errors.length === 0, errors, genTime: p.genTime, caProvider: normalizeCa(p.caProvider) };
    } catch (e: any) {
      this.logger.warn(`Time-stamp validation error: ${e.message}`);
      return { valid: false, errors: [...errors, 'Time-stamp could not be validated'] };
    }
  }

  /** Revoke a notary's certificate (e.g. licence withdrawn). Signatures made after revocation stop validating. */
  async revokeNotaryCertificate(notaryId: string): Promise<void> {
    await this.init();
    const cert = this.notaryCerts.get(notaryId);
    if (!cert) return;
    if (!this.store.revokedSerials.includes(cert.serialNumber)) {
      this.store.revokedSerials.push(cert.serialNumber);
      fs.writeFileSync(this.storePath, JSON.stringify(this.store, null, 2), { mode: 0o600 });
    }
  }

  /**
   * Independently validate an envelope. `expected` pins the facts the signature must be about, so a valid
   * signature over some other document or video cannot be replayed onto this request.
   */
  async validateEnvelope(
    envelope: CaEnvelope,
    expected: { requestId: string; docHash: string; videoSessionHash: string; citizenDid?: string; profileHash?: string; partiesRoot?: string; orgSealHash?: string },
  ): Promise<CaValidation> {
    await this.init();
    const errors: string[] = [];
    try {
      if (envelope?.alg !== 'ECDSA-P256-SHA256' || !envelope.payload || !/^[0-9a-f]{128}$/.test(envelope.signature || '')) {
        return { valid: false, errors: ['Malformed signature envelope'] };
      }
      const p = envelope.payload;
      if (!Array.isArray(envelope.certChain) || envelope.certChain.length < 1) {
        return { valid: false, errors: ['Missing signer certificate'] };
      }

      const leaf = new x509.X509Certificate(envelope.certChain[0]);
      const signedAt = new Date(p.signedAt);
      if (isNaN(signedAt.getTime())) errors.push('Invalid signing time');

      // 1. chain: the leaf must be issued by one of OUR trusted roots (never one carried by the envelope)
      const caKey = normalizeCa(p.caProvider);
      const root = this.roots.get(caKey);
      if (!root) {
        errors.push('Unknown certificate authority');
      } else {
        if (leaf.issuer !== root.subject) errors.push('Certificate was not issued by the stated CA');
        if (!(await leaf.verify({ publicKey: root.publicKey, signatureOnly: true }))) {
          errors.push('Certificate signature does not verify against the CA root');
        }
        if (!(signedAt >= root.notBefore && signedAt <= root.notAfter)) errors.push('CA root was not valid at signing time');
      }

      // 2. leaf: validity at signing time, revocation, usage
      if (!(signedAt >= leaf.notBefore && signedAt <= leaf.notAfter)) errors.push('Signer certificate was not valid at signing time');
      if (this.store.revokedSerials.includes(leaf.serialNumber)) errors.push('Signer certificate has been revoked');
      const bc = leaf.getExtension(x509.BasicConstraintsExtension);
      if (bc?.ca) errors.push('Signer certificate is a CA certificate');
      const ku = leaf.getExtension(x509.KeyUsagesExtension);
      if (!ku || !(ku.usages & x509.KeyUsageFlags.digitalSignature)) errors.push('Certificate is not valid for digital signatures');

      // 3. the signer is the notary named in the payload
      const san = leaf.getExtension(x509.SubjectAlternativeNameExtension);
      const certDid = san?.names.items.find((n) => n.type === 'url')?.value;
      if (certDid !== p.notaryDid) errors.push('Certificate does not belong to the notary named in the signature');

      // 4. the signature itself
      const pub = await leaf.publicKey.export(KEY_ALG, ['verify']);
      const okSig = await subtle.verify(SIGN_ALG, pub, Buffer.from(envelope.signature, 'hex'), canonicalPayload(p));
      if (!okSig) errors.push('Signature does not match the signed content');

      // 5. what was signed is exactly this request
      if (p.requestId !== expected.requestId) errors.push('Signature is for a different request');
      if (p.docHash !== expected.docHash) errors.push('Signature is for a different document');
      if (p.videoSessionHash !== expected.videoSessionHash) errors.push('Signature is for a different video session');
      if (expected.citizenDid && p.citizenDid !== expected.citizenDid) errors.push('Signature is for a different citizen');
      if (expected.profileHash && p.profileHash !== expected.profileHash) errors.push('Signature is for different rules (profile)');
      if (expected.partiesRoot && p.partiesRoot !== expected.partiesRoot) errors.push('Signature is for different parties');
      if (expected.orgSealHash && p.orgSealHash !== expected.orgSealHash) errors.push('Signature does not cover this organization seal');

      return {
        valid: errors.length === 0,
        errors,
        caProvider: caKey,
        signer: {
          subject: leaf.subject,
          did: certDid,
          serial: leaf.serialNumber,
          notBefore: leaf.notBefore.toISOString(),
          notAfter: leaf.notAfter.toISOString(),
        },
      };
    } catch (e: any) {
      this.logger.warn(`CA envelope validation error: ${e.message}`);
      return { valid: false, errors: [...errors, 'Signature could not be validated'] };
    }
  }
}
