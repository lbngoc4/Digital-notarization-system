import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDefined,
  IsEthereumAddress,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { DID_PATTERN, DOC_HASH_PATTERN, lowerCase } from '../../auth/dto/challenge.dto';
import { ZkpProofDto } from '../../notarization/dto/initiate-request.dto';

export class InviteDto {
  @IsString()
  @Matches(/^[A-Z][A-Z0-9_]{0,31}$/, { message: 'role must be UPPER_SNAKE_CASE' })
  role: string;

  @IsEthereumAddress()
  address: string;
}

/** The wallet proof, the BNeID credential and the age proof of ONE person: what every party presents when taking a seat. */
export class PartyEvidenceDto {
  @IsString()
  @Matches(DID_PATTERN, { message: 'citizenDid must be a DID' })
  citizenDid: string;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => ZkpProofDto)
  zkpProof: ZkpProofDto;

  /** BNeID credential: its signature, issuer, expiry and subject are verified by the service */
  @IsObject()
  vc: Record<string, any>;

  /** Single-use nonce from POST /auth/citizen/challenge and the wallet's EIP-712 signature over it */
  @IsString()
  @Matches(/^[0-9a-f]{32}$/, { message: 'nonce is invalid' })
  nonce: string;

  @IsString()
  @Matches(/^0x[0-9a-fA-F]{130}$/, { message: 'walletSignature must be a 65-byte hex signature' })
  walletSignature: string;
}

export class CreateCaseDto extends PartyEvidenceDto {
  /** The kind of transaction (a case profile), for example POA */
  @IsString()
  @Matches(/^[A-Z0-9_]{1,32}$/, { message: 'profileId must be UPPER_SNAKE_CASE' })
  profileId: string;

  @lowerCase()
  @IsString()
  @Matches(DOC_HASH_PATTERN, { message: 'docHash must be a 0x-prefixed SHA-256 hash' })
  docHash: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  docName: string;

  /** The asset the transaction is about (profiles that have one): a plot or certificate number */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  assetRef?: string;

  /** How the case is conducted; the profile decides which channels are allowed (default: direct electronic) */
  @IsOptional()
  @IsIn(['IN_PERSON', 'E_DIRECT', 'E_REMOTE'])
  channel?: 'IN_PERSON' | 'E_DIRECT' | 'E_REMOTE';

  /** Urgent case: the certificate is valid only for the profile's urgent period (a will of someone in danger of death) */
  @IsOptional()
  @IsBoolean()
  urgent?: boolean;

  /** A witness must take part (the testator cannot read or sign) */
  @IsOptional()
  @IsBoolean()
  needsWitness?: boolean;

  /** This case amends or cancels an issued certificate: its id and what it does */
  @IsOptional()
  @IsString()
  @Matches(/^[0-9a-f-]{36}$/, { message: 'amendsCaseId must be a case id' })
  amendsCaseId?: string;

  @IsOptional()
  @IsIn(['AMEND', 'CANCEL'])
  amendKind?: 'AMEND' | 'CANCEL';

  /** Optional end of validity (ISO-8601), within the profile's cap */
  @IsOptional()
  @IsISO8601()
  expiresAt?: string;

  /** Every party, in the order of the profile's roles. The FIRST one is the person opening the case. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(16)
  @ValidateNested({ each: true })
  @Type(() => InviteDto)
  parties: InviteDto[];
}

export class JoinCaseDto extends PartyEvidenceDto {
  @IsEthereumAddress()
  citizenAddress: string;
}

export class PartySignatureDto {
  @IsString()
  @Matches(/^0x[0-9a-fA-F]{130}$/, { message: 'signature must be a 65-byte hex signature' })
  signature: string;

  /** Signature over the list of page hashes: required by profiles that sign page by page */
  @IsOptional()
  @IsString()
  @Matches(/^0x[0-9a-fA-F]{130}$/, { message: 'pagesSignature must be a 65-byte hex signature' })
  pagesSignature?: string;
}

export class ComplaintDto {
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  text: string;

  /** How the notary can reach the person */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  contact?: string;
}

export class ResolveComplaintDto {
  @IsIn(['DISMISSED', 'UPHELD'])
  outcome: 'DISMISSED' | 'UPHELD';

  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  note: string;
}

export class ConfirmNoticeDto {
  /** Where the notice was posted (the commune's board, its web page) */
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  location: string;
}

export class CorrectionDto {
  /** What was wrong and how it is put right (a technical error: a typo, a wrong number; never a change of substance) */
  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  text: string;
}

export class CopyDto {
  /** Needed when the notary (not a party) asks for the copy */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CourtRevokeDto {
  /** The court decision that orders the revocation (number, court, date) */
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  courtDecision: string;

  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  reason: string;
}

export class AttestDto {
  /** What the notary states: CAPACITY or FREE_WILL (the profile lists the ones it requires) */
  @IsString()
  @Matches(/^[A-Z_]{3,30}$/)
  kind: string;

  /** false refuses the case (the reason is then required) */
  @IsBoolean()
  passed: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class RejectCaseDto {
  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  reason: string;
}
