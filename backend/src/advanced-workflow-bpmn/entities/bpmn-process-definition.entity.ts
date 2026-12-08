import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum BpmnProcessStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  RETIRED = 'retired',
}

export enum BpmnEngineType {
  CAMUNDA = 'camunda',
  ZEIBE = 'zeebe',
  ACTIVITI = 'activiti',
  NATIVE = 'native',
}

@Entity('bpmn_process_definitions')
@Index(['organization_id', 'status'])
@Index(['engine_type'])
@Index(['created_at'])
export class BpmnProcessDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar' })
  process_key: string;

  @Column({ type: 'varchar' })
  version: string;

  @Column({
    type: 'enum',
    enum: BpmnEngineType,
    default: BpmnEngineType.NATIVE,
  })
  engine_type: BpmnEngineType;

  @Column({
    type: 'enum',
    enum: BpmnProcessStatus,
    default: BpmnProcessStatus.DRAFT,
  })
  status: BpmnProcessStatus;

  @Column({ type: 'jsonb', nullable: true })
  bpmn_xml: any;

  @Column({ type: 'jsonb', default: [] })
  forms: any[];

  @Column({ type: 'jsonb', default: {} })
  variables: any;

  @Column({ type: 'jsonb', default: {} })
  event_config: any;

  @Column({ type: 'integer', default: 0 })
  instance_count: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  deployed_at: Date;

  @Column({ type: 'text', nullable: true })
  deployment_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('bpmn_process_instances')
@Index(['organization_id', 'process_definition_id'])
@Index(['status'])
@Index(['started_at'])
export class BpmnProcessInstance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  process_definition_id: string;

  @Column({ type: 'uuid', nullable: true })
  started_by_id: string;

  @Column({ type: 'varchar' })
  business_key: string;

  @Column({ type: 'varchar', default: 'running' })
  status: string;

  @Column({ type: 'jsonb', default: {} })
  variables: any;

  @Column({ type: 'jsonb', default: [] })
  tasks: any[];

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

  @Column({ type: 'text', nullable: true })
  outcome: string;

  @CreateDateColumn()
  started_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'started_by_id' })
  started_by: User;
}
