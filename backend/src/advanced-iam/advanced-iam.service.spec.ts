import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdvancedIamService } from './advanced-iam.service';
import { PermissionTemplate } from './entities/permission-template.entity';
import { AccessRequest, SessionAnalytics } from './entities/access-request.entity';
import { JustInTimeAccessRequest, RoleHierarchy } from './entities/jit-access.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';

describe('AdvancedIamService', () => {
  let service: AdvancedIamService;

  const mockPermissionTemplateRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
    remove: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  const mockAccessRequestRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
  };

  const mockSessionAnalyticsRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  const mockJITAccessRequestRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
  };

  const mockRoleHierarchyRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
    remove: jest.fn(),
  };

  const mockAuditService = {
    log: jest.fn(),
  };

  const mockNotificationService = {
    sendInApp: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdvancedIamService,
        {
          provide: getRepositoryToken(PermissionTemplate),
          useValue: mockPermissionTemplateRepository,
        },
        {
          provide: getRepositoryToken(AccessRequest),
          useValue: mockAccessRequestRepository,
        },
        {
          provide: getRepositoryToken(SessionAnalytics),
          useValue: mockSessionAnalyticsRepository,
        },
        {
          provide: getRepositoryToken(JustInTimeAccessRequest),
          useValue: mockJITAccessRequestRepository,
        },
        {
          provide: getRepositoryToken(RoleHierarchy),
          useValue: mockRoleHierarchyRepository,
        },
        {
          provide: AuditService,
          useValue: mockAuditService,
        },
        {
          provide: NotificationService,
          useValue: mockNotificationService,
        },
      ],
    }).compile();

    service = module.get<AdvancedIamService>(AdvancedIamService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Permission Templates', () => {
    it('should create a permission template', async () => {
      const createDto = {
        name: 'Test Template',
        description: 'Test Description',
        template_type: 'role_based' as const,
        permissions: ['products:read', 'products:write'],
      };

      const expectedResult = { id: 'test-id', ...createDto, organization_id: 'org-1', status: 'active', is_system: false };

      mockPermissionTemplateRepository.create.mockReturnValue(createDto);
      mockPermissionTemplateRepository.save.mockResolvedValue(expectedResult);

      const result = await service.createPermissionTemplate(createDto, 'org-1', 'user-1');

      expect(result).toEqual(expectedResult);
      expect(mockPermissionTemplateRepository.create).toHaveBeenCalledWith({
        ...createDto,
        organization_id: 'org-1',
        name: createDto.name.trim(),
        is_system: false,
      });
    });

    it('should throw NotFoundException for non-existent template', async () => {
      mockPermissionTemplateRepository.findOne.mockResolvedValue(null);

      await expect(service.getPermissionTemplate('non-existent', 'org-1')).rejects.toThrow(
        'Permission template not found',
      );
    });
  });

  describe('Access Requests', () => {
    it('should create an access request', async () => {
      const createDto = {
        resource_type: 'product',
        resource_id: 'prod-1',
        permissions: ['read', 'write'],
      };

      const expectedResult = {
        id: 'request-1',
        ...createDto,
        organization_id: 'org-1',
        requester_id: 'user-1',
        status: 'pending',
        retry_count: 0,
      };

      mockAccessRequestRepository.create.mockReturnValue(createDto);
      mockAccessRequestRepository.save.mockResolvedValue(expectedResult);

      const result = await service.createAccessRequest(createDto, 'org-1', 'user-1');

      expect(result.id).toBeDefined();
      expect(result.resource_type).toBe('product');
    });
  });

  describe('JIT Access', () => {
    it('should create JIT access request with correct expiration', async () => {
      const createDto = {
        target_user_id: 'user-2',
        resource_type: 'production',
        permissions: ['read', 'write'],
        auto_revoke_after_minutes: 60,
      };

      const expectedResult = {
        id: 'jit-1',
        ...createDto,
        organization_id: 'org-1',
        requester_id: 'user-1',
        status: 'pending',
        granted_at: new Date(),
        expires_at: expect.any(Date),
      };

      mockJITAccessRequestRepository.create.mockReturnValue(createDto);
      mockJITAccessRequestRepository.save.mockResolvedValue(expectedResult);

      const result = await service.createJITAccessRequest(createDto, 'org-1', 'user-1');

      expect(result.id).toBeDefined();
      expect(result.expires_at).toBeInstanceOf(Date);
    });
  });

  describe('Role Hierarchy', () => {
    it('should create role hierarchy relationship', async () => {
      const expectedResult = {
        organization_id: 'org-1',
        parent_role: 'owner',
        child_role: 'org_admin',
        inheritance_depth: 1,
      };

      mockRoleHierarchyRepository.findOne.mockResolvedValue(null);
      mockRoleHierarchyRepository.create.mockReturnValue(expectedResult);
      mockRoleHierarchyRepository.save.mockResolvedValue(expectedResult);

      const result = await service.createRoleHierarchy('org-1', 'owner', 'org_admin');

      expect(result.parent_role).toBe('owner');
      expect(result.child_role).toBe('org_admin');
      expect(result.inheritance_depth).toBe(1);
    });

    it('should throw ConflictException for existing relationship', async () => {
      mockRoleHierarchyRepository.findOne.mockResolvedValue({ id: 'existing' });

      await expect(service.createRoleHierarchy('org-1', 'owner', 'org_admin')).rejects.toThrow(
        'Role hierarchy relationship already exists',
      );
    });
  });
});