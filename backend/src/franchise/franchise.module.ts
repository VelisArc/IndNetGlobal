import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  FranchiseCompliance,
  FranchiseEvent,
  FranchiseRegion,
  FranchiseRoyalty,
  Franchisee,
} from './entities';
import { FranchiseController } from './franchise.controller';
import { FranchiseService } from './franchise.service';

/** Franchise network, royalties, compliance and territory performance. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      FranchiseRegion,
      Franchisee,
      FranchiseRoyalty,
      FranchiseCompliance,
      FranchiseEvent,
    ]),
  ],
  controllers: [FranchiseController],
  providers: [FranchiseService],
  exports: [FranchiseService],
})
export class FranchiseModule {}