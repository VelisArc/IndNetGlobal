import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';
import { BlockList, isIP } from 'net';
import { isDeepStrictEqual } from 'util';
import {
  Device,
  DeviceActivity,
  DeviceCertificate,
  NetworkPolicy,
  AccessPolicy,
  AuthenticationSession,
  ThreatDetection,
  DetectionRule,
  DataClassification,
  DLPIncident,
  SecurityPosture,
  ZeroTrustArchitecture,
  DeviceStatus,
  TrustLevel,
  NetworkZone,
  PolicyAction,
  ThreatLevel,
  AuthenticationMethod,
} from '../entities/zero-trust.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export interface EnrollDeviceDto {
  deviceName: string;
  deviceType: string;
  operatingSystem?: string;
  osVersion?: string;
  deviceFingerprint: string;
  hardwareInfo?: Record<string, any>;
  userId?: string;
}

export interface UpdateDeviceDto {
  deviceName?: string;
  operatingSystem?: string;
  osVersion?: string;
  hardwareInfo?: Record<string, any>;
  softwareInventory?: Record<string, any>;
  securityConfig?: Record<string, any>;
  complianceChecks?: Record<string, any>;
  isManaged?: boolean;
  isEncrypted?: boolean;
  hasEndpointProtection?: boolean;
}

export interface CreateNetworkPolicyDto {
  name: string;
  description?: string;
  sourceZone: NetworkZone;
  sourceIpRange?: string;
  destinationZone: NetworkZone;
  destinationIpRange?: string;
  protocol?: string;
  portRange?: string;
  action: PolicyAction;
  priority?: number;
  conditions?: Record<string, any>;
  effectiveFrom?: Date;
  effectiveUntil?: Date;
}

export interface CreateAccessPolicyDto {
  name: string;
  description?: string;
  subjectType: string;
  subjectAttributes?: Record<string, any>;
  resourceType: string;
  resourceAttributes?: Record<string, any>;
  action: string;
  effect: PolicyAction;
  conditions?: Record<string, any>;
  obligations?: Record<string, any>;
  priority?: number;
}

export interface CreateDetectionRuleDto {
  name: string;
  description?: string;
  ruleType: string;
  logic: Record<string, any>;
  thresholds?: Record<string, any>;
  defaultThreatLevel: ThreatLevel;
  mitreAttckTags?: string[];
}

export interface EvaluateAccessDto {
  subjectType: string;
  subjectAttributes: Record<string, any>;
  resourceType: string;
  resourceAttributes: Record<string, any>;
  action: string;
  context?: Record<string, any>;
}

export interface CreateAuthSessionDto {
  userId: string;
  deviceId?: string;
  authMethod: AuthenticationMethod;
  authContext?: Record<string, any>;
  mfaDetails?: Record<string, any>;
  deviceContext?: Record<string, any>;
  networkContext?: Record<string, any>;
  locationContext?: Record<string, any>;
  expiresInMinutes?: number;
}

@Injectable()
export class ZeroTrustService {
  constructor(
    @InjectRepository(Device)
    private deviceRepository: Repository<Device>,
    @InjectRepository(DeviceActivity)
    private deviceActivityRepository: Repository<DeviceActivity>,
    @InjectRepository(DeviceCertificate)
    private deviceCertificateRepository: Repository<DeviceCertificate>,
    @InjectRepository(NetworkPolicy)
    private networkPolicyRepository: Repository<NetworkPolicy>,
    @InjectRepository(AccessPolicy)
    private accessPolicyRepository: Repository<AccessPolicy>,
    @InjectRepository(AuthenticationSession)
    private authSessionRepository: Repository<AuthenticationSession>,
    @InjectRepository(ThreatDetection)
    private threatDetectionRepository: Repository<ThreatDetection>,
    @InjectRepository(DetectionRule)
    private detectionRuleRepository: Repository<DetectionRule>,
    @InjectRepository(DataClassification)
    private dataClassificationRepository: Repository<DataClassification>,
    @InjectRepository(DLPIncident)
    private dlpIncidentRepository: Repository<DLPIncident>,
    @InjectRepository(SecurityPosture)
    private securityPostureRepository: Repository<SecurityPosture>,
    @InjectRepository(ZeroTrustArchitecture)
    private ztaRepository: Repository<ZeroTrustArchitecture>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private eventEmitter: EventEmitter2,
  ) {}

  async enrollDevice(
    organizationId: string,
    dto: EnrollDeviceDto,
  ): Promise<Device> {
    if (!dto || !this.hasText(dto.deviceName) || !this.hasText(dto.deviceType) || !this.hasText(dto.deviceFingerprint)) {
      throw new BadRequestException('deviceName, deviceType, and deviceFingerprint are required');
    }
    if (dto.userId) {
      const user = await this.userRepository.findOne({
        where: { id: dto.userId, organization_id: organizationId, status: 'active' },
        select: ['id'],
      });
      if (!user) throw new BadRequestException('Device user must be an active member of this organization');
    }
    const existing = await this.deviceRepository.findOne({
      where: { deviceFingerprint: dto.deviceFingerprint },
    });

    if (existing) {
      throw new BadRequestException('Device already enrolled');
    }

    const device = this.deviceRepository.create({
      deviceName: dto.deviceName,
      deviceType: dto.deviceType,
      operatingSystem: dto.operatingSystem,
      osVersion: dto.osVersion,
      deviceFingerprint: dto.deviceFingerprint,
      hardwareInfo: dto.hardwareInfo,
      userId: dto.userId,
      organizationId,
      status: DeviceStatus.UNKNOWN,
      trustLevel: TrustLevel.NEVER_TRUST,
      trustScore: 0,
      enrolledAt: new Date(),
    });

    const saved = await this.deviceRepository.save(device);

    await this.logDeviceActivity(saved.id, organizationId, 'enrolled', {
      deviceName: dto.deviceName,
      deviceType: dto.deviceType,
    });

    this.eventEmitter.emit('zts.device.enrolled', {
      deviceId: saved.id,
      organizationId,
    });

    return saved;
  }

