import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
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

@Injectable()
export class SeedService implements OnModuleInit {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(Organization) private orgRepo: Repository<Organization>,
    @InjectRepository(Team) private teamRepo: Repository<Team>,
    @InjectRepository(Category) private catRepo: Repository<Category>,
    @InjectRepository(Product) private prodRepo: Repository<Product>,
    @InjectRepository(SupplierProfile) private spRepo: Repository<SupplierProfile>,
    @InjectRepository(RfqRequest) private rfqRepo: Repository<RfqRequest>,
    @InjectRepository(Quote) private quoteRepo: Repository<Quote>,
    @InjectRepository(BomItem) private bomRepo: Repository<BomItem>,
    @InjectRepository(PurchaseOrder) private poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Conversation) private convRepo: Repository<Conversation>,
    @InjectRepository(Message) private msgRepo: Repository<Message>,
    @InjectRepository(Document) private docRepo: Repository<Document>,
    @InjectRepository(GeoListing) private geoRepo: Repository<GeoListing>,
    @InjectRepository(AuditLog) private auditRepo: Repository<AuditLog>,
  ) {}

  async onModuleInit() {
    const userCount = await this.userRepo.count();
    if (userCount > 0) { console.log('DB already seeded'); return; }
    console.log('🌱 Seeding database...');
    await this.seed();
    console.log('✅ Database seeded successfully!');
  }

  async seed() {
    // Organizations
    const orgs = await this.orgRepo.save([
      { name: 'TechVision Electronics', type: 'Manufacturer', tax_id: 'GST29AABCT1234H1Z5' },
      { name: 'GlobalParts Supply Co', type: 'Supplier', tax_id: 'GST27AABCG5678K1Z8' },
      { name: 'Nexus Distributors', type: 'Distributor', tax_id: 'GST07AABCN9012L1Z2' },
      { name: 'PrimeSource Industries', type: 'Supplier', tax_id: 'GST33AABCP3456M1Z6' },
      { name: 'Innovate Mobile Ltd', type: 'Manufacturer', tax_id: 'GST06AABCI7890N1Z3' },
      { name: 'Swift Logistics', type: 'Logistics', tax_id: 'GST09AABCS2345P1Z9' },
      { name: 'GreenField Realty', type: 'Land Broker', tax_id: 'GST12AABCG6789Q1Z4' },
    ]);

    // Teams
    const teams = await this.teamRepo.save([
      { name: 'Procurement', organization: orgs[0] },
      { name: 'Engineering', organization: orgs[0] },
      { name: 'Sales', organization: orgs[1] },
      { name: 'Operations', organization: orgs[2] },
      { name: 'Product Design', organization: orgs[4] },
    ]);

    // Users
    const hash = await bcrypt.hash('password123', 10);
    const users = await this.userRepo.save([
      { email: 'admin@techvision.com', password_hash: hash, name: 'Rajesh Kumar', role: 'admin', organization: orgs[0], team: teams[0] },
      { email: 'procurement@techvision.com', password_hash: hash, name: 'Priya Sharma', role: 'manager', organization: orgs[0], team: teams[0] },
      { email: 'sales@globalparts.com', password_hash: hash, name: 'Amit Patel', role: 'admin', organization: orgs[1], team: teams[2] },
      { email: 'ops@nexus.com', password_hash: hash, name: 'Sanjay Gupta', role: 'admin', organization: orgs[2], team: teams[3] },
      { email: 'design@innovate.com', password_hash: hash, name: 'Neha Singh', role: 'admin', organization: orgs[4], team: teams[4] },
    ]);

    // Categories
    const cats = await this.catRepo.save([
      { name: 'Electronics', hierarchy: 'Electronics' },
      { name: 'Industrial Equipment', hierarchy: 'Industrial Equipment' },
      { name: 'Raw Materials', hierarchy: 'Raw Materials' },
      { name: 'Packaging', hierarchy: 'Packaging' },
      { name: 'Automotive Parts', hierarchy: 'Automotive Parts' },
    ]);
    const subCats = await this.catRepo.save([
      { name: 'PCB & Circuit Boards', parent: cats[0], hierarchy: 'Electronics > PCB' },
      { name: 'Display Modules', parent: cats[0], hierarchy: 'Electronics > Display' },
      { name: 'Battery Cells', parent: cats[0], hierarchy: 'Electronics > Battery' },
      { name: 'Camera Modules', parent: cats[0], hierarchy: 'Electronics > Camera' },
      { name: 'Chipsets & SoC', parent: cats[0], hierarchy: 'Electronics > Chipsets' },
      { name: 'Body Shells', parent: cats[1], hierarchy: 'Industrial > Body Shells' },
      { name: 'Steel & Metals', parent: cats[2], hierarchy: 'Raw Materials > Metals' },
    ]);

    // Products
    const products = await this.prodRepo.save([
      { name: 'High-Density PCB Board 6-Layer', org_id: orgs[1].id, category_id: subCats[0].id, base_price: 4.50, moq: 500, lead_time_days: 14 },
      { name: '6.7" AMOLED Display Panel', org_id: orgs[1].id, category_id: subCats[1].id, base_price: 28.00, moq: 200, lead_time_days: 21 },
      { name: '5000mAh Li-Po Battery Cell', org_id: orgs[3].id, category_id: subCats[2].id, base_price: 3.80, moq: 1000, lead_time_days: 10 },
      { name: '108MP Camera Module OIS', org_id: orgs[3].id, category_id: subCats[3].id, base_price: 15.50, moq: 300, lead_time_days: 18 },
      { name: 'MediaTek Dimensity 9200 SoC', org_id: orgs[1].id, category_id: subCats[4].id, base_price: 45.00, moq: 100, lead_time_days: 30 },
      { name: 'Aluminum Alloy Body Frame', org_id: orgs[3].id, category_id: subCats[5].id, base_price: 8.20, moq: 500, lead_time_days: 12 },
      { name: 'Stainless Steel Sheet 304', org_id: orgs[1].id, category_id: subCats[6].id, base_price: 120.00, moq: 50, lead_time_days: 7 },
      { name: 'USB-C Charging Module 65W', org_id: orgs[3].id, category_id: subCats[0].id, base_price: 2.10, moq: 1000, lead_time_days: 8 },
    ]);

    // Supplier Profiles
    await this.spRepo.save([
      { org_id: orgs[1].id, description: 'Leading supplier of electronic components with 15+ years experience. ISO 9001 certified.', verified_status: 'verified', rating: 4.70 },
      { org_id: orgs[3].id, description: 'Premium industrial parts manufacturer specializing in mobile components. RoHS compliant.', verified_status: 'verified', rating: 4.50 },
      { org_id: orgs[2].id, description: 'Pan-India distribution network for industrial and electronic goods.', verified_status: 'pending', rating: 4.20 },
    ]);

    // RFQ Requests
    const rfqs: RfqRequest[] = await this.rfqRepo.save([
      { buyer_org_id: orgs[0].id, title: 'PCB Boards for Q3 Production', product_name: 'High-Density PCB Board', category: 'Electronics', quantity: 10000, unit: 'pieces', status: 'open', deadline: '2026-06-15', description: 'Need 6-layer PCBs for smartphone mainboard. Must meet IPC Class 3 standards.' },
      { buyer_org_id: orgs[4].id, title: 'AMOLED Displays Bulk Order', product_name: '6.7" AMOLED Display', category: 'Electronics', quantity: 5000, unit: 'pieces', status: 'responded', deadline: '2026-07-01', description: 'Full HD+ AMOLED panels with 120Hz refresh rate for flagship model.' },
      { buyer_org_id: orgs[0].id, supplier_org_id: orgs[3].id, title: 'Battery Cells for New Model', product_name: '5000mAh Battery', category: 'Electronics', quantity: 20000, unit: 'pieces', status: 'open', deadline: '2026-05-30' },
    ]);

    // Quotes
    await this.quoteRepo.save([
      { rfq_id: rfqs[0].id, supplier_org_id: orgs[1].id, unit_price: 4.20, total_price: 42000, quantity: 10000, currency: 'USD', lead_time_days: 12, moq: 500, validity: '30 days', status: 'submitted', notes: 'Volume discount applied. Free samples available.' },
      { rfq_id: rfqs[0].id, supplier_org_id: orgs[3].id, unit_price: 4.50, total_price: 45000, quantity: 10000, currency: 'USD', lead_time_days: 15, moq: 1000, validity: '45 days', status: 'submitted', notes: 'Premium quality. Extended warranty included.' },
      { rfq_id: rfqs[1].id, supplier_org_id: orgs[1].id, unit_price: 26.50, total_price: 132500, quantity: 5000, currency: 'USD', lead_time_days: 25, moq: 200, validity: '30 days', status: 'under_review' },
    ]);

    // BOM Items (Mobile Phone Build)
    await this.bomRepo.save([
      { org_id: orgs[4].id, project_name: 'Innovate X1 Smartphone', component_name: 'Main PCB Board', component_category: 'Electronics', quantity: 1, estimated_cost: 4.50, primary_supplier: 'GlobalParts Supply Co', backup_supplier: 'PrimeSource Industries', lead_time_days: 14, moq: 500, status: 'sourcing', reliability_score: 4.70 },
      { org_id: orgs[4].id, project_name: 'Innovate X1 Smartphone', component_name: 'AMOLED Display 6.7"', component_category: 'Display', quantity: 1, estimated_cost: 28.00, primary_supplier: 'GlobalParts Supply Co', lead_time_days: 21, moq: 200, status: 'sourcing', reliability_score: 4.50 },
      { org_id: orgs[4].id, project_name: 'Innovate X1 Smartphone', component_name: 'Li-Po Battery 5000mAh', component_category: 'Battery', quantity: 1, estimated_cost: 3.80, primary_supplier: 'PrimeSource Industries', lead_time_days: 10, moq: 1000, status: 'ordered', reliability_score: 4.60 },
      { org_id: orgs[4].id, project_name: 'Innovate X1 Smartphone', component_name: '108MP Camera Module', component_category: 'Camera', quantity: 1, estimated_cost: 15.50, primary_supplier: 'PrimeSource Industries', lead_time_days: 18, moq: 300, status: 'draft' },
      { org_id: orgs[4].id, project_name: 'Innovate X1 Smartphone', component_name: 'Dimensity 9200 Chipset', component_category: 'Processor', quantity: 1, estimated_cost: 45.00, primary_supplier: 'GlobalParts Supply Co', lead_time_days: 30, moq: 100, status: 'sourcing', reliability_score: 4.80 },
      { org_id: orgs[4].id, project_name: 'Innovate X1 Smartphone', component_name: 'Aluminum Body Frame', component_category: 'Structural', quantity: 1, estimated_cost: 8.20, primary_supplier: 'PrimeSource Industries', lead_time_days: 12, moq: 500, status: 'draft' },
      { org_id: orgs[4].id, project_name: 'Innovate X1 Smartphone', component_name: 'USB-C Charger Module 65W', component_category: 'Charging', quantity: 1, estimated_cost: 2.10, primary_supplier: 'PrimeSource Industries', lead_time_days: 8, moq: 1000, status: 'ordered' },
    ]);

    // Purchase Orders
    await this.poRepo.save([
      { buyer_org_id: orgs[0].id, supplier_org_id: orgs[1].id, po_number: 'PO-2026-001', status: 'approved', total_amount: 42000, currency: 'USD', items: [{ name: 'PCB Board', qty: 10000, price: 4.20 }], expected_delivery: '2026-06-01' },
      { buyer_org_id: orgs[4].id, supplier_org_id: orgs[3].id, po_number: 'PO-2026-002', status: 'pending_approval', total_amount: 76000, currency: 'USD', items: [{ name: 'Battery Cell', qty: 20000, price: 3.80 }], expected_delivery: '2026-05-25' },
    ]);

    // Conversations & Messages
    const conv = await this.convRepo.save([
      { title: 'PCB Board RFQ Discussion', type: 'rfq_thread', participants: [orgs[0].id, orgs[1].id] },
      { title: 'TechVision x GlobalParts', type: 'supplier_chat', participants: [orgs[0].id, orgs[1].id] },
      { title: 'Internal Procurement Team', type: 'team_chat', participants: [users[0].id, users[1].id] },
    ]);
    await this.msgRepo.save([
      { conversation_id: conv[0].id, sender_id: users[0].id, sender_name: 'Rajesh Kumar', content: 'Hi, we need 10,000 PCB boards for Q3. Can you share updated pricing?', message_type: 'text' },
      { conversation_id: conv[0].id, sender_id: users[2].id, sender_name: 'Amit Patel', content: 'Sure! We can offer $4.20/unit for that volume. Lead time is 12 days.', message_type: 'text' },
      { conversation_id: conv[0].id, sender_id: users[0].id, sender_name: 'Rajesh Kumar', content: 'That works. Please send the formal quote with IPC Class 3 certification.', message_type: 'text' },
      { conversation_id: conv[1].id, sender_id: users[2].id, sender_name: 'Amit Patel', content: 'We have new AMOLED panels with 120Hz. Would you like samples?', message_type: 'text' },
      { conversation_id: conv[2].id, sender_id: users[0].id, sender_name: 'Rajesh Kumar', content: 'Team, please review the battery supplier quotes by EOD.', message_type: 'text' },
    ]);

    // Documents
    await this.docRepo.save([
      { org_id: orgs[0].id, name: 'GST Registration Certificate', doc_type: 'gst', status: 'active', uploaded_by: users[0].id },
      { org_id: orgs[0].id, name: 'ISO 9001:2015 Certificate', doc_type: 'certificate', status: 'active', uploaded_by: users[0].id },
      { org_id: orgs[1].id, name: 'Product Catalog 2026', doc_type: 'datasheet', status: 'active', uploaded_by: users[2].id },
      { org_id: orgs[0].id, name: 'NDA with GlobalParts', doc_type: 'nda', status: 'active', uploaded_by: users[1].id },
      { org_id: orgs[4].id, name: 'Innovate X1 Technical Spec', doc_type: 'datasheet', status: 'active', uploaded_by: users[4].id },
    ]);

    // Geo Listings
    await this.geoRepo.save([
      { title: 'Industrial Land - Pune MIDC', listing_type: 'industrial', country: 'India', state: 'Maharashtra', district: 'Pune', city: 'Chakan', pin_code: '410501', area_sqft: 50000, price: 25000000, price_unit: 'total', usage_type: 'industrial', zoning: 'Industrial Zone', availability: 'available', owner_name: 'Raj Properties', latitude: 18.7600, longitude: 73.8600, is_verified: true },
      { title: 'Commercial Plot - Noida Sector 62', listing_type: 'commercial', country: 'India', state: 'Uttar Pradesh', district: 'Gautam Buddha Nagar', city: 'Noida', pin_code: '201301', area_sqft: 12000, price: 8500000, price_unit: 'total', usage_type: 'commercial', availability: 'available', latitude: 28.6270, longitude: 77.3650, is_verified: true },
      { title: 'Warehouse Land - Chennai', listing_type: 'warehouse', country: 'India', state: 'Tamil Nadu', district: 'Kanchipuram', city: 'Sriperumbudur', pin_code: '602105', area_sqft: 100000, price: 45000000, price_unit: 'total', usage_type: 'industrial', availability: 'available', latitude: 12.9600, longitude: 79.9400, is_verified: false },
      { title: 'Agricultural Land - Nashik', listing_type: 'land', country: 'India', state: 'Maharashtra', district: 'Nashik', city: 'Sinnar', pin_code: '422103', area_sqft: 200000, price: 15000000, price_unit: 'total', usage_type: 'agricultural', availability: 'available', latitude: 19.8500, longitude: 73.9900 },
    ]);

    // Audit Logs
    await this.auditRepo.save([
      { user_id: users[0].id, org_id: orgs[0].id, action: 'login', entity_type: 'user', details: 'User logged in' },
      { user_id: users[0].id, org_id: orgs[0].id, action: 'create', entity_type: 'rfq', details: 'Created RFQ for PCB Boards' },
      { user_id: users[2].id, org_id: orgs[1].id, action: 'create', entity_type: 'quote', details: 'Submitted quote for PCB RFQ' },
    ]);
  }
}
