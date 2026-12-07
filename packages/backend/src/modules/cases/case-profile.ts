import { id as keccakId, keccak256, AbiCoder, getAddress } from 'ethers';

/**
 * A case profile is the rule set of one kind of transaction. It is DATA: the code that runs a case reads it and
 * does not hard-code the law. The parts that must hold no matter what the backend does (roles and their
 * numbers, signing order, signatures, validity cap) are registered on-chain together with a hash of the whole
 * profile, so a certificate can prove which rules (which version) it was issued under.
 *
 * A profile is immutable once it is registered: any change is a NEW version (a new id on-chain). That is why
 * `version` is part of the hash and of the on-chain id.
 */
export type Channel = 'IN_PERSON' | 'E_DIRECT' | 'E_REMOTE';

/** On-chain channel number (0 in person, 1 direct electronic, 2 remote) and the bit mask of a list of channels */
export const CHANNEL_INDEX: Record<Channel, number> = { IN_PERSON: 0, E_DIRECT: 1, E_REMOTE: 2 };
export const channelMask = (channels: Channel[]) => channels.reduce((m, c) => m | (1 << CHANNEL_INDEX[c]), 0);

export interface RoleRule {
  /** Upper-snake name; on-chain it is keccak256(name) */
  name: string;
  label: string;
  min: number;
  max: number;
}

export interface CaseProfile {
  /** Short stable code, UPPER_SNAKE_CASE (also what a client sends as the transaction type) */
  id: string;
  version: number;
  /** Becomes the document type on the certificate */
  name: string;
  description: string;
  /** Sources of the rules, see docs/NOTARIZATION-CASES-V2.md (labels there say how firmly each was verified) */
  legalBasis: string[];
  roles: RoleRule[];
  /** SEQUENTIAL: parties sign in the order of the roles, then the order they were listed */
  signing: 'SEQUENTIAL' | 'PARALLEL';
  /** Every party signs the document hash itself before the notary seals */
  partySignatures: boolean;
  /** Longest allowed validity of the certificate in days; 0 = no cap */
  maxValidityDays: number;
  /** Channels the profile may run in. Enforced on-chain when the case is opened (a will is never remote) */
  channels: Channel[];
  requiredDocuments: string[];
  /**
   * The asset the transaction is about (a land plot, a flat). When present the case must name it, the asset is
   * locked on-chain for as long as the case is open (one asset, one notarization at a time, whatever the document),
   * and the registry is consulted (status, restraint, mortgage, owners).
   */
  assetRef?: { kind: string; label: string; /** roles that must be recorded owners of the asset */ ownerRoles: string[] };
  /** Outside checks the notary's step relies on (simulated sources, see AssetRegistryService) */
  externalChecks?: string[];
  /** Every party acknowledges each page of the document (a signature over the list of page hashes) */
  signPerPage?: boolean;
  /** The token and the public verification page show no document type, no DID, no asset, no parties (a will) */
  sealedRecord?: boolean;
  /**
   * The notary must record each of these as passed before sealing; recording one as failed refuses the case.
   * CAPACITY: the person understands what they are doing. FREE_WILL: no coercion, threat or deceit.
   */
  requiredAttestations?: string[];
  /** A witness is mandatory when the opener says the testator cannot read or sign (the seats are WITNESS) */
  witnessRole?: string;
  /** When the case is marked urgent (testator in danger of death) the certificate is valid for this many days only */
  urgentValidityDays?: number;
  /**
   * A public notice before the notary may seal: this many days after the case is opened (the contract enforces it,
   * counting from the opening), a confirmation that it was posted, and no open complaint.
   */
  noticePeriodDays?: number;
  /** Roles that must all agree to amend or cancel (default: everyone who signed). A will is the testator's alone. */
  amendRoles?: string[];
  /** Years the record must be kept (informative: storage policy is not enforced yet) */
  retentionYears: number;
}

