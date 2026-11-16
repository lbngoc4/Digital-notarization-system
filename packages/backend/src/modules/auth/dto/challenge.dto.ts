import { Transform } from 'class-transformer';
import { IsEthereumAddress, IsString, Matches, MaxLength } from 'class-validator';

/** 0xAB.. and 0xab.. are the same bytes32 on-chain, so they must be the same string everywhere else. */
export const lowerCase = () => Transform(({ value }) => (typeof value === 'string' ? value.toLowerCase() : value));

export const DID_PATTERN = /^did:[a-z0-9]{1,32}:[A-Za-z0-9._:%-]{1,200}$/;
export const DOC_HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/;
export const DOC_TYPE_PATTERN = /^[A-Z0-9_]{1,64}$/;

export class ChallengeDto {
  @IsEthereumAddress()
  citizenAddress: string;

  @IsString()
  @Matches(DID_PATTERN, { message: 'citizenDid must be a DID' })
  citizenDid: string;

  @lowerCase()
  @IsString()
  @Matches(DOC_HASH_PATTERN, { message: 'docHash must be a 0x-prefixed SHA-256 hash' })
  docHash: string;

  @IsString()
  @MaxLength(64)
  @Matches(DOC_TYPE_PATTERN, { message: 'documentType must be UPPER_SNAKE_CASE' })
  documentType: string;
}
