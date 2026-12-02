import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { requireEnum, requireFields, requireString } from '../utils/validation.util';
import {
  applyProtectedFields,
  detectPii,
  MaskStrategy,
  PiiKind,
  protectValue,
  selectFields,
  valueFingerprint,
} from './data-protection-math.util';
import {
  MaskingPolicy,
  MaskingRun,
  ProtectionEvent,
  TokenMapping,
} from './entities';

export interface PolicyDto {
  name: string;
  field_name: string;
  pii_kind: PiiKind;
  strategy: MaskStrategy;
  version?: number;
}

export interface MaskPayloadDto {
  payload: Record<string, any>;
  fields?: string[];
  run_name?: string;
}

const KINDS: PiiKind[] = ['email', 'phone', 'card', 'aadhaar', 'pan', 'generic'];
const STRATEGIES: MaskStrategy[] = ['mask', 'tokenize', 'redact'];

@Injectable()
export class DataProtectionService {
  constructor(
    @InjectRepository(MaskingPolicy) private policyRepo: Repository<MaskingPolicy>,
    @InjectRepository(TokenMapping) private tokenRepo: Repository<TokenMapping>,
    @InjectRepository(MaskingRun) private runRepo: Repository<MaskingRun>,
    @InjectRepository(ProtectionEvent) private eventRepo: Repository<ProtectionEvent>,
    private auditService: AuditService,
    private eventEmitter: EventEmitter2,
  ) {}

  async createPolicy(orgId: string, dto: PolicyDto, userId: string): Promise<MaskingPolicy> {
    requireFields(dto, ['name', 'field_name', 'pii_kind', 'strategy']);
    const field = requireString(dto.field_name, 'field_name', { required: true, max: 255 })!;
    if (!/^[A-Za-z0-9_.]{1,255}$/.test(field)) throw new BadRequestException('field_name must be a dotted field path');
    const duplicate = await this.policyRepo.findOne({ where: { organization_id: orgId, field_name: field } });
    if (duplicate) throw new ConflictException('A masking policy already exists for this field');

    const policy = this.policyRepo.create({
      organization_id: orgId,
      name: requireString(dto.name, 'name', { required: true, min: 2, max: 255 })!,
      field_name: field,
      pii_kind: requireEnum(dto.pii_kind, 'pii_kind', KINDS),
      strategy: requireEnum(dto.strategy, 'strategy', STRATEGIES),
      version: dto.version ?? 1,
      enabled: true,
    });
    await this.policyRepo.save(policy);
    await this.audit(orgId, userId, 'data-protection.policy.created', 'masking_policy', policy.id, { field });
    return policy;
  }

  async listPolicies(orgId: string): Promise<MaskingPolicy[]> {
    return this.policyRepo.find({ where: { organization_id: orgId }, order: { field_name: 'ASC' } });
  }

  async setPolicyEnabled(orgId: string, id: string, enabled: boolean, userId: string) {
    const policy = await this.policyRepo.findOne({ where: { id, organization_id: orgId } });
    if (!policy) throw new NotFoundException('Masking policy not found');
    policy.enabled = enabled;
    await this.policyRepo.save(policy);
    await this.audit(orgId, userId, `data-protection.policy.${enabled ? 'enabled' : 'disabled'}`, 'masking_policy', id, {});
    return policy;
  }

