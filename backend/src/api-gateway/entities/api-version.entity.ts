import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('api_versions')
export class ApiVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 20 })
  version: string;

  @Column({ length: 20 })
  path_prefix: string;

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: false })
  deprecated: boolean;

  @Column({ nullable: true, length: 500 })
  deprecated_message: string;

  @Column({ nullable: true })
  deployed_at: Date;

  @Column({ nullable: true })
  deprecated_at: Date;

  @Column({ nullable: true })
  sunset_date: Date;

  @Column({ nullable: true, length: 2000 })
  migration_guide: string;

  @Index()
  @Column()
  organization_id: string;

  @Column({ nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}