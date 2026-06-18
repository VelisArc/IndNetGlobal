import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { BlueprintItem } from './blueprint-item.entity';
import { QuoteRequest } from './quote-request.entity';

@Entity('procurement_blueprints')
@Index(['organization_id'])
@Index(['status'])
export class Blueprint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 300 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ default: 'draft', length: 20 })
  status: string;

  @Index()
  @Column({ nullable: true })
  product_id: string;

  @Column({ nullable: true, type: 'date' })
  target_completion_date: string;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  estimated_cost: number;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  assembly_workflow: any[];

  @Column({ type: 'simple-json', nullable: true })
  qc_checkpoints: any[];

  @Column({ type: 'simple-json', nullable: true })
  packaging_info: Record<string, any>;

  @OneToMany(() => BlueprintItem, (item) => item.blueprint, { cascade: true })
  bom_items: BlueprintItem[];

  @OneToMany(() => QuoteRequest, (qr) => qr.blueprint)
  quote_requests: QuoteRequest[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
