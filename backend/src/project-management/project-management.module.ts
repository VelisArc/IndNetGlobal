import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PmProject, PmSprint, PmTask } from './entities/pm-entities';
import { PmService } from './services/pm.service';
import { PmController } from './pm.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([PmProject, PmTask, PmSprint]),
    AuditModule,
    NotificationsModule,
  ],
  providers: [PmService],
  controllers: [PmController],
  exports: [PmService],
})
export class PmModule {}
