import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import {
  EncryptionKey,
  KeyStatus,
  KeyAlgorithm,
  Secret,
  SecretType,
  SecretStatus,
  SecretVersion,
  SecretVersionStatus,
  KeyRotation,
  RotationStatus,
  AccessLog,
  AccessAction,
} from '../entities';

/* ================================================================ DTOs */

export interface CreateKeyDto {
  keyName: string;
  algorithm?: KeyAlgorithm;
}

export interface CreateSecretDto {
  secretName: string;
  secretType: SecretType;
  value: string;
  description?: string;
}

export interface RotateSecretDto {
  newValue: string;
}

export interface RotateKeyDto {
  rotationIntervalDays: number;
}

export interface GetSecretValueDto {
  secretId: string;
}

export interface SecretVersionResponse {
  id: string;
  versionNumber: number;
  status: SecretVersionStatus;
  createdAt: Date;
  createdBy: string;
}

export interface SecretResponse {
  id: string;
  secretName: string;
  secretType: SecretType;
  status: SecretStatus;
  description?: string;
  currentVersionId?: string;
  createdBy: string;
  updatedBy?: string;
  createdAt: Date;
  updatedAt: Date;
  versions?: SecretVersionResponse[];
}

/* ================================================================ SERVICE */

@Injectable()
export class KeyVaultService {
  private readonly logger = new Logger(KeyVaultService.name);

  private readonly masterKey: Buffer;

  constructor(
    @InjectRepository(EncryptionKey)
    private readonly keyRepository: Repository<EncryptionKey>,
    @InjectRepository(Secret)
    private readonly secretRepository: Repository<Secret>,
    @InjectRepository(SecretVersion)
    private readonly versionRepository: Repository<SecretVersion>,
    @InjectRepository(KeyRotation)
    private readonly rotationRepository: Repository<KeyRotation>,
    @InjectRepository(AccessLog)
    private readonly accessLogRepository: Repository<AccessLog>,
  ) {
    // Derive a deterministic master key from env; in production this must come
    // from a cloud KMS (AWS KMS / Azure Key Vault / GCP KMS).
    const envMaster = process.env.KEY_VAULT_MASTER_KEY;
    if (!envMaster || envMaster.length < 32) {
      this.logger.warn(
        'KEY_VAULT_MASTER_KEY not set or too short; using fallback. Not safe for production.',
      );
    }
    this.masterKey = crypto
      .createHash('sha256')
      .update(envMaster || 'dev-master-key-change-me-in-production')
      .digest();
  }

  /* ============================================================== KEYS */

  async createKey(
    organizationId: string,
    userId: string,
    dto: CreateKeyDto,
  ): Promise<EncryptionKey> {
    const existing = await this.keyRepository.findOne({
      where: { organizationId, keyName: dto.keyName },
    });
    if (existing) {
      throw new ConflictException(
        `Encryption key "${dto.keyName}" already exists`,
      );
    }

    const keyMaterial = crypto.randomBytes(32).toString('base64');
    const wrapped = this.encryptValue(keyMaterial);

    const key = this.keyRepository.create({
      organizationId,
      keyName: dto.keyName,
      algorithm: dto.algorithm ?? KeyAlgorithm.AES_256_GCM,
      wrappedKeyMaterial: wrapped,
      keyEncryptionKeyRef: 'master-v1',
      status: KeyStatus.ACTIVE,
      createdBy: userId,
    });
    return this.keyRepository.save(key);
  }

