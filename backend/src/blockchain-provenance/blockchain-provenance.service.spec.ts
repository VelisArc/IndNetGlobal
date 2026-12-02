import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { BlockchainProvenanceService } from './blockchain-provenance.service';
import { BlockchainNetwork } from './entities/blockchain-network.entity';
import { ProductTraceability } from './entities/product-traceability.entity';
import { SmartContract } from './entities/smart-contract.entity';
import { ProvenanceCertificate } from './entities/provenance-certificate.entity';
import { ProvenanceRecord } from './entities/provenance-record.entity';
import { ProvenanceEvent } from './entities/provenance-event.entity';
import { BlockchainTransaction } from './entities/blockchain-transaction.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';

const mockRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  save: jest.fn(),
});

const mockAuditService = {
  log: jest.fn().mockResolvedValue({ id: 'audit-1' }),
};

const mockWebhooks = {
  dispatchEvent: jest.fn().mockResolvedValue(undefined),
};

let testingModule: TestingModule;

describe('BlockchainProvenanceService', () => {
  let service: BlockchainProvenanceService;
  let productRepo: Repository<Product>;
  let userRepo: Repository<User>;
  let organizationRepo: Repository<Organization>;
  let blockchainTransactionRepo: Repository<BlockchainTransaction>;
  let provenanceEventRepo: Repository<ProvenanceEvent>;
  let provenanceRecordRepo: Repository<ProvenanceRecord>;
  let networkRepo: Repository<BlockchainNetwork>;
  let traceabilityRepo: Repository<ProductTraceability>;
  let contractRepo: Repository<SmartContract>;
  let certificateRepo: Repository<ProvenanceCertificate>;

  beforeEach(async () => {
    testingModule = await Test.createTestingModule({
      providers: [
        BlockchainProvenanceService,
        // Services wrap multi-table writes in dataSource.transaction();
        // the mock proxies repositories out of the compiled module so
        // assertions still observe the repository mocks.
        {
          provide: DataSource,
          useValue: {
            // Multi-table writes run inside dataSource.transaction(); the
            // mock proxies repositories out of the compiled module so
            // assertions still observe the repository mocks.
            transaction: (fn: any) =>
              fn({
                getRepository: (entity: any) =>
                  testingModule.get(getRepositoryToken(entity)),
              }),
          },
        },
        { provide: getRepositoryToken(BlockchainNetwork), useFactory: mockRepo },
        { provide: getRepositoryToken(ProvenanceRecord), useFactory: mockRepo },
        { provide: getRepositoryToken(ProvenanceEvent), useFactory: mockRepo },
        { provide: getRepositoryToken(BlockchainTransaction), useFactory: mockRepo },
        { provide: getRepositoryToken(Organization), useFactory: mockRepo },
        { provide: getRepositoryToken(User), useFactory: mockRepo },
        { provide: getRepositoryToken(Product), useFactory: mockRepo },
        { provide: getRepositoryToken(ProductTraceability), useFactory: mockRepo },
        { provide: getRepositoryToken(SmartContract), useFactory: mockRepo },
        { provide: getRepositoryToken(ProvenanceCertificate), useFactory: mockRepo },
        { provide: AuditService, useValue: mockAuditService },
        { provide: WebhooksService, useValue: mockWebhooks },
      ],
    }).compile();

    service = testingModule.get(BlockchainProvenanceService);
    productRepo = testingModule.get(getRepositoryToken(Product));
    userRepo = testingModule.get(getRepositoryToken(User));
    organizationRepo = testingModule.get(getRepositoryToken(Organization));
    blockchainTransactionRepo = testingModule.get(getRepositoryToken(BlockchainTransaction));
    provenanceEventRepo = testingModule.get(getRepositoryToken(ProvenanceEvent));
    provenanceRecordRepo = testingModule.get(getRepositoryToken(ProvenanceRecord));
    networkRepo = testingModule.get(getRepositoryToken(BlockchainNetwork));
    traceabilityRepo = testingModule.get(getRepositoryToken(ProductTraceability));
    contractRepo = testingModule.get(getRepositoryToken(SmartContract));
    certificateRepo = testingModule.get(getRepositoryToken(ProvenanceCertificate));
  });

  describe('getSummary', () => {
    it('should return aggregated blockchain stats', async () => {
      const orgId = 'org-1';
      (networkRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, status: 'connected' },
        { organization_id: orgId, status: 'configured' },
      ]);
      (traceabilityRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, event_count: 5, events: [{ event_type: 'manufactured' }, { event_type: 'shipped' }] },
        { organization_id: orgId, event_count: 3, events: [{ event_type: 'received' }] },
      ]);
      (contractRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, status: 'active' },
        { organization_id: orgId, status: 'draft' },
      ]);
      (certificateRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, status: 'valid' },
        { organization_id: orgId, status: 'revoked' },
      ]);

      const result = await service.getSummary(orgId);

      expect(result.total_networks).toBe(2);
      expect(result.connected_networks).toBe(1);
      expect(result.total_traceabilities).toBe(2);
      expect(result.total_events).toBe(8);
      expect(result.total_contracts).toBe(2);
      expect(result.active_contracts).toBe(1);
      expect(result.total_certificates).toBe(2);
      expect(result.valid_certificates).toBe(1);
      expect(result.revoked_certificates).toBe(1);
    });
  });

  describe('createNetwork', () => {
    it('should create a network and register audit + webhook', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (networkRepo.findOne as jest.Mock).mockResolvedValue(null);
      (networkRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'net-1' }),
      );

      const result = await service.createNetwork(actor, {
        name: 'Ethereum Mainnet',
        type: 'ethereum',
        chain_id: '1',
        rpc_url: 'https://mainnet.infura.io/v3/abc',
      });

      expect(result.name).toBe('Ethereum Mainnet');
      expect(result.status).toBe('configured');
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw ConflictException on duplicate chain_id', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (networkRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'existing',
        organization_id: orgId,
        chain_id: '1',
      });

      await expect(
        service.createNetwork(actor, {
          name: 'Dup',
          type: 'ethereum',
          chain_id: '1',
          rpc_url: 'https://example.com',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('createTraceability', () => {
    it('should create traceability record with events', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (traceabilityRepo.findOne as jest.Mock).mockResolvedValue(null);
      (traceabilityRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'trace-1' }),
      );

      const result = await service.createTraceability(actor, {
        product_id: 'PROD-001',
        events: [
          {
            event_type: 'manufactured',
            event_timestamp: new Date().toISOString(),
            location: { facility_name: 'Factory A' },
            actor: { actor_name: 'Factory A', actor_type: 'manufacturer' },
            evidence: [],
          },
        ],
      });

      expect(result.product_id).toBe('PROD-001');
      expect(result.event_count).toBe(1);
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw ConflictException on duplicate product_id', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (traceabilityRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'existing',
        organization_id: orgId,
        product_id: 'PROD-001',
      });

      await expect(
        service.createTraceability(actor, {
          product_id: 'PROD-001',
          events: [],
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('verifyCertificate', () => {
    it('should verify a certificate and increment count', async () => {
      const orgId = 'org-1';
      const cert = {
        id: 'cert-1',
        organization_id: orgId,
        certificate_id: 'CERT-001',
        title: 'Authenticity Cert',
        type: 'authenticity',
        status: 'valid',
        holder: {},
        issuer: {},
        credentials: [],
        blockchain_tx_hash: '0xabc',
        issue_date: null,
        expiry_date: null,
        verification_count: 0,
        last_verified_at: null,
        save: jest.fn().mockResolvedValue({}),
      };
      (certificateRepo.findOne as jest.Mock).mockResolvedValue(cert);

      const result = await service.verifyCertificate(orgId, 'CERT-001');

      expect(result.is_valid).toBe(true);
      expect(result.verification_count).toBe(1);
    });

    it('should throw NotFoundException for unknown certificate', async () => {
      (certificateRepo.findOne as jest.Mock).mockResolvedValue(null);

      await expect(
        service.verifyCertificate('org-1', 'UNKNOWN'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('revokeCertificate', () => {
    it('should revoke a valid certificate', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      const cert = {
        id: 'cert-1',
        organization_id: orgId,
        certificate_id: 'CERT-001',
        title: 'Authenticity Cert',
        status: 'valid',
        save: jest.fn().mockResolvedValue({}),
      };
      (certificateRepo.findOne as jest.Mock).mockResolvedValue(cert);

      const result = await service.revokeCertificate(orgId, 'CERT-001', 'Expired', actor);

      expect(cert.status).toBe('revoked');
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw ConflictException if already revoked', async () => {
      const cert = {
        id: 'cert-1',
        organization_id: 'org-1',
        certificate_id: 'CERT-001',
        status: 'revoked',
      };
      (certificateRepo.findOne as jest.Mock).mockResolvedValue(cert);

      await expect(
        service.revokeCertificate('org-1', 'CERT-001', 'Expired', { id: 'user-1' }),
      ).rejects.toThrow(ConflictException);
    });
  });
});
