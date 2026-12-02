import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const TRANSLATION_STATUSES = ['draft', 'approved'] as const;
export type TranslationStatus = (typeof TRANSLATION_STATUSES)[number];

@Entity('pim_translations')
@Check('CHK_pim_translation_status', "status IN ('draft','approved')")
@Index('UQ_pim_translation', ['organization_id', 'product_id', 'locale'], { unique: true })
export class PimTranslation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  product_id: string;

  @Column({ length: 10 })
  locale: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: TranslationStatus;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
