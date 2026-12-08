import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('data_mappings')
@Index(['tenantId', 'integrationId'])
@Index(['sourceEntity', 'targetEntity'])
export class DataMapping {
  @PrimaryColumn('uuid')
  mappingId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100 })
  integrationId: string;

  @Column({ length: 100 })
  sourceEntity: string;

  @Column({ length: 100 })
  targetEntity: string;

  @Column('jsonb')
  fieldMappings: any;

  @Column('jsonb', { nullable: true })
  transformations: any;

  @Column('jsonb', { nullable: true })
  conditions: any;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: 0 })
  version: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}