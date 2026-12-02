import { Test, TestingModule } from '@nestjs/testing';
import { HazmatService } from './hazmat.service';
import { AuditService } from '../audit/audit.service';

describe('HazmatService', () => {
  let service: HazmatService;

  const actor = { id: 'user-1', organization_id: 'org-1', first_name: 'Test', last_name: 'User', email: 'test@example.com' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HazmatService,
        { provide: AuditService, useValue: { log: jest.fn() } },
        { provide: 'HazMatRegisterRepository', useValue: {} },
        { provide: 'HazMatSdsRepository', useValue: {} },
        { provide: 'HazMatDeclarationRepository', useValue: {} },
        { provide: 'HazMatIncompatibilityRepository', useValue: {} },
        { provide: 'HazMatStorageZoneRepository', useValue: {} },
      ],
    }).compile();

    service = module.get(HazmatService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('exposes register, SDS, declaration and summary surfaces', () => {
    expect(typeof service.listRegister).toBe('function');
    expect(typeof service.createRegister).toBe('function');
    expect(typeof service.createSds).toBe('function');
    expect(typeof service.createDeclaration).toBe('function');
    expect(typeof service.getSummary).toBe('function');
  });

  describe('createDeclaration validation', () => {
    it('rejects empty items', async () => {
      await expect(
        service.createDeclaration(actor, { transport_mode: 'road', items: [] } as any),
      ).rejects.toThrow(/items/);
    });

    it('rejects missing transport mode', async () => {
      await expect(
        service.createDeclaration(actor, { items: [] } as any),
      ).rejects.toThrow();
    });
  });
});
