import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum SchemaStatus {
  SAFE = 'safe',
  BREAKING = 'breaking',
  DEPRECATED = 'deprecated',
}

@Entity('gateway_schema_versions')
@Index(['subgraphName', 'version'], { unique: true })
@Index(['subgraphName', 'status'])
export class SchemaVersion {
  @PrimaryColumn('uuid')
  id: string;

  @Column('varchar', { length: 100 })
  subgraphName: string;

  @Column('int')
  version: number;

  @Column('text')
  schema: string;

  @Column('varchar', { length: 64 })
  hash: string;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  breakingChanges: BreakingChange[];

  @Column('jsonb', { nullable: true })
  warnings: SchemaWarning[];

  @Column({ type: 'enum', enum: SchemaStatus, default: SchemaStatus.SAFE })
  status: SchemaStatus;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface BreakingChange {
  type: string;
  description: string;
  path: string;
  severity: 'breaking' | 'dangerous';
}

export interface SchemaWarning {
  type: string;
  description: string;
  path: string;
}
