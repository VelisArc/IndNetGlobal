import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type KitStatus = 'draft' | 'active' | 'retired';

@Entity('bom_kits')
@Index(['organizationId'])
@Index(['organizationId', 'kitCode'], { unique: true })
export class KitDefinition {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'kit_code', length: 60 })
  kitCode!: string;

  @Column({ name: 'kit_name', length: 250 })
  kitName!: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: KitStatus;

  @Column({ name: 'pack_size', default: 1 })
  packSize!: number;

  @Column({ name: 'bom_id', nullable: true })
  bomId?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
