import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { WorkingCapitalProgram } from './entities/working-capital-program.entity';
import { WorkingCapitalController } from './working-capital.controller';
import { WorkingCapitalService } from './working-capital.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([WorkingCapitalProgram]),
  ],
  controllers: [WorkingCapitalController],
  providers: [WorkingCapitalService],
  exports: [WorkingCapitalService],
})
export class WorkingCapitalModule {}
