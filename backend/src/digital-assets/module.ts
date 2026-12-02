import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { DigitalAssetsController } from './controller';
import { DigitalAssetsService } from './service';
import { DigitalAsset } from './entities/digital-asset.entity';

@Module({
  imports: [AuditModule, TypeOrmModule.forFeature([DigitalAsset])],
  controllers: [DigitalAssetsController],
  providers: [DigitalAssetsService],
  exports: [DigitalAssetsService],
})
export class DigitalAssetsModule {}
