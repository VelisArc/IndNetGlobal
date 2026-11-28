import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import {
  IndustryVerticalTemplate,
  VerticalModuleConfig,
  VerticalDeployment,
  VerticalComplianceMapping,
  VerticalBestPractice,
  VerticalKPI,
} from './entities/industry-vertical.entity';
import { IndustryVerticalsService } from './services/industry-verticals.service';
import { IndustryVerticalsController } from './industry-verticals.controller';
import { Organization } from '../iam/entities/organization.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IndustryVerticalTemplate,
      VerticalModuleConfig,
      VerticalDeployment,
      VerticalComplianceMapping,
      VerticalBestPractice,
      VerticalKPI,
      Organization,
    ]),
    EventEmitterModule,
  ],
  controllers: [IndustryVerticalsController],
  providers: [IndustryVerticalsService],
  exports: [IndustryVerticalsService],
})
export class IndustryVerticalsModule {}