  async listKeys(organizationId: string): Promise<EncryptionKey[]> {
    return this.keyRepository.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async getKey(organizationId: string, id: string): Promise<EncryptionKey> {
    const key = await this.keyRepository.findOne({
      where: { id, organizationId },
    });
    if (!key) {
      throw new NotFoundException(`Encryption key ${id} not found`);
    }
    return key;
  }

  async rotateKey(
    organizationId: string,
    keyId: string,
    userId: string,
    dto: RotateKeyDto,
  ): Promise<KeyRotation> {
    const key = await this.getKey(organizationId, keyId);

    const rotation = this.rotationRepository.create({
      organizationId,
      keyId,
      currentVersionId: key.id,
      status: RotationStatus.IN_PROGRESS,
      scheduledAt: new Date(),
      rotationIntervalDays: dto.rotationIntervalDays,
      nextRotationAt: new Date(
        Date.now() + dto.rotationIntervalDays * 24 * 60 * 60 * 1000,
      ),
    });
    const saved = await this.rotationRepository.save(rotation);

    // Generate new key material
    const newKeyMaterial = crypto.randomBytes(32).toString('base64');
    const wrapped = this.encryptValue(newKeyMaterial);

    const newKey = this.keyRepository.create({
      organizationId,
      keyName: `${key.keyName}-v${Date.now()}`,
      algorithm: key.algorithm,
      wrappedKeyMaterial: wrapped,
      keyEncryptionKeyRef: 'master-v1',
      status: KeyStatus.ACTIVE,
      createdBy: userId,
    });
    const savedKey = await this.keyRepository.save(newKey);

    // Mark old key as retired
    key.status = KeyStatus.RETIRED;
    key.retiredAt = new Date();
    await this.keyRepository.save(key);

    rotation.newVersionId = savedKey.id;
    rotation.status = RotationStatus.COMPLETED;
    rotation.completedAt = new Date();
    await this.rotationRepository.save(rotation);

    this.logger.log(
      `Rotated encryption key ${keyId} -> ${savedKey.id} for org ${organizationId}`,
    );

    return rotation;
  }

  async retireKey(
    organizationId: string,
    keyId: string,
  ): Promise<EncryptionKey> {
    const key = await this.getKey(organizationId, keyId);
    key.status = KeyStatus.RETIRED;
    key.retiredAt = new Date();
    return this.keyRepository.save(key);
  }

  /* ============================================================== SECRETS */

  async createSecret(
    organizationId: string,
    userId: string,
    dto: CreateSecretDto,
  ): Promise<SecretResponse> {
    const existing = await this.secretRepository.findOne({
      where: { organizationId, secretName: dto.secretName },
    });
    if (existing) {
      throw new ConflictException(
        `Secret "${dto.secretName}" already exists`,
      );
    }

    const secret = this.secretRepository.create({
      organizationId,
      secretName: dto.secretName,
      secretType: dto.secretType,
      status: SecretStatus.ACTIVE,
      description: dto.description ?? null,
      createdBy: userId,
      updatedBy: userId,
    });
    const savedSecret = await this.secretRepository.save(secret);

    const version = await this.createSecretVersion(
      organizationId,
      savedSecret.id,
      1,
      dto.value,
      userId,
    );

    savedSecret.currentVersionId = version.id;
    await this.secretRepository.save(savedSecret);

    await this.logAccess(
      organizationId,
      userId,
      AccessAction.CREATE,
      undefined,
      savedSecret.id,
      version.id,
      true,
    );

    return this.formatSecret(savedSecret, [version]);
  }

  async listSecrets(organizationId: string): Promise<SecretResponse[]> {
    const secrets = await this.secretRepository.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });

