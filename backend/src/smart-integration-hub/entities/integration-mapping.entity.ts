import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity('integration_mappings')
@Index(['organization_id', 'instance_id'])
export class IntegrationMapping {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  instance_id: string;

  @Column({ length: 200 })
  source_field: string;

  @Column({ length: 200 })
  target_field: string;

  @Column({ type: 'text', nullable: true })
  transform: string | null;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;
}
