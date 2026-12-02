import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  BIDashboard,
  BIWidget,
  BIDataSource,
  BIReport,
  BIAlert,
} from './entities/bi-dashboard.entity';
import { BIDashboardService } from './services/bi-dashboard.service';
import { BIDashboardController } from './controllers/bi-dashboard.controller';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      BIDashboard,
      BIWidget,
      BIDataSource,
      BIReport,
      BIAlert,
    ]),
  ],
  providers: [BIDashboardService],
  controllers: [BIDashboardController],
  exports: [BIDashboardService],
})
export class AdvancedBIPlatformModule {}