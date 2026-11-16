import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDefined,
  IsEthereumAddress,
  IsObject,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  Validate,
  ValidateNested,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { DID_PATTERN, DOC_HASH_PATTERN, DOC_TYPE_PATTERN, lowerCase } from '../../auth/dto/challenge.dto';

const FIELD_ELEMENT = /^\d{1,80}$/;

/** Shape of a snarkjs Groth16 proof: every coordinate is a decimal field-element string. */
@ValidatorConstraint({ name: 'groth16Proof', async: false })
export class Groth16ProofShape implements ValidatorConstraintInterface {
  validate(p: any) {
    const nums = (v: any, n: number) => Array.isArray(v) && v.length === n && v.every((x) => typeof x === 'string' && FIELD_ELEMENT.test(x));
    return (
      !!p &&
      typeof p === 'object' &&
      nums(p.pi_a, 3) &&
      Array.isArray(p.pi_b) && p.pi_b.length === 3 && p.pi_b.every((row: any) => nums(row, 2)) &&
      nums(p.pi_c, 3) &&
      (p.protocol === undefined || p.protocol === 'groth16') &&
      (p.curve === undefined || p.curve === 'bn128')
    );
  }
  defaultMessage(_a: ValidationArguments) {
    return 'proof must be a Groth16 proof (pi_a, pi_b, pi_c as decimal strings)';
  }
}

export class ZkpProofDto {
  @Validate(Groth16ProofShape)
  proof: Record<string, any>;

  /** [issuerAx, issuerAy, currentYear, minAge, commitment, holderAddress, didHash] */
  @IsArray()
  @ArrayMinSize(7)
  @ArrayMaxSize(7)
  @Matches(FIELD_ELEMENT, { each: true, message: 'publicSignals must be decimal strings' })
  publicSignals: string[];
}

export class InitiateRequestDto {
  @IsString()
  @Matches(DID_PATTERN, { message: 'citizenDid must be a DID' })
  citizenDid: string;

  @IsEthereumAddress()
  citizenAddress: string;

  @lowerCase()
  @IsString()
  @Matches(DOC_HASH_PATTERN, { message: 'docHash must be a 0x-prefixed SHA-256 hash' })
  docHash: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  docName: string;

  @IsString()
  @Matches(DOC_TYPE_PATTERN, { message: 'documentType must be UPPER_SNAKE_CASE' })
  documentType: string;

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
