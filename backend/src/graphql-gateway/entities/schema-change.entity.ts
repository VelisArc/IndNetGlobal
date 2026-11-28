import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum ChangeType {
  TYPE_ADDED = 'type_added',
  TYPE_REMOVED = 'type_removed',
  TYPE_MODIFIED = 'type_modified',
  FIELD_ADDED = 'field_added',
  FIELD_REMOVED = 'field_removed',
  FIELD_MODIFIED = 'field_modified',
  ARG_ADDED = 'arg_added',
  ARG_REMOVED = 'arg_removed',
  ARG_MODIFIED = 'arg_modified',
  DIRECTIVE_ADDED = 'directive_added',
  DIRECTIVE_REMOVED = 'directive_removed',
  ENUM_VALUE_ADDED = 'enum_value_added',
  ENUM_VALUE_REMOVED = 'enum_value_removed',
  INTERFACE_ADDED = 'interface_added',
  INTERFACE_REMOVED = 'interface_removed',
  UNION_ADDED = 'union_added',
  UNION_REMOVED = 'union_removed',
  SCALAR_ADDED = 'scalar_added',
  SCALAR_REMOVED = 'scalar_removed',
}

export enum ChangeSeverity {
  BREAKING = 'breaking',
  NON_BREAKING = 'non_breaking',
  DANGEROUS = 'dangerous',
  SAFE = 'safe',
}

@Entity('gateway_schema_changes')
@Index(['subgraphName', 'fromVersion', 'toVersion'])
@Index(['subgraphName', 'createdAt'])
@Index(['changeType', 'severity'])
export class SchemaChange {
  @PrimaryColumn('uuid')
  id: string;

  @Column('varchar', { length: 100 })
  subgraphName: string;

  @Column('int')
  fromVersion: number;

  @Column('int')
  toVersion: number;

  @Column({ type: 'enum', enum: ChangeType })
  changeType: ChangeType;

  @Column('varchar', { length: 500 })
  path: string;

  @Column('text')
  description: string;

  @Column({ type: 'enum', enum: ChangeSeverity })
  severity: ChangeSeverity;

  @Column('text', { nullable: true })
  oldValue: string;

  @Column('text', { nullable: true })
  newValue: string;

  @CreateDateColumn()
  createdAt: Date;
}