  async updateDevice(
    organizationId: string,
    deviceId: string,
    dto: UpdateDeviceDto,
  ): Promise<Device> {
    if (!dto || typeof dto !== 'object' || Array.isArray(dto)) throw new BadRequestException('Device updates must be an object');
    for (const field of ['deviceName', 'operatingSystem', 'osVersion'] as const) {
      if (dto[field] !== undefined && typeof dto[field] !== 'string') throw new BadRequestException(`${field} must be a string`);
    }
    for (const field of ['hardwareInfo', 'softwareInventory', 'securityConfig', 'complianceChecks'] as const) {
      const value = dto[field];
      if (value !== undefined && value !== null && (typeof value !== 'object' || Array.isArray(value))) {
        throw new BadRequestException(`${field} must be an object`);
      }
    }
    for (const field of ['isManaged', 'isEncrypted', 'hasEndpointProtection'] as const) {
      if (dto[field] !== undefined && typeof dto[field] !== 'boolean') throw new BadRequestException(`${field} must be a boolean`);
    }
    const device = await this.deviceRepository.findOne({
      where: { id: deviceId, organizationId },
    });

    if (!device) {
      throw new NotFoundException('Device not found');
    }

    for (const field of [
      'deviceName', 'operatingSystem', 'osVersion', 'hardwareInfo', 'softwareInventory',
      'securityConfig', 'complianceChecks', 'isManaged', 'isEncrypted', 'hasEndpointProtection',
    ] as const) {
      if (dto[field] !== undefined) (device as any)[field] = dto[field];
    }
    device.lastSeenAt = new Date();

    const saved = await this.deviceRepository.save(device);

    this.eventEmitter.emit('zts.device.updated', {
      deviceId: saved.id,
      organizationId,
    });

    return saved;
  }

  async getDevice(organizationId: string, deviceId: string): Promise<Device> {
    const device = await this.deviceRepository.findOne({
      where: { id: deviceId, organizationId },
      relations: ['activities', 'certificates_'],
    });

    if (!device) {
      throw new NotFoundException('Device not found');
    }

    return device;
  }

