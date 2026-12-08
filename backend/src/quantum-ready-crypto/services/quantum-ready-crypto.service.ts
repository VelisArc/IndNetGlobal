import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository } from 'typeorm';
import {
  QuantumCryptoKey,
  CryptoOperation,
  KeyStatus,
  KeyAlgorithm,
  KeyUsage,
} from '../entities';
import {
  CreateKeyDto,
  UpdateKeyDto,
  ListKeysDto,
  KeyResponseDto,
} from '../dto';

@Injectable()
export class QuantumReadyCryptoService {
  private readonly logger = new Logger(QuantumReadyCryptoService.name);

  constructor(
    @InjectRepository(QuantumCryptoKey)
    private readonly keyRepository: Repository<QuantumCryptoKey>,
    @InjectRepository(CryptoOperation)
    private readonly operationRepository: Repository<CryptoOperation>,
  ) {}

  async createKey(
    dto: CreateKeyDto,
    organizationId: string,
    userId: string,
  ): Promise<KeyResponseDto> {
    const key = this.keyRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? KeyStatus.DRAFT,
      key_usage: dto.key_usage ?? [KeyUsage.ENCRYPTION, KeyUsage.DECRYPTION],
      key_size: dto.key_size ?? 2048,
      key_metadata: dto.key_metadata ?? {},
      certificates: dto.certificates ?? [],
      expires_at: dto.expires_at,
      is_quantum_resistant: dto.is_quantum_resistant ?? false,
      usage_count: 0,
      max_usage_count: dto.max_usage_count ?? 0,
    });
    const saved = await this.keyRepository.save(key);
    return this.toResponse(saved);
  }

  async listKeys(
    dto: ListKeysDto,
    organizationId: string,
  ): Promise<{ data: KeyResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.keyRepository
      .createQueryBuilder('k')
      .where('k.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(k.key_name ILIKE :search OR k.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.key_type) {
      qb.andWhere('k.key_type = :type', { type: dto.key_type });
    }
    if (dto.status) {
      qb.andWhere('k.status = :status', { status: dto.status });
    }
    if (dto.algorithm) {
      qb.andWhere('k.algorithm = :algo', { algo: dto.algorithm });
    }

    qb.orderBy('k.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getKey(
    id: string,
    organizationId: string,
  ): Promise<KeyResponseDto> {
    const key = await this.keyRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!key) {
      throw new NotFoundException('Crypto key not found');
    }
    return this.toResponse(key);
  }

  async updateKey(
    id: string,
    dto: UpdateKeyDto,
    organizationId: string,
  ): Promise<KeyResponseDto> {
    const key = await this.keyRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!key) {
      throw new NotFoundException('Crypto key not found');
    }
    Object.assign(key, dto);
    const saved = await this.keyRepository.save(key);
    return this.toResponse(saved);
  }

  async deleteKey(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const key = await this.keyRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!key) {
      throw new NotFoundException('Crypto key not found');
    }
    await this.keyRepository.remove(key);
  }

  async rotateKey(
    id: string,
    organizationId: string,
    newKeyParams?: DeepPartial<QuantumCryptoKey>,
  ): Promise<any> {
    const key = await this.keyRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!key) {
      throw new NotFoundException('Crypto key not found');
    }
    if (key.status === KeyStatus.REVOKED) {
      throw new BadRequestException('Cannot rotate a revoked key');
    }

    key.rotated_from_key_id = key.id;
    key.status = KeyStatus.REVOKED;
    key.revoked_at = new Date();
    key.revocation_reason = 'Rotated to new key';
    await this.keyRepository.save(key);

    const newKeyData: DeepPartial<QuantumCryptoKey> = {
      ...(newKeyParams ?? {}),
      organization_id: organizationId,
      created_by_id: key.created_by_id,
      key_name: newKeyParams?.key_name ?? `${key.key_name} (rotated)`,
      key_type: newKeyParams?.key_type ?? key.key_type,
      algorithm: newKeyParams?.algorithm ?? key.algorithm,
      status: KeyStatus.ACTIVE,
      key_usage: newKeyParams?.key_usage ?? key.key_usage,
      key_size: newKeyParams?.key_size ?? key.key_size,
      is_quantum_resistant:
        newKeyParams?.is_quantum_resistant ?? key.is_quantum_resistant,
      rotated_from_key_id: key.id,
      usage_count: 0,
    };
    const newKey = this.keyRepository.create(newKeyData);
    const savedNewKey = await this.keyRepository.save(newKey);

    key.rotated_to_key_id = savedNewKey.id;
    await this.keyRepository.save(key);

    return {
      oldKeyId: key.id,
      newKeyId: savedNewKey.id,
      rotated_at: new Date(),
    };
  }

  async revokeKey(
    id: string,
    organizationId: string,
    reason: string,
  ): Promise<any> {
    const key = await this.keyRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!key) {
      throw new NotFoundException('Crypto key not found');
    }
    key.status = KeyStatus.REVOKED;
    key.revoked_at = new Date();
    key.revocation_reason = reason;
    const saved = await this.keyRepository.save(key);
    return { keyId: saved.id, status: saved.status, revoked_at: saved.revoked_at };
  }

  async recordOperation(
    keyId: string,
    organizationId: string,
    userId: string,
    operationType: string,
    inputDataHash: string,
    outputDataHash: string,
    params: any = {},
    success: boolean = true,
    durationMs: number = 0,
    errorMessage?: string,
  ): Promise<any> {
    const key = await this.keyRepository.findOne({
      where: { id: keyId, organization_id: organizationId },
    });
    if (!key) {
      throw new NotFoundException('Key not found');
    }

    const operation = this.operationRepository.create({
      organization_id: organizationId,
      key_id: keyId,
      user_id: userId,
      operation_type: operationType,
      input_data_hash: inputDataHash,
      output_data_hash: outputDataHash,
      operation_params: params ?? {},
      duration_ms: durationMs,
      success,
      error_message: errorMessage,
    });
    const saved = await this.operationRepository.save(operation);

    key.usage_count += 1;
    if (key.max_usage_count > 0 && key.usage_count >= key.max_usage_count) {
      key.status = KeyStatus.INACTIVE;
    }
    await this.keyRepository.save(key);

    return { operationId: saved.id, keyId, success, duration_ms: durationMs };
  }

  async getStats(organizationId: string): Promise<any> {
    const keys = await this.keyRepository.find({
      where: { organization_id: organizationId },
    });
    const operations = await this.operationRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_keys: keys.length,
      active_keys: keys.filter((k) => k.status === KeyStatus.ACTIVE).length,
      by_status: keys.reduce((acc, k) => {
        acc[k.status] = (acc[k.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: keys.reduce((acc, k) => {
        acc[k.key_type] = (acc[k.key_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_algorithm: keys.reduce((acc, k) => {
        acc[k.algorithm] = (acc[k.algorithm] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      quantum_resistant_keys: keys.filter(
        (k) => k.is_quantum_resistant,
      ).length,
      total_operations: operations.length,
      successful_operations: operations.filter((o) => o.success).length,
      failed_operations: operations.filter((o) => !o.success).length,
      total_usage_count: keys.reduce((s, k) => s + k.usage_count, 0),
      avg_operation_duration_ms:
        operations.length > 0
          ? Math.round(
              operations.reduce((s, o) => s + o.duration_ms, 0) /
                operations.length,
            )
          : 0,
    };
  }

  private toResponse(key: QuantumCryptoKey): KeyResponseDto {
    return {
      id: key.id,
      organization_id: key.organization_id,
      created_by_id: key.created_by_id,
      key_name: key.key_name,
      description: key.description,
      key_type: key.key_type,
      algorithm: key.algorithm,
      status: key.status,
      key_usage: key.key_usage,
      key_size: key.key_size,
      public_key: key.public_key,
      private_key: key.private_key,
      secret_key: key.secret_key,
      key_metadata: key.key_metadata,
      certificates: key.certificates,
      created_at_key: key.created_at_key,
      expires_at: key.expires_at,
      revoked_at: key.revoked_at,
      revocation_reason: key.revocation_reason,
      rotated_from_key_id: key.rotated_from_key_id,
      rotated_to_key_id: key.rotated_to_key_id,
      is_quantum_resistant: key.is_quantum_resistant,
      usage_count: key.usage_count,
      max_usage_count: key.max_usage_count,
      created_at: key.created_at,
      updated_at: key.updated_at,
    };
  }
}
