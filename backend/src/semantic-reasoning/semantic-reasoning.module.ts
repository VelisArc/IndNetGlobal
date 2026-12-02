import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SemanticReasoningController } from './controllers/semantic-reasoning.controller';
import { SemanticReasoningService } from './services/semantic-reasoning.service';
import { Ontology } from './entities/ontology.entity';
import { KnowledgeGraph } from './entities/knowledge-graph.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Ontology, KnowledgeGraph]),
    AuditModule,
  ],
  controllers: [SemanticReasoningController],
  providers: [SemanticReasoningService],
  exports: [SemanticReasoningService],
})
export class SemanticReasoningModule {}