  async findDevices(
    organizationId: string,
    filters?: {
      userId?: string;
      status?: DeviceStatus;
      trustLevel?: TrustLevel;
      deviceType?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{ devices: Device[]; total: number }> {
    const { userId, status, trustLevel, deviceType, page = 1, limit = 20 } = filters || {};
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 500) {
      throw new BadRequestException('page must be >= 1 and limit must be between 1 and 500');
    }

    const queryBuilder = this.deviceRepository
      .createQueryBuilder('d')
      .where('d.organizationId = :organizationId', { organizationId });

    if (userId) queryBuilder.andWhere('d.userId = :userId', { userId });
    if (status) queryBuilder.andWhere('d.status = :status', { status });
    if (trustLevel) queryBuilder.andWhere('d.trustLevel = :trustLevel', { trustLevel });
    if (deviceType) queryBuilder.andWhere('d.deviceType = :deviceType', { deviceType });

    queryBuilder
      .orderBy('d.lastSeenAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [devices, total] = await queryBuilder.getManyAndCount();
    return { devices, total };
  }

  async assessDeviceTrust(organizationId: string, deviceId: string): Promise<Device> {
    const device = await this.deviceRepository.findOne({ where: { id: deviceId, organizationId }, relations: ['certificates_'] });
    if (!device) throw new NotFoundException('Device not found');

    let trustScore = 0;
    const trustFactors: Record<string, any> = {};
    const riskFactors: Record<string, any> = {};

    if (device.isManaged) {
      trustScore += 20;
      trustFactors.managed = true;
    } else {
      riskFactors.unmanaged = true;
    }

    if (device.isEncrypted) {
      trustScore += 15;
      trustFactors.encrypted = true;
    } else {
      riskFactors.unencrypted = true;
    }

    if (device.hasEndpointProtection) {
      trustScore += 15;
      trustFactors.endpointProtection = true;
    } else {
      riskFactors.noEndpointProtection = true;
    }

    if (device.lastComplianceCheckAt) {
      const daysSinceCheck = (Date.now() - device.lastComplianceCheckAt.getTime()) / (1000 * 60 * 60 * 24);
      if (daysSinceCheck <= 7 && device.status === DeviceStatus.COMPLIANT) {
        trustScore += 20;
        trustFactors.recentComplianceCheck = true;
      } else if (daysSinceCheck <= 30 && device.status === DeviceStatus.COMPLIANT) {
        trustScore += 10;
        trustFactors.recentComplianceCheck = true;
      } else {
        riskFactors.staleOrFailingComplianceCheck = true;
      }
    } else {
      riskFactors.noComplianceCheck = true;
    }

    const certificates = device.certificates_ || [];
    if (certificates.length > 0) {
      const validCerts = certificates.filter(c => c.isActive && c.expiresAt > new Date()).length;
      if (validCerts > 0) {
        trustScore += 15;
        trustFactors.validCertificates = validCerts;
      }
      else riskFactors.noValidCertificates = true;
    } else {
      riskFactors.noCertificates = true;
    }

    if (device.securityConfig?.firewallEnabled) {
      trustScore += 10;
      trustFactors.firewallEnabled = true;
    }

    if (device.securityConfig?.autoUpdatesEnabled) {
      trustScore += 5;
      trustFactors.autoUpdatesEnabled = true;
    }

    trustScore = Math.min(100, Math.max(0, trustScore));
    if ([DeviceStatus.QUARANTINED, DeviceStatus.BLOCKED, DeviceStatus.RETIRED].includes(device.status)) {
      trustScore = 0;
      riskFactors.deviceUnavailable = device.status;
    }

    let trustLevel: TrustLevel;
    if (trustScore >= 80) trustLevel = TrustLevel.HIGH;
    else if (trustScore >= 60) trustLevel = TrustLevel.MEDIUM;
    else if (trustScore >= 40) trustLevel = TrustLevel.LOW;
    else trustLevel = TrustLevel.NEVER_TRUST;

    device.trustScore = trustScore;
    device.trustLevel = trustLevel;
    device.trustFactors = trustFactors;
    device.riskFactors = riskFactors;
    const saved = await this.deviceRepository.save(device);

    this.eventEmitter.emit('zts.device.trust_assessed', {
      deviceId: saved.id,
      trustScore,
      trustLevel,
      organizationId: device.organizationId,
    });

    return saved;
  }

  async quarantineDevice(
    organizationId: string,
    deviceId: string,
    reason: string,
    userId: string,
  ): Promise<Device> {
    const device = await this.deviceRepository.findOne({
      where: { id: deviceId, organizationId },
    });

    if (!device) throw new NotFoundException('Device not found');

    device.status = DeviceStatus.QUARANTINED;
    device.trustLevel = TrustLevel.NEVER_TRUST;
    device.quarantinedAt = new Date();
    device.quarantineReason = reason;

    const saved = await this.deviceRepository.save(device);

    await this.logDeviceActivity(deviceId, organizationId, 'quarantined', {
      reason,
      quarantinedBy: userId,
    });

    this.eventEmitter.emit('zts.device.quarantined', {
      deviceId: saved.id,
      organizationId,
      reason,
    });

    return saved;
  }

  async blockDevice(
    organizationId: string,
    deviceId: string,
    reason: string,
    userId: string,
  ): Promise<Device> {
    const device = await this.deviceRepository.findOne({
      where: { id: deviceId, organizationId },
    });

    if (!device) throw new NotFoundException('Device not found');

    device.status = DeviceStatus.BLOCKED;
    device.trustLevel = TrustLevel.NEVER_TRUST;

    const saved = await this.deviceRepository.save(device);

    await this.logDeviceActivity(deviceId, organizationId, 'blocked', {
      reason,
      blockedBy: userId,
    });

    this.eventEmitter.emit('zts.device.blocked', {
      deviceId: saved.id,
      organizationId,
      reason,
    });

    return saved;
  }

  async retireDevice(
    organizationId: string,
    deviceId: string,
    userId: string,
  ): Promise<Device> {
    const device = await this.deviceRepository.findOne({
      where: { id: deviceId, organizationId },
    });

    if (!device) throw new NotFoundException('Device not found');

    device.status = DeviceStatus.RETIRED;

    const saved = await this.deviceRepository.save(device);

    await this.logDeviceActivity(deviceId, organizationId, 'retired', {
      retiredBy: userId,
    });

    this.eventEmitter.emit('zts.device.retired', {
      deviceId: saved.id,
      organizationId,
    });

    return saved;
  }

  async logDeviceActivity(
    deviceId: string,
    organizationId: string,
    activityType: string,
    details?: Record<string, any>,
    networkContext?: Record<string, any>,
    riskIndicators?: Record<string, any>,
  ): Promise<DeviceActivity> {
    const activity = this.deviceActivityRepository.create({
      organizationId,
      deviceId,
      activityType,
      details,
      networkContext,
      riskIndicators,
      timestamp: new Date(),
    });

    return this.deviceActivityRepository.save(activity);
  }

  async createNetworkPolicy(
    organizationId: string,
    dto: CreateNetworkPolicyDto,
  ): Promise<NetworkPolicy> {
    if (!dto || typeof dto !== 'object' || Array.isArray(dto)) throw new BadRequestException('Network policy must be an object');
    if (!this.hasText(dto.name) || !Object.values(NetworkZone).includes(dto.sourceZone) ||
        !Object.values(NetworkZone).includes(dto.destinationZone) || !Object.values(PolicyAction).includes(dto.action)) {
      throw new BadRequestException('A name, valid source and destination zones, and a valid policy action are required');
    }
    if (!this.isValidIpRange(dto.sourceIpRange) || !this.isValidIpRange(dto.destinationIpRange) ||
        !this.isValidPortRange(dto.portRange)) {
      throw new BadRequestException('Network policy contains an invalid IP range or port range');
    }
    if (dto.priority !== undefined && !Number.isInteger(dto.priority)) {
      throw new BadRequestException('Network policy priority must be an integer');
    }
    const effectiveFrom = dto.effectiveFrom ? new Date(String(dto.effectiveFrom)) : undefined;
    const effectiveUntil = dto.effectiveUntil ? new Date(String(dto.effectiveUntil)) : undefined;
    if ((effectiveFrom && !Number.isFinite(effectiveFrom.getTime())) ||
        (effectiveUntil && !Number.isFinite(effectiveUntil.getTime()))) {
      throw new BadRequestException('Network policy effective dates must be valid dates');
    }
    if (effectiveFrom && effectiveUntil && effectiveFrom > effectiveUntil) {
      throw new BadRequestException('effectiveFrom must be earlier than or equal to effectiveUntil');
    }
    const policy = this.networkPolicyRepository.create({
      name: dto.name,
      description: dto.description,
      sourceZone: dto.sourceZone,
      sourceIpRange: dto.sourceIpRange,
      destinationZone: dto.destinationZone,
      destinationIpRange: dto.destinationIpRange,
      protocol: dto.protocol,
      portRange: dto.portRange,
      action: dto.action,
      priority: dto.priority,
      conditions: dto.conditions,
      effectiveFrom,
      effectiveUntil,
      organizationId,
    });

    return this.networkPolicyRepository.save(policy);
  }

  private isValidIpRange(range?: string): boolean {
    if (range === undefined) return true;
    if (typeof range !== 'string' || !range.trim()) return false;
    if (range.trim() === '*') return true;
    const [network, prefixText, ...extra] = range.trim().split('/');
    const family = isIP(network);
    if (!family || extra.length > 0) return false;
    if (prefixText === undefined) return true;
    if (!/^\d+$/.test(prefixText)) return false;
    return Number(prefixText) <= (family === 4 ? 32 : 128);
  }

  private hasText(value: unknown): value is string {
    return typeof value === 'string' && value.trim().length > 0;
  }

  private isValidPortRange(range?: string): boolean {
    if (range === undefined || range === '*') return true;
    if (typeof range !== 'string') return false;
    const parts = range.split('-');
    if (parts.length > 2 || !parts.every(part => /^\d+$/.test(part))) return false;
    const values = parts.map(Number);
    return values.every(port => port >= 1 && port <= 65535) &&
      (values.length === 1 || values[0] <= values[1]);
  }

  async findNetworkPolicies(
    organizationId: string,
    filters?: {
      sourceZone?: NetworkZone;
      destinationZone?: NetworkZone;
      enabled?: boolean;
    },
  ): Promise<NetworkPolicy[]> {
    const queryBuilder = this.networkPolicyRepository
      .createQueryBuilder('p')
      .where('p.organizationId = :organizationId', { organizationId });

    if (filters?.sourceZone) queryBuilder.andWhere('p.sourceZone = :sourceZone', { sourceZone: filters.sourceZone });
    if (filters?.destinationZone) queryBuilder.andWhere('p.destinationZone = :destinationZone', { destinationZone: filters.destinationZone });
    if (filters?.enabled !== undefined) queryBuilder.andWhere('p.enabled = :enabled', { enabled: filters.enabled });

    return queryBuilder.orderBy('p.priority', 'DESC').addOrderBy('p.createdAt', 'ASC').getMany();
  }

  async evaluateNetworkAccess(
    organizationId: string,
    sourceZone: NetworkZone,
    sourceIp: string,
    destinationZone: NetworkZone,
    destinationIp: string,
    protocol: string,
    port: number,
  ): Promise<PolicyAction> {
    const policies = await this.findNetworkPolicies(organizationId, {
      sourceZone,
      destinationZone,
      enabled: true,
    });
    const now = new Date();

    for (const policy of policies) {
      if ((policy.effectiveFrom && policy.effectiveFrom > now) ||
          (policy.effectiveUntil && policy.effectiveUntil < now)) continue;
      if (this.matchIpRange(sourceIp, policy.sourceIpRange) &&
          this.matchIpRange(destinationIp, policy.destinationIpRange) &&
          this.matchProtocol(protocol, policy.protocol) &&
          this.matchPort(port, policy.portRange) &&
          this.evaluateConditions({ sourceZone, sourceIp, destinationZone, destinationIp, protocol, port }, policy.conditions)) {
        return policy.action;
      }
    }

    return PolicyAction.DENY;
  }

  private matchIpRange(ip: string, range?: string): boolean {
    const ipFamily = isIP(ip);
    if (!ipFamily) return false;
    if (!range || range.trim() === '*') return true;

    const [network, prefixText, ...extra] = range.trim().split('/');
    if (!network || extra.length > 0) return false;
    const networkFamily = isIP(network);
    if (!networkFamily || networkFamily !== ipFamily) return false;

    try {
      const blockList = new BlockList();
      const family = ipFamily === 4 ? 'ipv4' : 'ipv6';
      if (prefixText === undefined) {
        blockList.addAddress(network, family);
      } else {
        if (!/^\d+$/.test(prefixText)) return false;
        const prefix = Number(prefixText);
        const maxPrefix = ipFamily === 4 ? 32 : 128;
        if (prefix > maxPrefix) return false;
        blockList.addSubnet(network, prefix, family);
      }
      return blockList.check(ip, family);
    } catch {
      return false;
    }
  }

  private matchProtocol(protocol: string, policyProtocol?: string): boolean {
    if (!policyProtocol) return true;
    return protocol.toLowerCase() === policyProtocol.toLowerCase();
  }

  private matchPort(port: number, portRange?: string): boolean {
    if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
    if (!portRange) return true;
    if (portRange === '*') return true;
    if (portRange.includes('-')) {
      const parts = portRange.split('-');
      if (parts.length !== 2 || !parts.every(part => /^\d+$/.test(part))) return false;
      const [start, end] = parts.map(Number);
      return start >= 1 && end <= 65535 && start <= end && port >= start && port <= end;
    }
    if (!/^\d+$/.test(portRange)) return false;
    return port === Number(portRange);
  }

  async createAccessPolicy(
    organizationId: string,
    dto: CreateAccessPolicyDto,
  ): Promise<AccessPolicy> {
    if (!dto || typeof dto !== 'object' || Array.isArray(dto)) throw new BadRequestException('Access policy must be an object');
    if (!this.hasText(dto.name) || !this.hasText(dto.subjectType) || !this.hasText(dto.resourceType) ||
        !this.hasText(dto.action) || !Object.values(PolicyAction).includes(dto.effect)) {
      throw new BadRequestException('A name, subject, resource, action, and valid policy effect are required');
    }
    const policy = this.accessPolicyRepository.create({
      name: dto.name,
      description: dto.description,
      subjectType: dto.subjectType,
      subjectAttributes: dto.subjectAttributes,
      resourceType: dto.resourceType,
      resourceAttributes: dto.resourceAttributes,
      action: dto.action,
      effect: dto.effect,
      conditions: dto.conditions,
      obligations: dto.obligations,
      priority: dto.priority,
      organizationId,
    });

    return this.accessPolicyRepository.save(policy);
  }

  async evaluateAccess(
    organizationId: string,
    dto: EvaluateAccessDto,
  ): Promise<{ decision: PolicyAction; policyId?: string; obligations?: Record<string, any> }> {
    if (!dto || typeof dto !== 'object' || Array.isArray(dto) ||
        !this.hasText(dto.subjectType) || !this.hasText(dto.resourceType) || !this.hasText(dto.action) ||
        !dto.subjectAttributes || typeof dto.subjectAttributes !== 'object' || Array.isArray(dto.subjectAttributes) ||
        !dto.resourceAttributes || typeof dto.resourceAttributes !== 'object' || Array.isArray(dto.resourceAttributes) ||
        (dto.context !== undefined && (!dto.context || typeof dto.context !== 'object' || Array.isArray(dto.context)))) {
      throw new BadRequestException('Access evaluation requires subject, resource, action, and attribute objects');
    }
    const policies = await this.accessPolicyRepository
      .createQueryBuilder('p')
      .where('p.organizationId = :organizationId', { organizationId })
      .andWhere('p.enabled = :enabled', { enabled: true })
      .andWhere('p.subjectType = :subjectType', { subjectType: dto.subjectType })
      .andWhere('p.resourceType = :resourceType', { resourceType: dto.resourceType })
      .andWhere('p.action = :action', { action: dto.action })
      .orderBy('p.priority', 'DESC')
      .getMany();

    for (const policy of policies) {
      if (this.matchAttributes(dto.subjectAttributes, policy.subjectAttributes) &&
          this.matchAttributes(dto.resourceAttributes, policy.resourceAttributes) &&
          this.evaluateConditions(dto.context || {}, policy.conditions)) {
        return {
          decision: policy.effect,
          policyId: policy.id,
          obligations: policy.obligations,
        };
      }
    }

    return { decision: PolicyAction.DENY };
  }

  private matchAttributes(requestAttrs: Record<string, any>, policyAttrs?: Record<string, any>): boolean {
    if (!requestAttrs || typeof requestAttrs !== 'object' || Array.isArray(requestAttrs)) return false;
    if (!policyAttrs) return true;
    for (const [key, value] of Object.entries(policyAttrs)) {
      if (!isDeepStrictEqual(requestAttrs[key], value)) return false;
    }
    return true;
  }

  private evaluateConditions(context: Record<string, any>, conditions?: Record<string, any>): boolean {
    if (conditions === undefined || conditions === null) return true;
    if (typeof conditions !== 'object' || Array.isArray(conditions)) return false;
    const entries = Object.entries(conditions);
    if (entries.length === 0) return true;

    if ('all' in conditions) {
      const remaining = Object.fromEntries(entries.filter(([key]) => key !== 'all'));
      return Array.isArray(conditions.all) && conditions.all.length > 0 &&
        conditions.all.every((condition: any) => this.evaluateConditions(context, condition)) &&
        this.evaluateConditions(context, remaining);
    }
    if ('any' in conditions) {
      const remaining = Object.fromEntries(entries.filter(([key]) => key !== 'any'));
      return Array.isArray(conditions.any) && conditions.any.length > 0 &&
        conditions.any.some((condition: any) => this.evaluateConditions(context, condition)) &&
        this.evaluateConditions(context, remaining);
    }
    if ('not' in conditions) return false;

    if (typeof conditions.field === 'string' || typeof conditions.attribute === 'string' || typeof conditions.path === 'string') {
      const allowedKeys = new Set(['field', 'attribute', 'path', 'operator', 'op', 'value']);
      if (entries.some(([key]) => !allowedKeys.has(key))) return false;
      const path = conditions.field || conditions.attribute || conditions.path;
      const operator = conditions.operator || conditions.op || 'eq';
      if (typeof path !== 'string' || !path.trim()) return false;
      return this.evaluateCondition(context, path, operator, conditions.value);
    }

    return entries.every(([path, expected]) => {
      if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
        const operator = expected.operator || expected.op;
        if (operator) {
          if (Object.keys(expected).some(key => !['operator', 'op', 'value'].includes(key))) return false;
          return this.evaluateCondition(context, path, operator, expected.value);
        }
        return false;
      }
      return this.evaluateCondition(context, path, 'eq', expected);
    });
  }

  private evaluateCondition(context: Record<string, any>, path: string, operator: string, expected: any): boolean {
    if (typeof path !== 'string' || !path.trim() || typeof operator !== 'string') return false;
    const actual = path.split('.').reduce((value, key) => value == null ? undefined : value[key], context as any);
    switch (String(operator).toLowerCase()) {
      case 'eq': case 'equals': return isDeepStrictEqual(actual, expected);
      case 'neq': case 'not_equals': return !isDeepStrictEqual(actual, expected);
      case 'in': return Array.isArray(expected) && expected.includes(actual);
      case 'not_in': return Array.isArray(expected) && !expected.includes(actual);
      case 'gt': return typeof actual === 'number' && typeof expected === 'number' && actual > expected;
      case 'gte': return typeof actual === 'number' && typeof expected === 'number' && actual >= expected;
      case 'lt': return typeof actual === 'number' && typeof expected === 'number' && actual < expected;
      case 'lte': return typeof actual === 'number' && typeof expected === 'number' && actual <= expected;
      case 'contains': return Array.isArray(actual) ? actual.includes(expected) : typeof actual === 'string' && typeof expected === 'string' && actual.includes(expected);
      case 'exists': return expected === false ? actual === undefined || actual === null : actual !== undefined && actual !== null;
      default: return false;
    }
  }

  async createAuthSession(
    organizationId: string,
    dto: CreateAuthSessionDto,
  ): Promise<AuthenticationSession> {
    if (!dto || typeof dto !== 'object' || Array.isArray(dto) || !this.hasText(dto.userId) ||
        !Object.values(AuthenticationMethod).includes(dto.authMethod)) {
      throw new BadRequestException('An active user and valid authentication method are required');
    }
    const user = await this.userRepository.findOne({
      where: { id: dto.userId, organization_id: organizationId, status: 'active' },
      select: ['id'],
    });
    if (!user) throw new BadRequestException('Session user must be an active member of this organization');

    const sessionToken = crypto.randomBytes(32).toString('hex');
    const refreshToken = crypto.randomBytes(32).toString('hex');

    const expiresInMinutes = dto.expiresInMinutes ?? 60;
    if (!Number.isInteger(expiresInMinutes) || expiresInMinutes < 1 || expiresInMinutes > 10080) {
      throw new BadRequestException('expiresInMinutes must be an integer between 1 and 10080');
    }
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + expiresInMinutes);

    let riskScore = 0;
    const riskAssessment: Record<string, any> = {};

    let device: Device | null = null;
    if (dto.deviceId) {
      device = await this.deviceRepository.findOne({ where: { id: dto.deviceId, organizationId } });
      if (!device) throw new BadRequestException('The device must belong to the authenticated organization');
    }
    if (device) {
      riskScore += (100 - device.trustScore) * 0.3;
      riskAssessment.deviceTrustScore = device.trustScore;
      riskAssessment.deviceTrustLevel = device.trustLevel;
    } else if (dto.deviceContext && !dto.deviceId) {
      riskScore += 30;
      riskAssessment.unknownDevice = true;
    }

    if (dto.networkContext?.isVpn) riskScore += 10;
    if (dto.networkContext?.isTor) riskScore += 40;
    if (dto.locationContext?.isHighRiskCountry) riskScore += 20;
    if (dto.authMethod !== AuthenticationMethod.MFA && dto.authMethod !== AuthenticationMethod.HARDWARE_KEY) {
      riskScore += 15;
    }

    riskScore = Math.min(100, riskScore);

    const session = this.authSessionRepository.create({
      organizationId,
      userId: dto.userId,
      deviceId: dto.deviceId,
      sessionToken,
      refreshToken,
      authMethod: dto.authMethod,
      authContext: dto.authContext,
      mfaDetails: dto.mfaDetails,
      deviceContext: dto.deviceContext,
      networkContext: dto.networkContext,
      locationContext: dto.locationContext,
      riskAssessment,
      riskScore,
      issuedAt: new Date(),
      expiresAt,
    });

    const saved = await this.authSessionRepository.save(session);

    this.eventEmitter.emit('zts.auth.session_created', {
      sessionId: saved.id,
      userId: dto.userId,
      organizationId,
      riskScore,
    });

    return saved;
  }

