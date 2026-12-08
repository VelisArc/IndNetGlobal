import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { PqcKey } from './entities/pqc-key.entity';
import {
  PQC_ALGORITHM,
  PQC_KEY_STATUS,
  PQC_OPERATION,
  PqcAlgorithm,
  PqcOperation,
} from './entities/pqc-key.entity';
import {
  requireFields,
  requireEnum,
  requireNumber,
  requireString,
  parsePagination,
} from '../utils/validation.util';

const SECURITY_STRENGTH: Record<string, number> = {
  'ml-kem-512': 128,
  'ml-kem-768': 192,
  'ml-kem-1024': 256,
  'ml-dsa-44': 128,
  'ml-dsa-65': 192,
  'ml-dsa-87': 256,
  'sphincs-plus-sha256-128f': 128,
  'sphincs-plus-shake-128f': 128,
  'falcon-512': 128,
  'falcon-1024': 256,
};

const KEY_SIZE_BITS: Record<string, number> = {
  'ml-kem-512': 768,
  'ml-kem-768': 1024,
  'ml-kem-1024': 1536,
  'ml-dsa-44': 1312,
  'ml-dsa-65': 1952,
  'ml-dsa-87': 2560,
  'sphincs-plus-sha256-128f': 32,
  'sphincs-plus-shake-128f': 32,
  'falcon-512': 1024,
  'falcon-1024': 1792,
}

@Injectable()
export class PostQuantumCryptoService {
  private readonly logger = new Logger(PostQuantumCryptoService.name);

  constructor(
    @InjectRepository(PqcKey)
    private readonly pqcRepo: Repository<PqcKey>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listKeys(orgId: string, filters: {
    status?: string;
    algorithm?: string;
    page: number;
    limit: number;
  }) {
    const qb = this.pqcRepo
      .createQueryBuilder('k')
      .where('k.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('k.status = :status', { status: filters.status });
    }
    if (filters.algorithm) {
      qb.andWhere('k.algorithm = :algorithm', { algorithm: filters.algorithm });
    }
    const [keys, total] = await qb
      .orderBy('k.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      keys,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async generateKey(actor: any, body: {
    key_label: string;
    algorithm?: string;
    is_primary?: boolean;
    expires_at?: string | null;
  }) {
    const orgId = actor.organization_id;
    requireFields(body, ['key_label']);
    const keyLabel = requireString(body.key_label, 'key_label', { min: 2, max: 200 });

    const algorithm = requireEnum(
      body.algorithm || 'ml-kem-768',
      'algorithm',
      PQC_ALGORITHM,
    );

    const existing = await this.pqcRepo.findOne({
      where: { organization_id: orgId, key_label: keyLabel },
    });
    if (existing) {
      throw new BadRequestException('A key with this label already exists');
    }

    // If this is primary, demote existing primary keys
    if (body.is_primary === true) {
      await this.pqcRepo.update(
        { organization_id: orgId, is_primary: true },
        { is_primary: false },
      );
    }

    const keyMaterial = this.mockKeyMaterial(algorithm);
    const securityStrength = SECURITY_STRENGTH[algorithm] || 128;
    const keySize = KEY_SIZE_BITS[algorithm] || 1024;

    const saved = await this.pqcRepo.save(this.pqcRepo.create({
      organization_id: orgId,
      key_label: keyLabel,
      algorithm,
      status: 'active',
      key_material: {
        public_key: keyMaterial.public_key,
        private_key: keyMaterial.private_key,
        key_size_bits: keySize,
      },
      operation_log: [],
      security_strength_bits: securityStrength,
      is_primary: body.is_primary === true,
      expires_at: body.expires_at || null,
      created_by: actor.id || null,
    }));

    await this.logOperation(saved.id, orgId, actor, 'keygen', algorithm, 0, true);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'pqc.key_generate',
      resource_type: 'pqc_key',
      resource_id: saved.id,
      metadata: { key_label: saved.key_label, algorithm: saved.algorithm },
    });

    await this.webhooks?.dispatchEvent(orgId, 'pqc.key_generated', {
      key_id: saved.id,
      key_label: saved.key_label,
      algorithm: saved.algorithm,
      security_strength_bits: securityStrength,
    });

