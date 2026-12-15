import { IsBoolean, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class NotaryWalletDto {
  @IsString()
  @Matches(/^0x[0-9a-fA-F]{40}$/, { message: 'address must be a wallet address (0x + 40 hex characters)' })
  address: string;
}

export class ActiveDto {
  @IsBoolean()
  active: boolean;
}

export class RevokeDto {
  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  reason: string;
}