export const CASE_PROFILES: CaseProfile[] = [
  {
    id: 'POA',
    version: 1,
    name: 'POWER_OF_ATTORNEY',
    description: 'Hợp đồng ủy quyền: bên ủy quyền và bên được ủy quyền cùng ký; bên ủy quyền ký trước.',
    legalBasis: ['Luật Công chứng 2024, Điều 57 (hợp đồng ủy quyền), Điều 53 (sửa đổi, hủy bỏ)', 'NĐ 104/2025/NĐ-CP, Điều 46, 52'],
    roles: [
      { name: 'PRINCIPAL', label: 'Bên ủy quyền', min: 1, max: 1 },
      { name: 'AGENT', label: 'Bên được ủy quyền', min: 1, max: 1 },
    ],
    signing: 'SEQUENTIAL',
    partySignatures: true,
    maxValidityDays: 0,
    channels: ['IN_PERSON', 'E_DIRECT', 'E_REMOTE'],
    requiredDocuments: ['Giấy tờ tùy thân của các bên', 'Giấy tờ chứng minh quyền của bên ủy quyền đối với nội dung ủy quyền'],
    retentionYears: 10,
  },
  {
    id: 'REAL_ESTATE_SALE',
    version: 1,
    name: 'REAL_ESTATE_SALE',
    description: 'Hợp đồng mua bán bất động sản: bên bán (một hoặc hai người, ví dụ vợ chồng cùng đứng tên) và bên mua (một hoặc hai người); mọi bên ký từng trang.',
    legalBasis: ['Luật Công chứng 2024, Điều 42 (hồ sơ, từ chối), Điều 44 (niêm yết/ngăn chặn), Điều 66 (hợp đồng, giao dịch về bất động sản)', 'NĐ 104/2025/NĐ-CP, Điều 46, 52'],
    roles: [
      { name: 'SELLER', label: 'Bên bán', min: 1, max: 2 },
      { name: 'BUYER', label: 'Bên mua', min: 1, max: 2 },
    ],
    signing: 'PARALLEL',
    partySignatures: true,
    maxValidityDays: 0,
    channels: ['IN_PERSON', 'E_DIRECT'],
    requiredDocuments: ['Giấy tờ tùy thân của các bên', 'Giấy chứng nhận quyền sử dụng đất, quyền sở hữu nhà ở và tài sản khác gắn liền với đất', 'Giấy tờ về tình trạng hôn nhân khi tài sản là tài sản chung của vợ chồng'],
    assetRef: { kind: 'LAND', label: 'Số thửa / số giấy chứng nhận', ownerRoles: ['SELLER'] },
    externalChecks: ['ASSET_REGISTRY'],
    signPerPage: true,
    retentionYears: 30,
  },
  {
    id: 'WILL',
    version: 1,
    name: 'WILL',
    description: 'Di chúc: người lập di chúc tự đến, không ủy quyền; người làm chứng chỉ bắt buộc khi người lập di chúc không đọc hoặc không ký được; công chứng viên phải xác nhận năng lực và ý chí tự nguyện trước khi ký; kênh từ xa bị cấm.',
    legalBasis: ['Luật Công chứng 2024, Điều 58 (công chứng di chúc)', 'NĐ 104/2025/NĐ-CP, Điều 48(2) (không công chứng điện tử di chúc)', 'Bộ luật Dân sự 2015, Điều 630 (di chúc hợp pháp: minh mẫn, tự nguyện)'],
    roles: [
      { name: 'TESTATOR', label: 'Người lập di chúc', min: 1, max: 1 },
      { name: 'WITNESS', label: 'Người làm chứng', min: 0, max: 2 },
    ],
    signing: 'SEQUENTIAL',
    partySignatures: true,
    maxValidityDays: 0,
    channels: ['IN_PERSON', 'E_DIRECT'],
    requiredDocuments: ['Giấy tờ tùy thân của người lập di chúc', 'Giấy tờ chứng minh quyền sở hữu tài sản định để lại (nếu di chúc nêu tài sản cụ thể)'],
    sealedRecord: true,
    requiredAttestations: ['CAPACITY', 'FREE_WILL'],
    witnessRole: 'WITNESS',
    amendRoles: ['TESTATOR'],
    urgentValidityDays: 90,
    retentionYears: 0, // [Chưa có] the sources consulted give no retention period for a will
  },
  {
    id: 'INHERITANCE_DIVISION',
    version: 1,
    name: 'INHERITANCE_DIVISION',
    description: 'Văn bản thỏa thuận phân chia di sản: mọi người thừa kế cùng ký, sau thời hạn niêm yết 15 ngày; khiếu nại trong thời hạn niêm yết làm tạm dừng ca.',
    legalBasis: ['Luật Công chứng 2024, Điều 59 (công chứng văn bản thỏa thuận phân chia di sản)', 'NĐ 104/2025/NĐ-CP, Điều 44 (niêm yết)'],
    roles: [{ name: 'HEIR', label: 'Người thừa kế', min: 2, max: 8 }],
    signing: 'PARALLEL',
    partySignatures: true,
    maxValidityDays: 0,
    channels: ['IN_PERSON', 'E_DIRECT'],
    requiredDocuments: ['Giấy chứng tử của người để lại di sản', 'Giấy tờ chứng minh quan hệ với người để lại di sản', 'Giấy tờ về di sản'],
    assetRef: { kind: 'ESTATE', label: 'Số giấy chứng tử của người để lại di sản', ownerRoles: ['HEIR'] },
    externalChecks: ['DEATH_CERT', 'KINSHIP'],
    signPerPage: true,
    noticePeriodDays: 15,
    retentionYears: 0, // [Chưa có] the sources consulted give no retention period
  },
];

