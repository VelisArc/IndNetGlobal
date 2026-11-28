import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ESGAssessment } from './entities/esg.entity';
import { CarbonEmission, CarbonCredit } from './entities/carbon.entity';
import { ESGService } from './esg.service';
import { ESGController } from './esg.controller';
import { SrmModule } from '../srm/srm.module';
import { DocumentModule } from '../document/document.module';
import { Supplier } from '../srm/entities/supplier.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([ESGAssessment, CarbonEmission, CarbonCredit, Supplier]),
    SrmModule,
    DocumentModule,
  ],
  controllers: [ESGController],
  providers: [ESGService],
  exports: [ESGService],
})
export class ESGModule {}
