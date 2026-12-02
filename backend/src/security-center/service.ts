import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  MfaSetting,
  TrustedDevice,
  SecurityEvent,
  ApiSession,
  MfaStatus,
  TrustLevel,
  SecurityEventSeverity,
  ApiSessionStatus,
} from './entities';

@Injectable()
export class SecurityCenterService {
  constructor(
    @InjectRepository(MfaSetting)
    private readonly mfaRepo: Repository<MfaSetting>,
    @InjectRepository(TrustedDevice)
    private readonly deviceRepo: Repository<TrustedDevice>,
    @InjectRepository(SecurityEvent)
    private readonly eventRepo: Repository<SecurityEvent>,
    @InjectRepository(ApiSession)
    private readonly sessionRepo: Repository<ApiSession>,
  ) {}

  async getMfa(organizationId: string, userId: string): Promise<MfaSetting | null> {
    return this.mfaRepo.findOne({ where: { organization_id: organizationId, user_id: userId } });
  }

  async setupMfa(organizationId: string, userId: string, data: any): Promise<MfaSetting> {
    let mfa = await this.mfaRepo.findOne({ where: { organization_id: organizationId, user_id: userId } });
    if (!mfa) {
      mfa = this.mfaRepo.create({ organization_id: organizationId, user_id: userId, method: data.method, status: 'pending' });
    }
    mfa.method = data.method;
    mfa.secret = data.secret ?? null;
    mfa.phone = data.phone ?? null;
    mfa.email = data.email ?? null;
    mfa.status = 'pending' as MfaStatus;
    return this.mfaRepo.save(mfa);
  }

  async verifyMfa(organizationId: string, userId: string): Promise<MfaSetting> {
    const mfa = await this.getMfa(organizationId, userId);
    if (!mfa) throw new NotFoundException('MFA not set up');
    mfa.status = 'enabled' as MfaStatus;
    mfa.verified_at = new Date();
    return this.mfaRepo.save(mfa);
  }

  async listDevices(organizationId: string, userId: string): Promise<TrustedDevice[]> {
    return this.deviceRepo.find({
      where: { organization_id: organizationId, user_id: userId },
      order: { created_at: 'DESC' },
    });
  }

  async registerDevice(organizationId: string, userId: string, data: any): Promise<TrustedDevice> {
    const device = this.deviceRepo.create({
      organization_id: organizationId,
      user_id: userId,
      device_fingerprint: data.device_fingerprint,
      device_name: data.device_name ?? null,
      ip_address: data.ip_address ?? null,
      user_agent: data.user_agent ?? null,
      trust_level: data.trust_level ?? 'recognized',
      is_active: true,
    });
    return this.deviceRepo.save(device);
  }

  async logEvent(organizationId: string, data: any): Promise<SecurityEvent> {
    const event = this.eventRepo.create({
      organization_id: organizationId,
      user_id: data.user_id ?? null,
      event_type: data.event_type,
      severity: data.severity,
      description: data.description,
      metadata: data.metadata ?? {},
      ip_address: data.ip_address ?? null,
      user_agent: data.user_agent ?? null,
    });
    return this.eventRepo.save(event);
  }

  async listEvents(organizationId: string, limit = 100): Promise<SecurityEvent[]> {
    return this.eventRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: limit,
    });
  }

  async createSession(organizationId: string, userId: string, data: any): Promise<ApiSession> {
    const session = this.sessionRepo.create({
      organization_id: organizationId,
      user_id: userId,
      session_token: data.session_token,
      ip_address: data.ip_address ?? null,
      user_agent: data.user_agent ?? null,
      device_fingerprint: data.device_fingerprint ?? null,
      expires_at: data.expires_at,
      mfa_verified: data.mfa_verified ?? false,
    });
    return this.sessionRepo.save(session);
  }

  async listSessions(organizationId: string, userId: string): Promise<ApiSession[]> {
    return this.sessionRepo.find({
      where: { organization_id: organizationId, user_id: userId },
      order: { created_at: 'DESC' },
    });
  }

  async revokeSession(id: string, organizationId: string): Promise<void> {
    const session = await this.sessionRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!session) throw new NotFoundException('Session not found');
    session.status = 'revoked' as ApiSessionStatus;
    await this.sessionRepo.save(session);
  }
}