    return saved;
  }

  async getKey(orgId: string, id: string) {
    const key = await this.pqcRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!key) throw new NotFoundException('PQC key not found');
    return key;
  }

  async rotateKey(actor: any, orgId: string, id: string) {
    const key = await this.pqcRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!key) throw new NotFoundException('PQC key not found');

    const newMaterial = this.mockKeyMaterial(key.algorithm);
    const updated = await this.pqcRepo.save(this.pqcRepo.merge(key, {
      status: 'rotated',
      key_material: {
        ...key.key_material,
        public_key: newMaterial.public_key,
        private_key: newMaterial.private_key,
      },
      rotated_at: new Date().toISOString(),
    }));

    await this.logOperation(updated.id, orgId, actor, 'rotate', key.algorithm, 0, true);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'pqc.key_rotate',
      resource_type: 'pqc_key',
      resource_id: id,
    });

    await this.webhooks?.dispatchEvent(orgId, 'pqc.key_rotated', {
      key_id: id,
      key_label: updated.key_label,
      algorithm: updated.algorithm,
    });

    return updated;
  }

  async revokeKey(actor: any, orgId: string, id: string) {
    const key = await this.pqcRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!key) throw new NotFoundException('PQC key not found');

    const updated = await this.pqcRepo.save(this.pqcRepo.merge(key, {
      status: 'revoked',
      revoked_at: new Date().toISOString(),
    }));

    await this.logOperation(updated.id, orgId, actor, 'rotate', key.algorithm, 0, true);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'pqc.key_revoke',
      resource_type: 'pqc_key',
      resource_id: id,
    });

    await this.webhooks?.dispatchEvent(orgId, 'pqc.key_revoked', {
      key_id: id,
      key_label: updated.key_label,
    });

    return updated;
  }

  async performOperation(actor: any, orgId: string, id: string, body: {
    operation: string;
    details?: Record<string, unknown>;
  }) {
    const key = await this.pqcRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!key) throw new NotFoundException('PQC key not found');

    const operation = requireEnum(body.operation, 'operation', PQC_OPERATION);
    const startMs = Date.now();
    const success = true;

    const durationMs = Date.now() - startMs;

    const logEntry: any = {
      operation,
      algorithm: key.algorithm,
      timestamp: new Date().toISOString(),
      duration_ms: durationMs,
      success,
      details: body.details || {},
    };

    const updated = await this.pqcRepo.save(this.pqcRepo.merge(key, {
      operation_log: [...(key.operation_log || []), logEntry],
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: `pqc.operation_${operation}`,
      resource_type: 'pqc_key',
      resource_id: id,
      metadata: { operation, algorithm: key.algorithm, duration_ms: durationMs },
    });

    return { key_id: id, operation, algorithm: key.algorithm, duration_ms: durationMs, success, log_entry: logEntry };
  }

  async getSummary(orgId: string) {
    const total = await this.pqcRepo.count({ where: { organization_id: orgId } });
    const active = await this.pqcRepo.count({
      where: { organization_id: orgId, status: 'active' },
    });
    const revoked = await this.pqcRepo.count({
      where: { organization_id: orgId, status: 'revoked' },
    });

    const byAlgorithm = await this.pqcRepo
      .createQueryBuilder('k')
      .select('k.algorithm', 'algorithm')
      .addSelect('COUNT(*)', 'count')
      .where('k.organization_id = :orgId', { orgId })
      .groupBy('k.algorithm')
      .getRawMany();

    return { total, active, revoked, by_algorithm: byAlgorithm };
  }

  private async logOperation(
    keyId: string,
    orgId: string,
    actor: any,
    operation: PqcOperation,
    algorithm: PqcAlgorithm,
    durationMs: number,
    success: boolean,
  ) {
    const key = await this.pqcRepo.findOne({
      where: { organization_id: orgId, id: keyId },
    });
    if (!key) return;

    const logEntry: any = {
      operation,
      algorithm,
      timestamp: new Date().toISOString(),
      duration_ms: durationMs,
      success,
    };

    await this.pqcRepo.save(this.pqcRepo.merge(key, {
      operation_log: [...(key.operation_log || []), logEntry],
    }));
  }

  private mockKeyMaterial(algorithm: PqcAlgorithm) {
    const buf = Buffer.alloc(64).toString('base64');
    return {
      public_key: `pqc-${algorithm}-pub-${buf}`,
      private_key: `pqc-${algorithm}-priv-${buf}`,
    };
  }
}