export const findProfile = (id: string): CaseProfile | undefined => CASE_PROFILES.find((p) => p.id === id);

const sortKeys = (o: any): any =>
  typeof o !== 'object' || o === null
    ? o
    : Array.isArray(o)
      ? o.map(sortKeys)
      : Object.keys(o).sort().reduce((r: any, k) => ((r[k] = sortKeys(o[k])), r), {});

/** On-chain id of a profile version */
export const profileKey = (p: Pick<CaseProfile, 'id' | 'version'>) => keccakId(`${p.id}@${p.version}`);
/** Hash of the whole rule set (canonical JSON): this is what the certificate commits to */
export const profileHash = (p: CaseProfile) => keccakId(JSON.stringify(sortKeys(p)));
/** On-chain id of a role */
export const roleKey = (name: string) => keccakId(name);

// ---- parties root (must equal NotarizationWorkflow._partiesRoot) ---------------------------------

export interface PartyLeaf {
  address: string;
  role: string; // role NAME
  commitment: string; // decimal field element from the party's ZK proof
}

const toBytes32 = (decimal: string) => '0x' + BigInt(decimal).toString(16).padStart(64, '0');

export const partyLeaf = (p: PartyLeaf) =>
  keccak256(AbiCoder.defaultAbiCoder().encode(['address', 'bytes32', 'bytes32'], [getAddress(p.address), roleKey(p.role), toBytes32(p.commitment)]));

/** Binary Merkle root over the party leaves, sorted-pair hashing, an odd node is carried up unchanged */
export function partiesRoot(parties: PartyLeaf[]): string {
  if (parties.length === 0) throw new Error('A case has at least one party');
  let layer = parties.map(partyLeaf);
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      if (i + 1 === layer.length) {
        next.push(layer[i]);
      } else {
        const [a, b] = BigInt(layer[i]) < BigInt(layer[i + 1]) ? [layer[i], layer[i + 1]] : [layer[i + 1], layer[i]];
        next.push(keccak256('0x' + a.slice(2) + b.slice(2)));
      }
    }
    layer = next;
  }
  return layer[0];
}

/** Which profile rules the listed parties would break, or null. Mirrors the contract so clients get a clear message first. */
export function checkParties(profile: CaseProfile, parties: { role: string; address: string }[]): string | null {
  if (parties.length === 0) return 'A case needs at least one party';
  const index = (role: string) => profile.roles.findIndex((r) => r.name === role);
  const counts = new Array(profile.roles.length).fill(0);
  let last = 0;
  const seen = new Set<string>();
  for (const p of parties) {
    const r = index(p.role);
    if (r < 0) return `Role ${p.role} does not exist in profile ${profile.id}`;
    if (r < last) return 'Parties must be listed in the order of the roles of the profile';
    last = r;
    counts[r]++;
    const a = p.address.toLowerCase();
    if (seen.has(a)) return 'The same wallet cannot be listed twice';
    seen.add(a);
  }
  for (let r = 0; r < profile.roles.length; r++) {
    const rule = profile.roles[r];
    if (counts[r] < rule.min || counts[r] > rule.max) {
      return `${rule.label} (${rule.name}): ${rule.min === rule.max ? rule.min : `${rule.min}–${rule.max}`} required, ${counts[r]} given`;
    }
  }
  return null;
}
