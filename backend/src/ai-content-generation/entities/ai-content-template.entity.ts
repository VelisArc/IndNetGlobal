import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const AI_CONTENT_TYPE = [
  'rfp',
  'contract',
  'product_description',
  'specification',
  'email',
  'quote',
  'invoice',
  'policy',
  'sow',
  'ndas',
  'buyer_brief',
  'supplier_evaluation',
  'other',
] as const;
export type AiContentType = (typeof AI_CONTENT_TYPE)[number];

export const AI_CONTENT_STATUS = [
  'draft',
  'generated',
  'reviewed',
  'approved',
  'rejected',
  'published',
  'archived',
] as const;
export type AiContentStatus = (typeof AI_CONTENT_STATUS)[number];

export const AI_TONE = [
  'professional',
  'formal',
  'casual',
  'persuasive',
  'technical',
  'friendly',
  'urgent',
  'neutral',
] as const;
export type AiTone = (typeof AI_TONE)[number];

export interface AiContentVariable {
  name: string;
  type: 'string' | 'number' | 'date' | 'boolean' | 'select';
  required: boolean;
  default?: string | number | boolean;
  options?: string[];
  description?: string;
}

export interface AiContentSection {
  id: string;
  name: string;
  content: string;
  is_generated: boolean;
  order: number;
}

export interface AiContentGenerationResult {
  content: string;
  model: string;
  tokens_used: number;
  cost_usd: number;
  confidence_score: number;
  generation_time_ms: number;
}

@Entity('ai_content_templates')
@Check(
  'CHK_ai_content_templates_content_type',
  "content_type IN ('rfp','contract','product_description','specification','email','quote','invoice','policy','sow','ndas','buyer_brief','supplier_evaluation','other')",
)
@Check(
  'CHK_ai_content_templates_status',
  "status IN ('draft','generated','reviewed','approved','rejected','published','archived')",
)
@Index('UQ_ai_content_templates_org_name', ['organization_id', 'name'], {
  unique: true,
})
@Index('IDX_ai_content_templates_org_type', ['organization_id', 'content_type', 'status'])
@Index('IDX_ai_content_templates_org_updated', ['organization_id', 'updated_at'])
export class AiContentTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  content_type: AiContentType;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: AiContentStatus;

  @Column({ type: 'simple-json', default: '[]' })
  variables: AiContentVariable[];

  @Column({ type: 'simple-json', default: '[]' })
  sections: AiContentSection[];

  @Column({ type: 'simple-json', default: '{}' })
  ai_prompt_template: Record<string, unknown>;

  @Column({ type: 'varchar', length: 24, default: 'professional' })
  tone: AiTone;

  @Column({ length: 20, nullable: true })
  language: string | null;

  @Column({ default: 0 })
  generation_count: number;

  @Column({ nullable: true })
  last_generated_at: Date | null;

  @Column({ type: 'simple-json', default: '{}' })
  last_generation_result: AiContentGenerationResult;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
