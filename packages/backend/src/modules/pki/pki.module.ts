import { Module } from '@nestjs/common';
import { PKIService } from './pki.service';

@Module({
  providers: [PKIService],
  exports: [PKIService]
})
export class PKIModule {}