  /**
   * Mask or tokenise selected fields of a JSON payload. Tokenized values are
   * stored as AES-256-GCM ciphertext so detokenisation is possible without
   * keeping plaintext in the mapping table.
   */
  async maskPayload(orgId: string, dto: MaskPayloadDto, userId: string) {
    if (!dto.payload || typeof dto.payload !== 'object' || Array.isArray(dto.payload)) {
      throw new BadRequestException('payload must be an object');
    }
    const policies = await this.listPolicies(orgId);
    const enabled = policies.filter((p) => p.enabled);
    const paths = dto.fields && dto.fields.length
      ? dto.fields
      : enabled.map((p) => p.field_name);
    if (paths.length === 0) throw new BadRequestException('No masking fields were supplied or configured');
    if (paths.length > 500) throw new BadRequestException('Too many masking fields (max 500)');

    const selected = selectFields(dto.payload, paths);
    const salt = this.deriveSalt(orgId);
    const replacements: Record<string, string> = {};
    const tokens: string[] = [];
    let fieldsProtected = 0;

    for (const [path, raw] of Object.entries(selected)) {
      const policy = enabled.find((p) => p.field_name === path);
      const strategy = policy?.strategy || 'mask';
      const detected = detectPii(raw)[0];
      const kind = policy?.pii_kind || detected;
      const version = policy?.version || 1;
      const protectedValue = protectValue(raw, kind, strategy, salt, version);
      replacements[path] = protectedValue.value;
      fieldsProtected++;

      if (protectedValue.token) {
        tokens.push(protectedValue.token);
        const existing = await this.tokenRepo.findOne({ where: { organization_id: orgId, token: protectedValue.token } });
        if (!existing) {
          const encrypted = this.encrypt(salt, String(raw ?? ''));
          await this.tokenRepo.save(this.tokenRepo.create({
            organization_id: orgId,
            token: protectedValue.token,
            fingerprint: protectedValue.fingerprint || valueFingerprint(String(raw ?? ''), salt),
            encrypted_value: encrypted.ciphertext,
            iv: encrypted.iv,
            auth_tag: encrypted.authTag,
            policy_id: policy?.id || null,
            version,
          }));
        }
      }
    }

    const masked = applyProtectedFields(dto.payload, replacements);
    const run = await this.runRepo.save(this.runRepo.create({
      organization_id: orgId,
      name: requireString(dto.run_name, 'run_name', { max: 255 }) || `mask-${new Date().toISOString().slice(0, 19)}`,
      records_processed: 1,
      fields_protected: fieldsProtected,
      tokens_created: tokens.length,
      created_by: userId,
    }));
    await this.eventRepo.save(this.eventRepo.create({
      organization_id: orgId,
      action: 'payload.masked',
      actor_user_id: userId,
      metadata: { run_id: run.id, fields: fieldsProtected, tokens: tokens.length },
    }));
    await this.audit(orgId, userId, 'data-protection.payload.masked', 'masking_run', run.id, { fields: fieldsProtected });
    this.eventEmitter.emit('data-protection.payload.masked', { organizationId: orgId, run });
    return { masked, tokens, fields_protected: fieldsProtected, run_id: run.id };
  }

  /** Reveal one tokenised value. Sensitive reads are always audited. */
  async detokenize(orgId: string, token: string, userId: string) {
    const mapping = await this.tokenRepo.findOne({ where: { organization_id: orgId, token } });
    if (!mapping) throw new NotFoundException('Token not found for this organisation');
    const plaintext = this.decrypt(this.deriveSalt(orgId), mapping.encrypted_value, mapping.iv, mapping.auth_tag);
    await this.eventRepo.save(this.eventRepo.create({
      organization_id: orgId,
      action: 'token.detokenized',
      actor_user_id: userId,
      metadata: { token, policy_id: mapping.policy_id },
    }));
    await this.audit(orgId, userId, 'data-protection.token.detokenized', 'token_mapping', mapping.id, { token });
    return { token, value: plaintext, version: mapping.version };
  }

  async listRuns(orgId: string): Promise<MaskingRun[]> {
    return this.runRepo.find({ where: { organization_id: orgId }, order: { created_at: 'DESC' }, take: 200 });
  }

  async getEvents(orgId: string): Promise<ProtectionEvent[]> {
    return this.eventRepo.find({ where: { organization_id: orgId }, order: { created_at: 'DESC' }, take: 200 });
  }

  async getStats(orgId: string) {
    const policies = await this.listPolicies(orgId);
    const runs = await this.listRuns(orgId);
    return {
      total_policies: policies.length,
      enabled_policies: policies.filter((p) => p.enabled).length,
      tokenize_policies: policies.filter((p) => p.strategy === 'tokenize').length,
      total_runs: runs.length,
      fields_protected: runs.reduce((sum, r) => sum + r.fields_protected, 0),
      tokens_created: runs.reduce((sum, r) => sum + r.tokens_created, 0),
    };
  }

  private deriveSalt(orgId: string): string {
    const configured = process.env.DATA_PROTECTION_KEY;
    if (!configured && process.env.NODE_ENV === 'production') {
      throw new BadRequestException('DATA_PROTECTION_KEY must be configured in production');
    }
    return createHash('sha256').update(`${configured || 'indnet-local-protection-key'}:${orgId}`).digest('hex');
  }

  private encrypt(salt: string, plaintext: string) {
    const key = Buffer.from(salt.slice(0, 64), 'hex');
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return {
      ciphertext: ciphertext.toString('base64'),
      iv: iv.toString('hex'),
      authTag: cipher.getAuthTag().toString('hex'),
    };
  }

  private decrypt(salt: string, ciphertext: string, iv: string, authTag: string): string {
    const key = Buffer.from(salt.slice(0, 64), 'hex');
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'hex'));
    decipher.setAuthTag(Buffer.from(authTag, 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64')), decipher.final()]).toString('utf8');
  }

  private async audit(
    orgId: string, userId: string, action: string,
    resourceType: string, resourceId: string, metadata: Record<string, any>,
  ): Promise<void> {
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata,
    });
  }
}
