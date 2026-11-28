import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { AutomationEntity } from './automation.entity';

export enum VariableType {
  STRING = 'string',
  NUMBER = 'number',
  BOOLEAN = 'boolean',
  OBJECT = 'object',
  ARRAY = 'array',
  DATE = 'date',
  SECRET = 'secret',
}

export enum VariableScope {
  GLOBAL = 'global',
  AUTOMATION = 'automation',
  EXECUTION = 'execution',
  STEP = 'step',
}

@Entity('automation_variables')
@Index(['automation_id', 'name'], { unique: true })
@Index(['scope', 'is_secret'])
export class AutomationVariableEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  automation_id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: VariableType,
    default: VariableType.STRING,
  })
  variable_type: VariableType;

  @Column({
    type: 'enum',
    enum: VariableScope,
    default: VariableScope.AUTOMATION,
  })
  scope: VariableScope;

  @Column({ type: 'jsonb', nullable: true })
  default_value: any;

  @Column({ type: 'jsonb', nullable: true })
  current_value: any;

  @Column({ type: 'boolean', default: false })
  is_secret: boolean;

  @Column({ type: 'boolean', default: false })
  is_required: boolean;

  @Column({ type: 'jsonb', default: {} })
  validation: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => AutomationEntity, (automation) => automation.variables)
  @JoinColumn({ name: 'automation_id' })
  automation: AutomationEntity;
}
