import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** One step of the job safety analysis attached to a permit. */
@Entity('pw_jsa_steps')
@Check(
  'CHK_pw_jsa_severity',
  'severity >= 1 AND severity <= 5 AND residual_severity >= 1 AND residual_severity <= 5',
)
@Check(
  'CHK_pw_jsa_likelihood',
  'likelihood >= 1 AND likelihood <= 5 AND residual_likelihood >= 1 AND residual_likelihood <= 5',
)
@Check(
  'CHK_pw_jsa_rating',
  'risk_rating >= 0 AND residual_rating >= 0 AND residual_rating <= risk_rating',
)
@Index('IDX_pw_jsa_org_permit', ['organization_id', 'permit_id', 'step_number'])
@Index('IDX_pw_jsa_org_risk', ['organization_id', 'residual_rating'])
export class PtwJsaStep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  permit_id: string;

  @Column({ type: 'integer', default: 1 })
  step_number: number;

  @Column({ length: 240, default: '' })
  task: string;

  @Column({ length: 240, default: '' })
  hazard: string;

  @Column({ type: 'integer', default: 1 })
  severity: number;

  @Column({ type: 'integer', default: 1 })
  likelihood: number;

  @Column({ type: 'integer', default: 1 })
  risk_rating: number;

  @Column({ type: 'text', default: '' })
  controls: string;

  @Column({ type: 'integer', default: 1 })
  residual_severity: number;

  @Column({ type: 'integer', default: 1 })
  residual_likelihood: number;

  @Column({ type: 'integer', default: 1 })
  residual_rating: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}