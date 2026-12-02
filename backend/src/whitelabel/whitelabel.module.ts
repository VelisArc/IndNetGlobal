import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  WhitelabelDomain,
  WhitelabelEmailConfig,
} from './entities/whitelabel-entities';
import { WhitelabelService } from './services/whitelabel.service';
import { WhitelabelController } from './whitelabel.controller';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([WhitelabelDomain, WhitelabelEmailConfig]),
  ],
  providers: [WhitelabelService],
  controllers: [WhitelabelController],
  exports: [WhitelabelService],
})
export class WhitelabelModule {}
