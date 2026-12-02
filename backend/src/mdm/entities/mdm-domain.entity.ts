import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const MDM_DOMAIN_STATUS = ['active', 'inactive', 'archived'] as const;
export type MdmDomainStatus = (typeof MDM_DOMAIN_STATUS)[number];

/**
 * A governed master-data domain (e.g. product, supplier, customer, location).
 * Each domain declares its tenant column, attribute schema and survivorship
 * rules used to build golden records from duplicate source records.
 */
@Entity('mdm_domains')
@Check(
  "CHK_mdm_domain_status",
  "status IN ('active','inactive','archived')",
)
@Index('IDX_mdm_domain_org_status', ['organization_id', 'status'])
@Index('UQ_mdm_domain_code', ['organization_id', 'code'], { unique: true })
export class MdmDomain {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 40 })
  code: string;

  @Column({ type: 'text', default: '' })
  description: string;

  /**
   * JSON schema describing the attributes of this domain.
   * e.g. { type: 'object', properties: { name: { type: 'string' }, ... } }
   */
  @Column('jsonb', { default: {} })
  attribute_schema: Record<string, any>;

  /**
   * Column name in the source table that holds the tenant id.
   * e.g. 'organization_id', 'org_id', 'tenant_id'
   */
  @Column({ length: 60, default: 'organization_id' })
  tenant_column: string;

  @Column({ length: 32, default: 'active' })
  status: MdmDomainStatus;

  @Column({ type: 'integer', default: 0 })
  record_count: number;

  @Column({ type: 'integer', default: 0 })
  golden_record_count: number;

  @Column({ type: 'integer', default: 0 })
  duplicate_group_count: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
