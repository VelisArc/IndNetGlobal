import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StreamingAnalyticsController } from './streaming-analytics.controller';
import { StreamingAnalyticsService } from './services/streaming-analytics.service';
import { CepController } from './controllers/cep.controller';
import { CepService } from './services/cep.service';
import { StreamProcessor } from './entities/stream-processor.entity';
import { EventStore } from './entities/event-store.entity';
import { CepPattern } from './entities/complex-event-processing.entity';
import { CepMatch } from './entities/complex-event-processing.entity';
import { CepAlert } from './entities/complex-event-processing.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([StreamProcessor, EventStore, CepPattern, CepMatch, CepAlert]),
    AuditModule,
  ],
  controllers: [StreamingAnalyticsController, CepController],
  providers: [StreamingAnalyticsService, CepService],
  exports: [StreamingAnalyticsService, CepService],
})
export class StreamingAnalyticsModule {}