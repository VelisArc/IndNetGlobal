import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PublicProfileController } from './public-profile.controller';
import { PublicProfileService } from './public-profile.service';
import { SupplierProfile } from './entities/supplier-profile.entity';
import { VerificationCase } from './entities/verification-case.entity';
import { Organization } from '../iam/entities/organization.entity';
import { IamModule } from '../iam/iam.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([SupplierProfile, VerificationCase, Organization]), IamModule],
  controllers: [PublicProfileController],
  providers: [PublicProfileService],
  exports: [PublicProfileService],
})
export class PublicProfileModule {}
