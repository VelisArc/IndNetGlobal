import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { OperationsModule } from '../operations/operations.module';
import { User } from '../iam/entities/user.entity';
import { WarrantyPlan } from './entities/warranty.entity';
import { WarrantyRegistration } from './entities/warranty.entity';
import { WarrantyServiceTicket } from './entities/warranty.entity';
import { WarrantyController } from './warranty.controller';
import { WarrantyService } from './warranty.service';

@Module({
  imports: [
    AuditModule,
    OperationsModule,
    TypeOrmModule.forFeature([WarrantyPlan, WarrantyRegistration, WarrantyServiceTicket, User]),
  ],
  controllers: [WarrantyController],
  providers: [WarrantyService],
  exports: [WarrantyService],
})
export class WarrantyModule {}