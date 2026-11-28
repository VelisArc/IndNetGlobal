import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CredentialEntity, CredentialType, CredentialStatus } from '../entities/credential.entity';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

@Injectable()
export class CredentialService {
  private readonly logger = new Logger(CredentialService.name);
  private readonly encryptionKey: Buffer;
  private readonly algorithm = 'aes-256-gcm';

  constructor(
    @InjectRepository(CredentialEntity)
    private readonly credentialRepo: Repository<CredentialEntity>,
    private readonly configService: ConfigService,
  ) {
    const key = this.configService.get('CREDENTIAL_ENCRYPTION_KEY') || 'default-key-change-in-production';
    this.encryptionKey = crypto.scryptSync(key, 'salt', 32);
  }

  async encrypt(data: Record<string, any>): Promise<Record<string, any>> {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(this.algorithm, this.encryptionKey, iv);

    const plaintext = JSON.stringify(data);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return {
      encrypted: encrypted.toString('base64'),
      iv: iv.toString('base64'),
      auth_tag: authTag.toString('base64'),
      algorithm: this.algorithm,
    };
  }

  async decrypt(encryptedData: Record<string, any>): Promise<Record<string, any>> {
    try {
      const { encrypted, iv, auth_tag, algorithm } = encryptedData;

      if (!encrypted || !iv || !auth_tag) {
        throw new Error('Invalid encrypted data format');
      }

      const decipher = crypto.createDecipheriv(
        algorithm || this.algorithm,
        this.encryptionKey,
        Buffer.from(iv, 'base64'),
      );

      decipher.setAuthTag(Buffer.from(auth_tag, 'base64'));

      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(encrypted, 'base64')),
        decipher.final(),
      ]);

      return JSON.parse(decrypted.toString('utf8'));
    } catch (error) {
      this.logger.error('Decryption failed:', error);
      throw new Error('Failed to decrypt credential');
    }
  }

  async createCredential(
    organizationId: string,
    name: string,
    type: CredentialType,
    data: Record<string, any>,
    actorId?: string,
    options?: {
      description?: string;
      expires_at?: Date;
    },
  ): Promise<CredentialEntity> {
    const encrypted = await this.encrypt(data);

    const credential = this.credentialRepo.create({
      organization_id: organizationId,
      name,
      type,
      encrypted_data: encrypted,
      description: options?.description,
      expires_at: options?.expires_at,
      status: CredentialStatus.ACTIVE,
      created_by: actorId,
    });

    return this.credentialRepo.save(credential);
  }

  async getCredentialById(id: string): Promise<CredentialEntity | null> {
    return this.credentialRepo.findOne({ where: { id } });
  }

  async getCredential(organizationId: string, id: string): Promise<CredentialEntity | null> {
    return this.credentialRepo.findOne({ where: { id, organization_id: organizationId } });
  }

  async getDecryptedCredential(organizationId: string, id: string): Promise<Record<string, any>> {
    const credential = await this.getCredential(organizationId, id);
    if (!credential) throw new Error('Credential not found');

    if (credential.status !== CredentialStatus.ACTIVE) {
      throw new Error(`Credential is ${credential.status}`);
    }

    if (credential.expires_at && credential.expires_at < new Date()) {
      throw new Error('Credential has expired');
    }

    // Update usage stats
    await this.credentialRepo.update(id, {
      last_used_at: new Date(),
      usage_count: credential.usage_count + 1,
    });

    return this.decrypt(credential.encrypted_data);
  }

  async listCredentials(
    organizationId: string,
    filters?: {
      type?: CredentialType;
      status?: CredentialStatus;
    },
    page = 1,
    limit = 20,
  ): Promise<{ items: CredentialEntity[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (filters?.type) where.type = filters.type;
    if (filters?.status) where.status = filters.status;

    const [items, total] = await this.credentialRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    // Remove encrypted data from list response
    for (const item of items) {
      (item as any).encrypted_data = undefined;
    }

    return { items, total };
  }

  async updateCredential(
    organizationId: string,
    id: string,
    updates: Partial<CredentialEntity>,
  ): Promise<CredentialEntity> {
    const credential = await this.getCredential(organizationId, id);
    if (!credential) throw new Error('Credential not found');

    const allowedFields: Array<keyof CredentialEntity> = [
      'name',
      'description',
      'status',
      'expires_at',
    ];

    for (const key of allowedFields) {
      if (updates[key] !== undefined) (credential as any)[key] = updates[key];
    }

    return this.credentialRepo.save(credential);
  }

  async rotateCredential(
    organizationId: string,
    id: string,
    newData: Record<string, any>,
    actorId?: string,
  ): Promise<CredentialEntity> {
    const oldCredential = await this.getCredential(organizationId, id);
    if (!oldCredential) throw new Error('Credential not found');

    const encrypted = await this.encrypt(newData);

    const newCredential = this.credentialRepo.create({
      organization_id: organizationId,
      name: oldCredential.name,
      description: oldCredential.description,
      type: oldCredential.type,
      encrypted_data: encrypted,
      status: CredentialStatus.ACTIVE,
      created_by: actorId,
      rotated_from: oldCredential.id,
    });

    const saved = await this.credentialRepo.save(newCredential);

    // Revoke old credential
    oldCredential.status = CredentialStatus.REVOKED;
    await this.credentialRepo.save(oldCredential);

    return saved;
  }

  async revokeCredential(organizationId: string, id: string): Promise<void> {
    const credential = await this.getCredential(organizationId, id);
    if (!credential) throw new Error('Credential not found');

    credential.status = CredentialStatus.REVOKED;
    await this.credentialRepo.save(credential);
  }

  async deleteCredential(organizationId: string, id: string): Promise<void> {
    const credential = await this.getCredential(organizationId, id);
    if (!credential) throw new Error('Credential not found');

    // Only allow deletion of revoked/expired credentials
    if (credential.status === CredentialStatus.ACTIVE) {
      throw new Error('Cannot delete active credential. Revoke first.');
    }

    await this.credentialRepo.remove(credential);
  }

  async checkExpiringCredentials(organizationId: string, days = 30): Promise<CredentialEntity[]> {
    const cutoff = new Date(Date.now() + days * 86400000);

    return this.credentialRepo
      .createQueryBuilder('cred')
      .where('cred.organization_id = :orgId', { orgId: organizationId })
      .andWhere('cred.status = :status', { status: CredentialStatus.ACTIVE })
      .andWhere('cred.expires_at IS NOT NULL')
      .andWhere('cred.expires_at <= :cutoff', { cutoff })
      .orderBy('cred.expires_at', 'ASC')
      .getMany();
  }

  async autoRotateExpiringCredentials(organizationId: string, days = 7): Promise<number> {
    const expiring = await this.checkExpiringCredentials(organizationId, days);
    let rotated = 0;

    for (const credential of expiring) {
      // In a real implementation, this would integrate with external systems
      // to generate new credentials automatically
      this.logger.warn(`Credential ${credential.name} (${credential.id}) expires soon: ${credential.expires_at}`);
      rotated++;
    }

    return rotated;
  }

  // Credential templates for common types
  static getCredentialTemplate(type: CredentialType): Record<string, any> {
    const templates: Record<CredentialType, Record<string, any>> = {
      [CredentialType.API_KEY]: {
        api_key: '',
        header_name: 'X-API-Key',
      },
      [CredentialType.BASIC_AUTH]: {
        username: '',
        password: '',
      },
      [CredentialType.BEARER_TOKEN]: {
        token: '',
      },
      [CredentialType.OAUTH2]: {
        client_id: '',
        client_secret: '',
        token_url: '',
        scope: '',
        access_token: '',
        refresh_token: '',
        expires_at: null,
      },
      [CredentialType.JWT]: {
        jwt: '',
      },
      [CredentialType.CERTIFICATE]: {
        cert: '',
        key: '',
        passphrase: '',
      },
      [CredentialType.SSH_KEY]: {
        private_key: '',
        public_key: '',
        passphrase: '',
      },
      [CredentialType.DATABASE]: {
        host: '',
        port: 5432,
        database: '',
        username: '',
        password: '',
        ssl: false,
      },
      [CredentialType.CUSTOM]: {},
    };

    return templates[type] || {};
  }
}