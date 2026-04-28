import { Module } from '@nestjs/common';
import { TypeOrmModule, TypeOrmModuleOptions } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { IamModule } from './iam/iam.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { PublicProfileModule } from './public-profile/public-profile.module.js';
import { RfqModule } from './rfq/rfq.module.js';
import { BomModule } from './bom/bom.module.js';
import { ProcurementModule } from './procurement/procurement.module.js';
import { ChatModule } from './chat/chat.module.js';
import { DocumentModule } from './document/document.module.js';
import { GeoModule } from './geo/geo.module.js';
import { AuditModule } from './audit/audit.module.js';
import { SeedModule } from './seed/seed.module.js';

// Entity imports
import { User } from './iam/entities/user.entity.js';
import { Organization } from './iam/entities/organization.entity.js';
import { Team } from './iam/entities/team.entity.js';
import { Category } from './catalog/entities/category.entity.js';
import { Product } from './catalog/entities/product.entity.js';
import { ProductVariant } from './catalog/entities/product-variant.entity.js';
import { Specification } from './catalog/entities/specification.entity.js';
import { SupplierProfile } from './public-profile/entities/supplier-profile.entity.js';
import { VerificationCase } from './public-profile/entities/verification-case.entity.js';
import { RfqRequest } from './rfq/entities/rfq-request.entity.js';
import { Quote } from './rfq/entities/quote.entity.js';
import { BomItem } from './bom/entities/bom-item.entity.js';
import { PurchaseOrder } from './procurement/entities/purchase-order.entity.js';
import { ApprovalRequest } from './procurement/entities/approval-request.entity.js';
import { Conversation } from './chat/entities/conversation.entity.js';
import { Message } from './chat/entities/message.entity.js';
import { Document } from './document/entities/document.entity.js';
import { GeoListing } from './geo/entities/geo-listing.entity.js';
import { AuditLog } from './audit/entities/audit-log.entity.js';

const databaseUrl = process.env.DATABASE_URL;
const usePostgres = Boolean(databaseUrl);
const databaseConfig: TypeOrmModuleOptions = usePostgres
  ? {
      type: 'postgres',
      url: databaseUrl,
      ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false,
    }
  : {
      type: 'sqlite',
      database: 'b2b-platform.sqlite',
    };

@Module({
  imports: [
    TypeOrmModule.forRoot({
      ...databaseConfig,
      entities: [
        User, Organization, Team,
        Category, Product, ProductVariant, Specification,
        SupplierProfile, VerificationCase,
        RfqRequest, Quote,
        BomItem,
        PurchaseOrder, ApprovalRequest,
        Conversation, Message,
        Document,
        GeoListing,
        AuditLog,
      ],
      synchronize: process.env.TYPEORM_SYNC !== 'false',
    }),
    IamModule,
    CatalogModule,
    PublicProfileModule,
    RfqModule,
    BomModule,
    ProcurementModule,
    ChatModule,
    DocumentModule,
    GeoModule,
    AuditModule,
    SeedModule,
  ],
  controllers: [AppController],
  providers: [AppService, JwtAuthGuard, RolesGuard],
})
export class AppModule {}
