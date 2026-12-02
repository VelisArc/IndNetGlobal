import { Test, TestingModule } from '@nestjs/testing';
import { EpodService } from './epod.service';
import { AuditService } from '../audit/audit.service';

describe('EpodService', () => {
  let service: EpodService;

  const actor = { id: 'user-1', organization_id: 'org-1', first_name: 'Test', last_name: 'User', email: 'test@example.com' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EpodService,
        { provide: AuditService, useValue: { log: jest.fn() } },
        { provide: 'EpodDeliveryRepository', useValue: {} },
        { provide: 'EpodPhotoRepository', useValue: {} },
        { provide: 'EpodExceptionRepository', useValue: {} },
        { provide: 'EpodDocumentRepository', useValue: {} },
      ],
    }).compile();

    service = module.get(EpodService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('exposes delivery, photo, exception and document surfaces', () => {
    expect(typeof service.listDeliveries).toBe('function');
    expect(typeof service.createDelivery).toBe('function');
    expect(typeof service.addPhoto).toBe('function');
    expect(typeof service.addException).toBe('function');
    expect(typeof service.generateDocument).toBe('function');
    expect(typeof service.getSummary).toBe('function');
    expect(typeof service.getPerformance).toBe('function');
  });

  describe('createDelivery validation', () => {
    it('rejects missing delivery address', async () => {
      await expect(
        service.createDelivery(actor, { expected_lat: 19.076, expected_lng: 72.8777 } as any),
      ).rejects.toThrow();
    });
  });
});
