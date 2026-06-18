import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('procurement_deliveries')
@Index(['shipment_id'])
@Index(['purchase_order_id'])
@Index(['status'])
export class Delivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  shipment_id: string;

  @Column()
  purchase_order_id: string;

  @Column({ length: 50 })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  items_received: any[];

  @Column({ nullable: true, type: 'text' })
  notes: string;

  @Column({ nullable: true })
  received_by: string;

  @Column({ nullable: true, type: 'date' })
  received_at: string;

  @Column({ nullable: true, type: 'simple-json' })
  quality_inspection: {
    passed: boolean;
    checked_by: string;
    notes: string;
    rejected_items: any[];
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
