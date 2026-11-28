import { Module } from '@nestjs/common';
import { QualityManagementModule } from '../quality-management/quality-management.module';

@Module({
  imports: [QualityManagementModule],
  exports: [QualityManagementModule],
})
export class QualityModule {}