  async validateSession(
    organizationId: string,
    sessionToken: string,
  ): Promise<AuthenticationSession | null> {
    const session = await this.authSessionRepository.findOne({
      where: { sessionToken, organizationId, status: 'active' },
      relations: ['device'],
    });

    if (!session) return null;

    if (session.expiresAt < new Date()) {
      session.status = 'expired';
      await this.authSessionRepository.save(session);
      return null;
    }

    session.lastActivityAt = new Date();
    await this.authSessionRepository.save(session);

    return session;
  }

  async revokeSession(
    organizationId: string,
    sessionToken: string,
    reason: string,
  ): Promise<void> {
    const session = await this.authSessionRepository.findOne({
      where: { sessionToken, organizationId },
    });

    if (!session) throw new NotFoundException('Session not found');

    session.status = 'revoked';
    session.revokedAt = new Date();
    session.revocationReason = reason;

    await this.authSessionRepository.save(session);

    this.eventEmitter.emit('zts.auth.session_revoked', {
      sessionId: session.id,
      userId: session.userId,
      organizationId,
      reason,
    });
  }

  async createDetectionRule(
    organizationId: string,
    userId: string,
    dto: CreateDetectionRuleDto,
  ): Promise<DetectionRule> {
    if (!dto || typeof dto !== 'object' || Array.isArray(dto)) throw new BadRequestException('Detection rule must be an object');
    if (!this.hasText(dto.name) || !this.hasText(dto.ruleType) || !dto.logic ||
        typeof dto.logic !== 'object' || Array.isArray(dto.logic) || Object.keys(dto.logic).length === 0 ||
        !Object.values(ThreatLevel).includes(dto.defaultThreatLevel)) {
      throw new BadRequestException('Detection rules require a name, type, non-empty logic, and valid threat level');
    }
    const rule = this.detectionRuleRepository.create({
      name: dto.name,
      description: dto.description,
      ruleType: dto.ruleType,
      logic: dto.logic,
      thresholds: dto.thresholds,
      defaultThreatLevel: dto.defaultThreatLevel,
      mitreAttckTags: dto.mitreAttckTags,
      organizationId,
      createdById: userId,
    });

    return this.detectionRuleRepository.save(rule);
  }

