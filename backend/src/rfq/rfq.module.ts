import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RfqController } from './rfq.controller.js';
import { RfqService } from './rfq.service.js';
import { RfqRequest } from './entities/rfq-request.entity.js';
import { Quote } from './entities/quote.entity.js';
import { IamModule } from '../iam/iam.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([RfqRequest, Quote]), IamModule],
  controllers: [RfqController],
  providers: [RfqService],
  exports: [RfqService],
})
export class RfqModule {}
