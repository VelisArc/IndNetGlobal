import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { DataLineageNode, DataLineageEdge } from './entities/data-lineage-node.entity';
import { DataLineageService } from './services/data-lineage.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([DataLineageNode, DataLineageEdge]),
  ],
  providers: [DataLineageService],
  exports: [DataLineageService],
})
export class DataLineageModule {}