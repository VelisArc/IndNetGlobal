import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KeyVaultController } from './key-vault.controller';
import { KeyVaultService } from './services/key-vault.service';
import { EncryptionKey } from './entities/encryption-key.entity';
import { Secret } from './entities/secret.entity';
import { SecretVersion } from './entities/secret-version.entity';
import { KeyRotation } from './entities/key-rotation.entity';
import { AccessLog } from './entities/access-log.entity';
import { AuditModule } from '../audit/audit.module';
import { ActivityModule } from '../activity/activity.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      EncryptionKey,
      Secret,
      SecretVersion,
      KeyRotation,
      AccessLog,
    ]),
    AuditModule,
    ActivityModule,
  ],
  controllers: [KeyVaultController],
  providers: [KeyVaultService],
  exports: [KeyVaultService],
})
export class KeyVaultModule {}
