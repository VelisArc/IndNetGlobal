import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** Durable company logo bytes; unlike local uploads this survives service restarts. */
@Entity('company_logo_assets')
export class CompanyLogoAsset {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  organization_id: string;

  @Column({ type: 'text', select: false })
  logo_data: string;

  @Column({ type: 'varchar', length: 100 })
  mime_type: string;

  @UpdateDateColumn()
  updated_at: Date;
}
