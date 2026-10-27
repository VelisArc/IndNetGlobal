import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { User } from '../iam/entities/user.entity';
import { ApiKey } from './entities/api-key.entity';
import { ApiKeyService } from './services/api-key.service';
import {
  PlatformApiKeysController,
  WorkspaceApiKeysController,
} from './api-keys.controller';

@Module({
  imports: [TypeOrmModule.forFeature([ApiKey, User]), AuditModule],
  providers: [ApiKeyService],
  controllers: [WorkspaceApiKeysController, PlatformApiKeysController],
})
export class ApiKeysModule {}
