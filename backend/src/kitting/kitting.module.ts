import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  AssemblyLine,
  AssemblyOrder,
  Kit,
  KitComponent,
  KitEvent,
} from './entities';
import { KittingController } from './kitting.controller';
import { KittingService } from './kitting.service';

/** Product bundling, governed bills of material and assembly execution. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      Kit,
      KitComponent,
      AssemblyOrder,
      AssemblyLine,
      KitEvent,
    ]),
  ],
  controllers: [KittingController],
  providers: [KittingService],
  exports: [KittingService],
})
export class KittingModule {}
