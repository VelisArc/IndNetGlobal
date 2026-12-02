import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { Incident } from './entities/incident.entity';
import { Problem } from './entities/problem.entity';
import { Change } from './entities/change.entity';
import { ItsmController } from './itsm.controller';
import { ItsmService } from './itsm.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([Incident, Problem, Change]),
  ],
  controllers: [ItsmController],
  providers: [ItsmService],
  exports: [ItsmService],
})
export class ItsmModule {}
