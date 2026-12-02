import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { DocumentTemplate, GeneratedDocument } from './entities';
import { DocumentGenerationController } from './document-generation.controller';
import { DocumentGenerationService } from './document-generation.service';

/** Governed document templates, merge-field validation and generated output. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([DocumentTemplate, GeneratedDocument]),
  ],
  controllers: [DocumentGenerationController],
  providers: [DocumentGenerationService],
  exports: [DocumentGenerationService],
})
export class DocumentGenerationModule {}
