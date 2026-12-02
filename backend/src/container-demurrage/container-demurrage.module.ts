import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { Container, ContainerEvent, DemurrageAccrual } from './entities';
import { ContainerDemurrageController } from './container-demurrage.controller';
import { ContainerDemurrageService } from './container-demurrage.service';

/** Container demurrage & detention exposure with free-time and per-diem terms. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([Container, ContainerEvent, DemurrageAccrual]),
  ],
  controllers: [ContainerDemurrageController],
  providers: [ContainerDemurrageService],
  exports: [ContainerDemurrageService],
})
export class ContainerDemurrageModule {}