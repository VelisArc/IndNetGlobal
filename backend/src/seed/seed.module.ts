import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SeedService } from './seed.service.js';
import { User } from '../iam/entities/user.entity.js';
import { Organization } from '../iam/entities/organization.entity.js';
import { Team } from '../iam/entities/team.entity.js';
import { Category } from '../catalog/entities/category.entity.js';
import { Product } from '../catalog/entities/product.entity.js';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity.js';
import { RfqRequest } from '../rfq/entities/rfq-request.entity.js';
import { Quote } from '../rfq/entities/quote.entity.js';
import { BomItem } from '../bom/entities/bom-item.entity.js';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity.js';
import { Conversation } from '../chat/entities/conversation.entity.js';
import { Message } from '../chat/entities/message.entity.js';
import { Document } from '../document/entities/document.entity.js';
import { GeoListing } from '../geo/entities/geo-listing.entity.js';
import { AuditLog } from '../audit/entities/audit-log.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([
    User, Organization, Team, Category, Product, SupplierProfile,
    RfqRequest, Quote, BomItem, PurchaseOrder, Conversation, Message,
    Document, GeoListing, AuditLog,
  ])],
  providers: [SeedService],
  exports: [SeedService],
})
export class SeedModule {}
