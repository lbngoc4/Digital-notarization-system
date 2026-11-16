import { IsObject, IsString } from 'class-validator';

export class VerifyVCDto {
  @IsObject()
  credential: any;
}