    const result: SecretResponse[] = [];
    for (const secret of secrets) {
      const versions = await this.versionRepository.find({
        where: { organizationId, secretId: secret.id },
        order: { versionNumber: 'DESC' },
      });
      result.push(this.formatSecret(secret, versions));
    }
    return result;
  }

  private async getSecretEntity(
    organizationId: string,
    id: string,
  ): Promise<Secret> {
    const secret = await this.secretRepository.findOne({
      where: { id, organizationId },
    });
    if (!secret) {
      throw new NotFoundException(`Secret ${id} not found`);
    }
    return secret;
  }

  async getSecret(organizationId: string, id: string): Promise<SecretResponse> {
    const secret = await this.getSecretEntity(organizationId, id);
    const versions = await this.versionRepository.find({
      where: { organizationId, secretId: secret.id },
      order: { versionNumber: 'DESC' },
    });
    return this.formatSecret(secret, versions);
  }

  async getSecretValue(
    organizationId: string,
    userId: string,
    secretId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{ value: string; version: number }> {
    const secret = await this.secretRepository.findOne({
      where: { id: secretId, organizationId },
    });
    if (!secret) {
      throw new NotFoundException(`Secret ${secretId} not found`);
    }
    if (secret.status !== SecretStatus.ACTIVE) {
      throw new BadRequestException(`Secret ${secretId} is not active`);
    }

    const current = await this.versionRepository.findOne({
      where: {
        organizationId,
        secretId,
        status: SecretVersionStatus.CURRENT,
      },
    });
    if (!current) {
      throw new NotFoundException(`No current version for secret ${secretId}`);
    }

    const value = this.decryptValue(current.encryptedValue);

    await this.logAccess(
      organizationId,
      userId,
      AccessAction.READ,
      undefined,
      secretId,
      current.id,
      true,
      ipAddress,
      userAgent,
    );

    return { value, version: current.versionNumber };
  }

  async rotateSecret(
    organizationId: string,
    userId: string,
    secretId: string,
    dto: RotateSecretDto,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<SecretResponse> {
    const secret = await this.getSecretEntity(organizationId, secretId);
    if (secret.status !== SecretStatus.ACTIVE) {
      throw new BadRequestException(`Secret ${secretId} is not active`);
    }

    const currentVersion = await this.versionRepository.findOne({
      where: {
        organizationId,
        secretId,
        status: SecretVersionStatus.CURRENT,
      },
    });

    // Mark current as previous
    if (currentVersion) {
      currentVersion.status = SecretVersionStatus.PREVIOUS;
      await this.versionRepository.save(currentVersion);
    }

    // Determine next version number
    const maxVersion = await this.versionRepository
      .createQueryBuilder('v')
      .select('MAX(v.version_number)', 'max')
      .where('v.organization_id = :orgId AND v.secret_id = :secretId', {
        orgId: organizationId,
        secretId,
      })
      .getRawOne();
    const nextVersion = (Number(maxVersion?.max ?? 0) + 1) || 1;

    const newVersion = await this.createSecretVersion(
      organizationId,
      secretId,
      nextVersion,
      dto.newValue,
      userId,
      true,
    );

    secret.currentVersionId = newVersion.id;
    secret.updatedBy = userId;
    await this.secretRepository.save(secret);

    await this.logAccess(
      organizationId,
      userId,
      AccessAction.ROTATE,
      undefined,
      secretId,
      newVersion.id,
      true,
      ipAddress,
      userAgent,
    );

    return this.getSecret(organizationId, secretId);
  }

  async disableSecret(
    organizationId: string,
    secretId: string,
  ): Promise<SecretResponse> {
    const secret = await this.getSecretEntity(organizationId, secretId);
    secret.status = SecretStatus.DISABLED;
    await this.secretRepository.save(secret);
    return this.getSecret(organizationId, secretId);
  }

  async deleteSecret(organizationId: string, secretId: string): Promise<void> {
    const secret = await this.getSecretEntity(organizationId, secretId);
    await this.secretRepository.remove(secret);
  }

  /* ============================================================== VERSIONS */

  private async createSecretVersion(
    organizationId: string,
    secretId: string,
    versionNumber: number,
    value: string,
    createdBy: string,
    setCurrent = false,
  ): Promise<SecretVersion> {
    // Get a key to encrypt with
    const activeKey = await this.keyRepository.findOne({
      where: { organizationId, status: KeyStatus.ACTIVE },
    });
    if (!activeKey) {
      throw new BadRequestException(
        'No active encryption key found for this organization',
      );
    }

    const encrypted = this.encryptValue(value);

    // If setting as current, demote existing current versions
    if (setCurrent) {
      await this.versionRepository
        .createQueryBuilder()
        .update(SecretVersion)
        .set({ status: SecretVersionStatus.PREVIOUS })
        .where(
          'organization_id = :orgId AND secret_id = :secretId AND status = :status',
          { orgId: organizationId, secretId, status: SecretVersionStatus.CURRENT },
        )
        .execute();
    }

    const version = this.versionRepository.create({
      organizationId,
      secretId,
      versionNumber,
      encryptedValue: encrypted,
      encryptionKeyRef: activeKey.id,
      status: setCurrent
        ? SecretVersionStatus.CURRENT
        : SecretVersionStatus.PREVIOUS,
      createdBy,
    });
    return this.versionRepository.save(version);
  }

  /* ============================================================== ROTATION SCHEDULE */

  async listRotations(organizationId: string): Promise<KeyRotation[]> {
    return this.rotationRepository.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
  });
  }

  async getRotationsForKey(
    organizationId: string,
    keyId: string,
  ): Promise<KeyRotation[]> {
    return this.rotationRepository.find({
      where: { organizationId, keyId },
      order: { createdAt: 'DESC' },
    });
  }

  /* ============================================================== ACCESS LOGS */

  async listAccessLogs(
    organizationId: string,
    limit = 100,
  ): Promise<AccessLog[]> {
    return this.accessLogRepository.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
      take: Math.min(Math.max(limit, 1), 500),
    });
  }

  private async logAccess(
    organizationId: string,
    userId: string,
    action: AccessAction,
    keyId?: string | null,
    secretId?: string | null,
    versionId?: string | null,
    success = true,
    ipAddress?: string | null,
    userAgent?: string | null,
    errorMessage?: string | null,
  ): Promise<void> {
    try {
      const log = this.accessLogRepository.create({
        organizationId,
        userId,
        action,
        keyId: keyId ?? null,
        secretId: secretId ?? null,
        versionId: versionId ?? null,
        ipAddress,
        userAgent,
        success,
        errorMessage,
      });
      await this.accessLogRepository.save(log);
    } catch (err) {
      // Never fail the main operation because logging failed
      this.logger.error(`Failed to write access log: ${err.message}`);
    }
  }

  /* ============================================================== STATS */

  async getStats(organizationId: string): Promise<{
    totalKeys: number;
    activeKeys: number;
    totalSecrets: number;
    activeSecrets: number;
    totalRotations: number;
    totalAccessLogs: number;
  }> {
    const totalKeys = await this.keyRepository.count({ where: { organizationId } });
    const activeKeys = await this.keyRepository.count({
      where: { organizationId, status: KeyStatus.ACTIVE },
    });
    const totalSecrets = await this.secretRepository.count({ where: { organizationId } });
    const activeSecrets = await this.secretRepository.count({
      where: { organizationId, status: SecretStatus.ACTIVE },
    });
    const totalRotations = await this.rotationRepository.count({ where: { organizationId } });
    const totalAccessLogs = await this.accessLogRepository.count({ where: { organizationId } });

    return {
      totalKeys,
      activeKeys,
      totalSecrets,
      activeSecrets,
      totalRotations,
      totalAccessLogs,
    };
  }

  /* ============================================================== ENCRYPTION HELPERS */

  private encryptValue(plaintext: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.masterKey, iv);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    return Buffer.concat([iv, authTag, encrypted]).toString('base64');
  }

  private decryptValue(ciphertextB64: string): string {
    const data = Buffer.from(ciphertextB64, 'base64');
    const iv = data.subarray(0, 16);
    const authTag = data.subarray(16, 32);
    const encrypted = data.subarray(32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.masterKey, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString('utf8');
  }

  /* ============================================================== FORMATTERS */

  private formatSecret(
    secret: Secret,
    versions: SecretVersion[],
  ): SecretResponse {
    return {
      id: secret.id,
      secretName: secret.secretName,
      secretType: secret.secretType,
      status: secret.status,
      description: secret.description,
      currentVersionId: secret.currentVersionId,
      createdBy: secret.createdBy,
      updatedBy: secret.updatedBy,
      createdAt: secret.createdAt,
      updatedAt: secret.updatedAt,
      versions: versions.map((v) => ({
        id: v.id,
        versionNumber: v.versionNumber,
        status: v.status,
        createdAt: v.createdAt,
        createdBy: v.createdBy,
      })),
    };
  }
}