  async evaluateDetectionRules(
    organizationId: string,
    entityType: string,
    entityId: string,
    context: Record<string, any>,
  ): Promise<ThreatDetection[]> {
    const rules = await this.detectionRuleRepository.find({
      where: { organizationId, enabled: true },
    });

    const detections: ThreatDetection[] = [];

    for (const rule of rules) {
      if (this.matchRule(rule, entityType, context)) {
        const detection = this.threatDetectionRepository.create({
          organizationId,
          detectionRuleId: rule.id,
          name: rule.name,
          description: rule.description,
          threatLevel: rule.defaultThreatLevel,
          sourceEntityType: entityType,
          sourceEntityId: entityId,
          indicators: context,
          status: 'open',
          detectedAt: new Date(),
        });

        const saved = await this.threatDetectionRepository.save(detection);
        detections.push(saved);

        this.eventEmitter.emit('zts.threat.detected', {
          detectionId: saved.id,
          ruleId: rule.id,
          threatLevel: rule.defaultThreatLevel,
          organizationId,
        });
      }
    }

    return detections;
  }

  private matchRule(rule: DetectionRule, entityType: string, context: Record<string, any>): boolean {
    const logic = rule.logic;
    if (!logic || typeof logic !== 'object' || Array.isArray(logic)) return false;
    const allowedEntityTypes = logic.entityTypes || logic.entity_types || logic.entityType || logic.entity_type;
    if (allowedEntityTypes) {
      const allowed = Array.isArray(allowedEntityTypes) ? allowedEntityTypes : [allowedEntityTypes];
      if (!allowed.includes(entityType)) return false;
    }
    const conditions = logic.conditions ?? logic.when ?? logic;
    if (!conditions || typeof conditions !== 'object' || Array.isArray(conditions)) return false;
    const conditionEntries = Object.keys(conditions).filter(key => !['entityType', 'entity_type', 'entityTypes', 'entity_types'].includes(key));
    if (!conditionEntries.length) return false;
    if (conditions === logic) {
      const conditionLogic = Object.fromEntries(conditionEntries.map(key => [key, (conditions as any)[key]]));
      return this.evaluateConditions(context, conditionLogic);
    }
    return this.evaluateConditions(context, conditions);
  }

