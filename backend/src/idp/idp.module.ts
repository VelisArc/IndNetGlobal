import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { IDPDocument } from './entities/document-processing.entity';
import { IDPModel } from './entities/model.entity';
import { IDPDataset } from './entities/dataset.entity';
import { IDPDocument as IntelligentIDPDocument } from './entities/intelligent-document-processing.entity';
import { IDPService } from './idp.service';
import { IntelligentDocumentProcessorService } from './services/intelligent-document-processor.service';
import { IDPController } from './idp.controller';
import { IntelligentIDPController } from './intelligent-idp.controller';
import { DocumentModule } from '../document/document.module';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IDPDocument,
      IDPModel,
      IDPDataset,
      IntelligentIDPDocument,
    ]),
    DocumentModule,
    EntitlementsModule,
    AiMlModule,
    ScheduleModule,
    EventEmitterModule,
  ],
  controllers: [IDPController, IntelligentIDPController],
  providers: [IDPService, IntelligentDocumentProcessorService],
  exports: [IDPService, IntelligentDocumentProcessorService],
})
export class IDPModule {}
