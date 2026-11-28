import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('trade_product_classifications')
@Index(['organizationId', 'productId'], { unique: true })
@Index(['organizationId', 'hsCode'])
export class TradeProductClassificationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'product_id', type: 'uuid' })
  productId: string;

  @Column({ name: 'hs_code', length: 20 })
  hsCode: string;

  @Column({ name: 'hs_description', type: 'text', nullable: true })
  hsDescription: string;

  @Column({ length: 100, nullable: true })
  eccn: string;

  @Column({ name: 'eccn_description', type: 'text', nullable: true })
  eccnDescription: string;

  @Column({ name: 'usml_category', length: 100, nullable: true })
  usmlCategory: string;

  @Column({ name: 'eu_dual_use_code', length: 100, nullable: true })
  euDualUseCode: string;

  @Column({ name: 'wassenaar_code', length: 100, nullable: true })
  wassenaarCode: string;

  @Column({ name: 'customs_tariff_number', length: 100, nullable: true })
  customsTariffNumber: string;

  @Column({ name: 'customs_duty_rate', type: 'decimal', precision: 8, scale: 4, default: 0 })
  customsDutyRate: number;

  @Column({ name: 'duty_currency', length: 3, default: 'USD' })
  dutyCurrency: string;

  @Column({ name: 'is_duty_free', default: false })
  isDutyFree: boolean;

  @Column({ name: 'classified_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  classifiedAt: Date;

  @Column({ name: 'verified_at', type: 'timestamp', nullable: true })
  verifiedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  classifiedById: string;

  @Column({ type: 'uuid', nullable: true })
  verifiedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
