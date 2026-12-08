import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WaterWithdrawal } from './entities/water-withdrawal.entity';
import { WaterStewardshipController } from './water-stewardship.controller';
import { WaterStewardshipService } from './water-stewardship.service';

@Module({
  imports: [AuditModule, TypeOrmModule.forFeature([WaterWithdrawal])],
  controllers: [WaterStewardshipController],
  providers: [WaterStewardshipService],
  exports: [WaterStewardshipService],
})
export class WaterStewardshipModule {}
