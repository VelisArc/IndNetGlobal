import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  ManyToMany,
  JoinTable,
  OneToMany,
} from 'typeorm';

import { DeviceEntity } from './device.entity';

export enum DeviceGroupType {
  STATIC = 'static',
  DYNAMIC = 'dynamic',
  HIERARCHICAL = 'hierarchical',
  TAG_BASED = 'tag_based',
  LOCATION_BASED = 'location_based',
  TEMPLATE_BASED = 'template_based',
}

export interface DynamicGroupCriteria {
  filters: Array<{
    field: string;
    operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'contains' | 'starts_with' | 'ends_with' | 'regex';
    value: any;
  }>;
  logic: 'AND' | 'OR';
  autoUpdate: boolean;
  updateIntervalMinutes?: number;
}

@Entity('iot_device_groups')
@Index(['organizationId', 'type'])
@Index(['parentGroupId'])
export class DeviceGroupEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column({ name: 'parent_group_id', nullable: true })
  parentGroupId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DeviceGroupType, default: DeviceGroupType.STATIC })
  type: DeviceGroupType;

  @Column({ type: 'jsonb', nullable: true })
  criteria: DynamicGroupCriteria;

  @Column({ name: 'tags', type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'device_count', default: 0 })
  deviceCount: number;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date;

  @ManyToOne(() => DeviceGroupEntity, (group) => group.childGroups)
  @JoinColumn({ name: 'parent_group_id' })
  parentGroup: DeviceGroupEntity;

  @OneToMany(() => DeviceGroupEntity, (group) => group.parentGroup)
  childGroups: DeviceGroupEntity[];

  @ManyToMany(() => DeviceEntity, (device) => device.groups)
  @JoinTable({
    name: 'iot_device_group_members',
    joinColumn: { name: 'group_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'device_id', referencedColumnName: 'id' },
  })
  devices: DeviceEntity[];
}
