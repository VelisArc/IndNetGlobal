import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PublicProfileController } from './public-profile.controller';
import { PublicProfileService } from './public-profile.service';
import { CompanyProfile } from './entities/company-profile.entity';
import { CompanyAddress } from './entities/company-address.entity';
import { CompanyContact } from './entities/company-contact.entity';
import { CompanyCertification } from './entities/company-certification.entity';
import { CompanyBankDetail } from './entities/company-bank-detail.entity';
import { CompanyDocument } from './entities/company-document.entity';
import {
  ProductSpecialization,
  SpecializationCapability,
} from './entities/product-specialization.entity';
import { Capability } from './entities/capability.entity';
import { Review } from './entities/review.entity';
import { VerificationCase } from './entities/verification-case.entity';
import { SupplierProfile } from './entities/supplier-profile.entity';
import { AuditModule } from '../audit/audit.module';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { CompanyLogoAsset } from './entities/company-logo-asset.entity';
import { MarketplaceOrder } from '../marketplace/entities/marketplace-order.entity';
import { Quote } from '../procurement/entities/quote.entity';
import { QuoteRequest } from '../procurement/entities/quote-request.entity';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      CompanyProfile,
      CompanyAddress,
      CompanyContact,
      CompanyCertification,
      CompanyBankDetail,
      CompanyDocument,
      ProductSpecialization,
      SpecializationCapability,
      Capability,
      Review,
      VerificationCase,
      SupplierProfile,
      Organization,
      User,
      CompanyLogoAsset,
      MarketplaceOrder,
      Quote,
      QuoteRequest,
    ]),
  ],
  controllers: [PublicProfileController],
  providers: [PublicProfileService],
  exports: [PublicProfileService, TypeOrmModule],
})
export class PublicProfileModule {}
