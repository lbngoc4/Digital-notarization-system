import { IsObject, IsString } from 'class-validator';

export class VerifyVCDto {
  @IsObject()
  credential: any;
}

export class GenerateProofDto {
  @IsString()
  citizenDid: string;
  
  @IsString()
  citizenId: string;
  
  @IsString()
  accessToken: string; // BNeID access token
}