  async findThreats(
    organizationId: string,
    filters?: {
      status?: string;
      threatLevel?: ThreatLevel;
      sourceEntityType?: string;
      startDate?: Date;
      endDate?: Date;
      page?: number;
      limit?: number;
    },
  ): Promise<{ threats: ThreatDetection[]; total: number }> {
    const { status, threatLevel, sourceEntityType, startDate, endDate, page = 1, limit = 20 } = filters || {};
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 500) {
      throw new BadRequestException('page must be >= 1 and limit must be between 1 and 500');
    }
    if ((startDate && !Number.isFinite(startDate.getTime())) || (endDate && !Number.isFinite(endDate.getTime()))) {
      throw new BadRequestException('Threat date filters must be valid dates');
    }
    if (startDate && endDate && startDate > endDate) {
      throw new BadRequestException('startDate must be earlier than or equal to endDate');
    }

    const queryBuilder = this.threatDetectionRepository
      .createQueryBuilder('t')
      .where('t.organizationId = :organizationId', { organizationId });

    if (status) queryBuilder.andWhere('t.status = :status', { status });
    if (threatLevel) queryBuilder.andWhere('t.threatLevel = :threatLevel', { threatLevel });
    if (sourceEntityType) queryBuilder.andWhere('t.sourceEntityType = :sourceEntityType', { sourceEntityType });
    if (startDate) queryBuilder.andWhere('t.detectedAt >= :startDate', { startDate });
    if (endDate) queryBuilder.andWhere('t.detectedAt <= :endDate', { endDate });

    queryBuilder
      .orderBy('t.detectedAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [threats, total] = await queryBuilder.getManyAndCount();
    return { threats, total };
  }

  async acknowledgeThreat(
    organizationId: string,
    threatId: string,
    userId: string,
  ): Promise<ThreatDetection> {
    const threat = await this.threatDetectionRepository.findOne({
      where: { id: threatId, organizationId },
    });

    if (!threat) throw new NotFoundException('Threat not found');

    threat.status = 'investigating';
    threat.acknowledgedAt = new Date();
    threat.acknowledgedById = userId;

    return this.threatDetectionRepository.save(threat);
  }

  async resolveThreat(
    organizationId: string,
    threatId: string,
    userId: string,
    resolutionNotes: string,
    remediationActions?: Record<string, any>,
  ): Promise<ThreatDetection> {
    const threat = await this.threatDetectionRepository.findOne({
      where: { id: threatId, organizationId },
    });

    if (!threat) throw new NotFoundException('Threat not found');

    threat.status = 'remediated';
    threat.resolvedAt = new Date();
    threat.resolvedById = userId;
    threat.resolutionNotes = resolutionNotes;
    threat.remediationActions = remediationActions;

    return this.threatDetectionRepository.save(threat);
  }

  async createDataClassification(
    organizationId: string,
    dto: Partial<DataClassification>,
  ): Promise<DataClassification> {
    if (!dto || typeof dto !== 'object' || Array.isArray(dto)) throw new BadRequestException('Data classification must be an object');
    if (!this.hasText(dto.name) || !this.hasText(dto.classificationLevel)) {
      throw new BadRequestException('A classification name and level are required');
    }
    const classification = this.dataClassificationRepository.create({
      name: dto.name,
      description: dto.description,
      classificationLevel: dto.classificationLevel,
      handlingRequirements: dto.handlingRequirements,
      retentionPolicy: dto.retentionPolicy,
      accessControls: dto.accessControls,
      encryptionRequirements: dto.encryptionRequirements,
      dlpPatterns: dto.dlpPatterns,
      isActive: dto.isActive,
      organizationId,
    });

    return this.dataClassificationRepository.save(classification);
  }

  async findDataClassifications(organizationId: string): Promise<DataClassification[]> {
    return this.dataClassificationRepository.find({
      where: { organizationId, isActive: true },
      order: { classificationLevel: 'ASC' },
    });
  }

