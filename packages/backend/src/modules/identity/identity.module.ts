import { Module } from '@nestjs/common';
import { IdentityService } from './identity.service';
import { IdentityController } from './identity.controller';
import { ZkpService } from './zkp.service';

@Module({
  providers: [IdentityService, ZkpService],
  controllers: [IdentityController],
  exports: [IdentityService, ZkpService]
})
export class IdentityModule {}
