import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { StatusIncident, StatusComponent } from './entities/status-incident.entity';
import { StatusPageController } from './status-page.controller';
import { StatusPageService } from './status-page.service';

@Module({
  imports: [AuditModule, TypeOrmModule.forFeature([StatusIncident, StatusComponent])],
  controllers: [StatusPageController],
  providers: [StatusPageService],
  exports: [StatusPageService],
})
export class StatusPageModule {}