  async createDLPIncident(
    organizationId: string,
    dto: Partial<DLPIncident>,
  ): Promise<DLPIncident> {
    if (!dto || typeof dto !== 'object' || Array.isArray(dto)) throw new BadRequestException('DLP incident must be an object');
    if (!this.hasText(dto.incidentType) || !this.hasText(dto.title)) {
      throw new BadRequestException('A DLP incident type and title are required');
    }
    if (dto.classificationId) {
      const classification = await this.dataClassificationRepository.findOne({
        where: { id: dto.classificationId, organizationId },
        select: ['id'],
      });
      if (!classification) throw new BadRequestException('DLP classification must belong to this organization');
    }
    if (dto.assignedToId) {
      const assignee = await this.userRepository.findOne({
        where: { id: dto.assignedToId, organization_id: organizationId, status: 'active' },
        select: ['id'],
      });
      if (!assignee) throw new BadRequestException('DLP assignee must be an active member of this organization');
    }
    const incident = this.dlpIncidentRepository.create({
      classificationId: dto.classificationId,
      incidentType: dto.incidentType,
      title: dto.title,
      description: dto.description,
      matchedPatterns: dto.matchedPatterns,
      dataSample: dto.dataSample,
      sourceContext: dto.sourceContext,
      destinationContext: dto.destinationContext,
      userContext: dto.userContext,
      assignedToId: dto.assignedToId,
      organizationId,
      status: 'open',
      detectedAt: new Date(),
    });

    const saved = await this.dlpIncidentRepository.save(incident);

    this.eventEmitter.emit('zts.dlp.incident', {
      incidentId: saved.id,
      organizationId,
      incidentType: dto.incidentType,
    });

    return saved;
  }

  async assessSecurityPosture(
    organizationId: string,
    userId: string,
  ): Promise<SecurityPosture> {
    const categories = [
      'identity',
      'device',
      'network',
      'application',
      'data',
      'infrastructure',
      'operations',
      'governance',
    ];

    const categoryScores: Record<string, number> = {};
    const findings: Record<string, string[]> = {};
    const recommendations: Record<string, string[]> = {};
    const assessments = await Promise.all(categories.map(category => this.assessCategory(organizationId, category)));

    let totalScore = 0;

    for (const [index, category] of categories.entries()) {
      const assessment = assessments[index];
      categoryScores[category] = assessment.score;
      findings[category] = assessment.findings;
      recommendations[category] = assessment.recommendations;
      totalScore += assessment.score;
    }

    const overallScore = Math.round(totalScore / categories.length);

    const posture = this.securityPostureRepository.create({
      organizationId,
      overallScore,
      categoryScores,
      findings,
      recommendations,
      benchmarks: await this.getBenchmarks(organizationId),
      assessedAt: new Date(),
      assessedById: userId,
    });

    return this.securityPostureRepository.save(posture);
  }

  private async assessCategory(
    organizationId: string,
    category: string,
  ): Promise<{ score: number; findings: any; recommendations: any }> {
    const signals: Array<{ name: string; passed: boolean; recommendation: string }> = [];
    const add = (name: string, passed: boolean, recommendation: string) => signals.push({ name, passed, recommendation });

    if (category === 'identity') {
      const [policies, sessions] = await Promise.all([
        this.accessPolicyRepository.find({ where: { organizationId, enabled: true } }),
        this.authSessionRepository.find({ where: { organizationId, status: 'active' } }),
      ]);
      add('At least one active access policy is configured', policies.length > 0, 'Create and enable organization access policies.');
      if (policies.length) {
        const conditional = policies.filter(policy => policy.conditions && Object.keys(policy.conditions).length > 0).length;
        add('Active access policies include contextual conditions', conditional === policies.length, 'Add context conditions to policies where access must depend on risk, device, location, or network.');
      }
      if (sessions.length) {
        const mfaSessions = sessions.filter(session => [AuthenticationMethod.MFA, AuthenticationMethod.HARDWARE_KEY].includes(session.authMethod)).length;
        add('Active sessions use MFA or a hardware key', mfaSessions === sessions.length, 'Require MFA or hardware-key authentication for active sessions.');
      }
    } else if (category === 'device') {
      const devices = await this.deviceRepository.find({ where: { organizationId } });
      if (!devices.length) add('Device inventory is available', false, 'Enroll devices before measuring endpoint posture.');
      for (const device of devices) {
        add(`Device ${device.deviceName} is compliant`, device.status === DeviceStatus.COMPLIANT, 'Resolve device compliance failures and run a current compliance assessment.');
        add(`Device ${device.deviceName} is managed`, device.isManaged, 'Enroll unmanaged endpoints in device management.');
        add(`Device ${device.deviceName} is encrypted`, device.isEncrypted, 'Enable storage encryption on the device.');
        add(`Device ${device.deviceName} has endpoint protection`, device.hasEndpointProtection, 'Enable endpoint protection on the device.');
      }
    } else if (category === 'network') {
      const policies = await this.networkPolicyRepository.find({ where: { organizationId, enabled: true } });
      const now = new Date();
      const activePolicies = policies.filter(policy =>
        (!policy.effectiveFrom || policy.effectiveFrom <= now) &&
        (!policy.effectiveUntil || policy.effectiveUntil >= now),
      );
      add('At least one active network policy is configured', activePolicies.length > 0, 'Create and enable network policies for the organization.');
      if (activePolicies.length) {
        add('Network policy set contains an explicit deny rule', activePolicies.some(policy => policy.action === PolicyAction.DENY), 'Add explicit deny rules for traffic that must not cross trust zones.');
        add('Network policies constrain traffic by address or conditions', activePolicies.every(policy =>
          Boolean(policy.sourceIpRange || policy.destinationIpRange || (policy.conditions && Object.keys(policy.conditions).length)),
        ), 'Constrain broad network rules with address ranges or evaluated conditions.');
      }
    } else if (category === 'application') {
      const policies = await this.accessPolicyRepository.find({ where: { organizationId, enabled: true } });
      const applicationPolicies = policies.filter(policy => /app|application|service/i.test(policy.resourceType));
      add('Application access policies are configured', applicationPolicies.length > 0, 'Create access policies for application and service resources.');
      if (applicationPolicies.length) {
        add('Application access is constrained by conditions', applicationPolicies.every(policy => Boolean(policy.conditions && Object.keys(policy.conditions).length)), 'Add contextual conditions to application access policies.');
      }
    } else if (category === 'data') {
      const [classifications, incidents] = await Promise.all([
        this.dataClassificationRepository.find({ where: { organizationId, isActive: true } }),
        this.dlpIncidentRepository.find({ where: { organizationId, status: In(['open', 'investigating']) } }),
      ]);
      add('Active data classifications are configured', classifications.length > 0, 'Define active data classifications and handling rules.');
      for (const classification of classifications) {
        add(`Classification ${classification.name} defines encryption requirements`, Boolean(classification.encryptionRequirements && Object.keys(classification.encryptionRequirements).length), 'Define encryption requirements for each active classification.');
        add(`Classification ${classification.name} defines access controls`, Boolean(classification.accessControls && Object.keys(classification.accessControls).length), 'Define access controls for each active classification.');
      }
      add('No DLP incidents are awaiting resolution', incidents.length === 0, 'Triage and resolve open DLP incidents.');
    } else if (category === 'infrastructure') {
      const devices = await this.deviceRepository.find({ where: { organizationId }, relations: ['certificates_'] });
      if (!devices.length) add('Infrastructure device inventory is available', false, 'Enroll infrastructure devices to assess their controls.');
      for (const device of devices) {
        const hasValidCertificate = (device.certificates_ || []).some(certificate => certificate.isActive && certificate.expiresAt > new Date());
        add(`Device ${device.deviceName} has a valid active certificate`, hasValidCertificate, 'Issue or renew a device certificate and keep it active.');
        add(`Device ${device.deviceName} has firewall protection enabled`, device.securityConfig?.firewallEnabled === true, 'Enable and report firewall status for the device.');
      }
    } else if (category === 'operations') {
      const [rules, detections] = await Promise.all([
        this.detectionRuleRepository.find({ where: { organizationId, enabled: true } }),
        this.threatDetectionRepository.find({ where: { organizationId } }),
      ]);
      add('At least one threat detection rule is enabled', rules.length > 0, 'Create and enable threat detection rules.');
      if (rules.length) add('Enabled detection rules contain executable conditions', rules.every(rule => Boolean(rule.logic && Object.keys(rule.logic).length)), 'Define conditions in each enabled detection rule.');
      const unresolved = detections.filter(detection => ['open', 'investigating'].includes(detection.status)).length;
      add('No detected threats are awaiting investigation', unresolved === 0, 'Investigate, contain, and resolve open threat detections.');
    } else if (category === 'governance') {
      const architecture = await this.ztaRepository.findOne({ where: { organizationId } });
      add('Zero Trust Architecture record is configured', Boolean(architecture), 'Create the organization Zero Trust Architecture record.');
      if (architecture) {
        const principles = architecture.principles || {};
        const enabledPrinciples = ['verifyExplicitly', 'leastPrivilegeAccess', 'assumeBreach'].filter(key => principles[key] === true).length;
        add('Core Zero Trust principles are recorded', enabledPrinciples === 3, 'Record implementation status for verify explicitly, least privilege, and assume breach.');
        const maturity = architecture.maturityModel || {};
        add('A valid maturity target is recorded', Number.isFinite(maturity.level) && Number.isFinite(maturity.targetLevel) && maturity.level >= 0 && maturity.targetLevel > 0 && maturity.level <= maturity.targetLevel, 'Set a valid current maturity level and target level.');
        add('Implementation status and gaps are tracked', Boolean(architecture.implementationStatus && Object.keys(architecture.implementationStatus).length) && Boolean(architecture.gaps && Object.keys(architecture.gaps).length), 'Track implementation status and identified gaps in the architecture record.');
      }
    }

    const passed = signals.filter(signal => signal.passed).length;
    return {
      score: signals.length ? Math.round((passed / signals.length) * 100) : 0,
      findings: signals.filter(signal => !signal.passed).map(signal => signal.name),
      recommendations: [...new Set(signals.filter(signal => !signal.passed).map(signal => signal.recommendation))],
    };
  }

