import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { DID_PATTERN, DOC_HASH_PATTERN, lowerCase } from '../auth/dto/challenge.dto';

/** What a signed paper may be for a signature certification, and what it may never be. */
export const SIGNATURE_ALLOWED = ['APPLICATION', 'DECLARATION', 'COMMITMENT', 'PERSONAL_PAPER'];
export const SIGNATURE_BLOCKED = ['CONTRACT', 'TRANSACTION', 'WILL', 'POWER_OF_ATTORNEY', 'PROPERTY_TRANSFER'];

export class CertifyCopyDto {
  @lowerCase()
  @IsString()
  @Matches(DOC_HASH_PATTERN, { message: 'docHash must be a 0x-prefixed SHA-256 hash' })
  docHash: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  docName: string;

  @IsInt()
  @Min(1)
  @Max(1000)
  pageCount: number;

  /** The notary compared the copy with the ORIGINAL in front of them */
  @IsBoolean()
  originalSighted: boolean;
}

export class CertifySignatureDto {
  @lowerCase()
  @IsString()
  @Matches(DOC_HASH_PATTERN, { message: 'docHash must be a 0x-prefixed SHA-256 hash' })
  docHash: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  docName: string;

  @IsIn([...SIGNATURE_ALLOWED, ...SIGNATURE_BLOCKED])
  documentKind: string;

  @IsString()
  @Matches(DID_PATTERN, { message: 'signerDid must be a DID' })
  signerDid: string;

  /** The person signed in front of the notary */
  @IsBoolean()
  signedInPresence: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
