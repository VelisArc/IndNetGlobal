import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { NlQuery, NlQuerySavedResult } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { NaturalLanguageQueryEngineService } from './services/natural-language-query-engine.service';
import { NaturalLanguageQueryEngineController } from './controllers/natural-language-query-engine.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      NlQuery,
      NlQuerySavedResult,
      Organization,
      User,
    ]),
  ],
  controllers: [NaturalLanguageQueryEngineController],
  providers: [NaturalLanguageQueryEngineService],
  exports: [NaturalLanguageQueryEngineService],
})
export class NaturalLanguageQueryEngineModule {}