  private async getBenchmarks(organizationId: string): Promise<Record<string, any>> {
    return {
      organizationId,
      comparisonAvailable: false,
      reason: 'No verified industry benchmark dataset is configured',
    };
  }

  async getOrCreateZTA(organizationId: string): Promise<ZeroTrustArchitecture> {
    let zta = await this.ztaRepository.findOne({ where: { organizationId } });

    if (!zta) {
      zta = this.ztaRepository.create({
        organizationId,
        principles: {
          verifyExplicitly: true,
          leastPrivilegeAccess: true,
          assumeBreach: true,
        },
        implementationStatus: {},
        components: {},
        maturityModel: {
          level: 1,
          targetLevel: 5,
        },
        roadmap: {},
        gaps: {},
        investments: {},
      });
      await this.ztaRepository.save(zta);
    }

    return zta;
  }

  async updateZTA(
    organizationId: string,
    updates: Partial<ZeroTrustArchitecture>,
  ): Promise<ZeroTrustArchitecture> {
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) throw new BadRequestException('Architecture updates must be an object');
    const zta = await this.getOrCreateZTA(organizationId);
    const mutableFields = new Set(['principles', 'implementationStatus', 'components', 'maturityModel', 'roadmap', 'gaps', 'investments']);
    for (const [field, value] of Object.entries(updates)) {
      if (!mutableFields.has(field)) continue;
      if (value !== undefined && value !== null && (typeof value !== 'object' || Array.isArray(value))) {
        throw new BadRequestException(`${field} must be a JSON object`);
      }
      (zta as any)[field] = value;
    }
    return this.ztaRepository.save(zta);
  }

  async getSecurityDashboard(organizationId: string): Promise<any> {
    const [
      totalDevices,
      compliantDevices,
      quarantinedDevices,
      blockedDevices,
      openThreats,
      criticalThreats,
      activeSessions,
      recentDLPIncidents,
    ] = await Promise.all([
      this.deviceRepository.count({ where: { organizationId } }),
      this.deviceRepository.count({ where: { organizationId, status: DeviceStatus.COMPLIANT } }),
      this.deviceRepository.count({ where: { organizationId, status: DeviceStatus.QUARANTINED } }),
      this.deviceRepository.count({ where: { organizationId, status: DeviceStatus.BLOCKED } }),
      this.threatDetectionRepository.count({ where: { organizationId, status: In(['open', 'investigating']) } }),
      this.threatDetectionRepository.count({ where: { organizationId, threatLevel: ThreatLevel.CRITICAL, status: In(['open', 'investigating']) } }),
      this.authSessionRepository.count({ where: { organizationId, status: 'active' } }),
      this.dlpIncidentRepository.count({ where: { organizationId, status: In(['open', 'investigating']), detectedAt: MoreThanOrEqual(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)) } }),
    ]);

    const latestPosture = await this.securityPostureRepository.findOne({
      where: { organizationId },
      order: { assessedAt: 'DESC' },
    });

    return {
      devices: {
        total: totalDevices,
        compliant: compliantDevices,
        quarantined: quarantinedDevices,
        blocked: blockedDevices,
        complianceRate: totalDevices > 0 ? (compliantDevices / totalDevices) * 100 : 0,
      },
      threats: {
        open: openThreats,
        critical: criticalThreats,
      },
      sessions: {
        active: activeSessions,
      },
      dlp: {
        recentIncidents: recentDLPIncidents,
      },
      posture: {
        overallScore: latestPosture?.overallScore || 0,
        lastAssessed: latestPosture?.assessedAt || null,
      },
    };
  }
}
