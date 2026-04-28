import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentController } from './document.controller.js';
import { DocumentService } from './document.service.js';
import { Document } from './entities/document.entity.js';
import { IamModule } from '../iam/iam.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([Document]), IamModule],
  controllers: [DocumentController],
  providers: [DocumentService],
  exports: [DocumentService],
})
export class DocumentModule {}
