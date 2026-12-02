import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity('scim_schemas')
@Index(['organizationId', 'name'], { unique: true })
@Index(['organizationId', 'id'], { unique: true })
export class ScimSchema {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'schema_id', length: 200 })
  schemaId!: string;

  @Column()
  name!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description?: string | null;

  @Column('simple-json')
  attributes!: Array<{
    name: string;
    type: string;
    multiValued: boolean;
    required: boolean;
    description?: string;
  }>;

  @Column({ name: 'is_standard', default: false })
  isStandard!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
