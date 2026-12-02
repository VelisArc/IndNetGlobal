import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageBucket } from './entities/storage-bucket.entity';
import { StorageObject } from './entities/storage-object.entity';
import { StorageUpload } from './entities/storage-upload.entity';
import { StorageService } from './storage.service';
import { StorageController } from './storage.controller';
import { LocalStorageAdapter } from './adapters/local.adapter';
import { AwsS3StorageAdapter } from './adapters/aws-s3.adapter';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([StorageBucket, StorageObject, StorageUpload]),
    AuditModule,
  ],
  providers: [StorageService, LocalStorageAdapter, AwsS3StorageAdapter],
  controllers: [StorageController],
  exports: [StorageService],
})
export class StorageModule {}
