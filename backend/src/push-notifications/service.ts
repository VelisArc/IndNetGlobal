import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PushDevice, PushCampaign, PushNotification } from './entities';

export interface Paginated<T> {
  items: T[];
  total: number;
}

@Injectable()
export class PushNotificationsService {
  constructor(
    @InjectRepository(PushDevice)
    private readonly deviceRepo: Repository<PushDevice>,
    @InjectRepository(PushCampaign)
    private readonly campaignRepo: Repository<PushCampaign>,
    @InjectRepository(PushNotification)
    private readonly notifRepo: Repository<PushNotification>,
  ) {}

  async registerDevice(organizationId: string, data: any): Promise<PushDevice> {
    const existing = await this.deviceRepo.findOne({
      where: { provider: data.provider, device_token: data.device_token },
    });
    if (existing) {
      existing.organization_id = organizationId;
      existing.user_id = data.user_id ?? null;
      existing.device_model = data.device_model ?? null;
      existing.os = data.os ?? null;
      existing.os_version = data.os_version ?? null;
      existing.app_version = data.app_version ?? null;
      existing.is_active = true;
      existing.metadata = data.metadata ?? {};
      return this.deviceRepo.save(existing);
    }
    const device = this.deviceRepo.create({
      organization_id: organizationId,
      user_id: data.user_id ?? null,
      provider: data.provider,
      device_token: data.device_token,
      device_model: data.device_model ?? null,
      os: data.os ?? null,
      os_version: data.os_version ?? null,
      app_version: data.app_version ?? null,
      metadata: data.metadata ?? {},
      is_active: true,
    });
    return this.deviceRepo.save(device);
  }

  async listDevices(organizationId: string): Promise<PushDevice[]> {
    return this.deviceRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async createCampaign(organizationId: string, actorId: string, data: any): Promise<PushCampaign> {
    const campaign = this.campaignRepo.create({
      organization_id: organizationId,
      name: data.name,
      title: data.title,
      body: data.body,
      data: data.data ?? {},
      target_user_ids: data.target_user_ids ?? [],
      target_roles: data.target_roles ?? [],
      status: data.status ?? 'draft',
      scheduled_at: data.scheduled_at ?? null,
      created_by: actorId,
    });
    return this.campaignRepo.save(campaign);
  }

  async listCampaigns(organizationId: string): Promise<PushCampaign[]> {
    return this.campaignRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async getCampaign(id: string, organizationId: string): Promise<PushCampaign> {
    const c = await this.campaignRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!c) throw new NotFoundException('Push campaign not found');
    return c;
  }

  async sendNotification(data: any): Promise<PushNotification> {
    const n = this.notifRepo.create({
      organization_id: data.organization_id,
      user_id: data.user_id ?? null,
      campaign_id: data.campaign_id ?? null,
      provider: data.provider,
      device_token: data.device_token,
      title: data.title,
      body: data.body,
      data: data.data ?? {},
      status: 'pending',
    });
    return this.notifRepo.save(n);
  }

  async listNotifications(organizationId: string): Promise<PushNotification[]> {
    return this.notifRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: 100,
    });
  }
}
