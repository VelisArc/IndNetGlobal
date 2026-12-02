import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { CarbonEmission } from './entities/carbon-emission.entity';
import { CarbonAccountingController } from './carbon-accounting.controller';
import { CarbonAccountingService } from './carbon-accounting.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([CarbonEmission]),
  ],
  controllers: [CarbonAccountingController],
  providers: [CarbonAccountingService],
  exports: [CarbonAccountingService],
})
export class CarbonAccountingModule {}
