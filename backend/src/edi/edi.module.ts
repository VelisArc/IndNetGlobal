import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EdiService } from './edi.service';
import { EdiController } from './edi.controller';
import { EdiTradingPartner } from './entities/edi-trading-partner.entity';
import { EdiInterchange } from './entities/edi-interchange.entity';
import { EdiTransactionSet } from './entities/edi-transaction-set.entity';
import { EdiSegment } from './entities/edi-segment.entity';
import { EdiMessage } from './entities/edi-message.entity';
import { EdiAcknowledgment } from './entities/edi-acknowledgment.entity';
import { EdiMapping } from './entities/edi-mapping.entity';
import { EdiTranslationJob } from './entities/edi-translation-job.entity';
import { EdiMailbox } from './entities/edi-mailbox.entity';
import { EdiPartner } from './entities/edi-partner.entity';
import { EdiTransaction } from './entities/edi-transaction.entity';
import { EdiX12ParserService } from './services/edi-x12-parser.service';
import { EdiEdifactParserService } from './services/edi-edifact-parser.service';
import { EdiTranslatorService } from './services/edi-translator.service';
import { EdiTransportService } from './services/edi-transport.service';
import { EdiAcknowledgmentService } from './services/edi-acknowledgment.service';
import { EdiValidationService } from './services/edi-validation.service';
import { EdiMappingService } from './services/edi-mapping.service';
import { AuditModule } from '../audit/audit.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      EdiTradingPartner,
      EdiInterchange,
      EdiTransactionSet,
      EdiSegment,
      EdiMessage,
      EdiAcknowledgment,
      EdiMapping,
      EdiTranslationJob,
      EdiMailbox,
      EdiPartner,
      EdiTransaction,
    ]),
    AuditModule,
  ],
  providers: [
    EdiService,
    EdiX12ParserService,
    EdiEdifactParserService,
    EdiTranslatorService,
    EdiTransportService,
    EdiAcknowledgmentService,
    EdiValidationService,
    EdiMappingService,
  ],
  controllers: [EdiController],
  exports: [EdiService, EdiTranslatorService, EdiMappingService, EdiValidationService],
})
export class EdiModule {}
