import { Injectable, Logger } from '@nestjs/common';

export interface ApiKey {
  id: string;
  name: string;
  orgId: string;
  keyPrefix: string;
  scopes: string[];
  isActive: boolean;
  lastUsedAt?: Date;
  createdAt: Date;
  expiresAt?: Date;
}

export interface SdkDoc {
  id: string;
  name: string;
  language: string;
  version: string;
  downloadUrl: string;
}

@Injectable()
export class DeveloperPortalService {
  private readonly logger = new Logger(DeveloperPortalService.name);

  async listApiKeys(orgId: string): Promise<ApiKey[]> {
    this.logger.log(`Listing API keys for org ${orgId}`);
    return [];
  }

  async createApiKey(orgId: string, data: Partial<ApiKey>): Promise<ApiKey> {
    this.logger.log(`Creating API key for org ${orgId}`);
    return {
      id: crypto.randomUUID(),
      name: data.name || 'Untitled Key',
      orgId,
      keyPrefix: 'indnet_',
      scopes: data.scopes || [],
      isActive: data.isActive ?? true,
      createdAt: new Date(),
      expiresAt: data.expiresAt,
    };
  }

  async listSdkDocs(): Promise<SdkDoc[]> {
    return [];
  }
}