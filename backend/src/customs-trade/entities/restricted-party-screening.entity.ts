import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ScreeningDisposition = 'clear' | 'review' | 'blocked';

@Entity('customs_screenings')
@Index(['organizationId'])
@Index(['organizationId', 'declarationId'])
export class RestrictedPartyScreening {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'declaration_id' })
  declarationId!: string;

  @Column({ name: 'party_name', length: 250 })
  partyName!: string;

  @Column({ name: 'party_country', length: 80 })
  partyCountry!: string;

  @Column({ name: 'screening_ref', length: 60 })
  screeningRef!: string;

  @Column('decimal', { name: 'match_score', precision: 5, scale: 2, default: 0 })
  matchScore!: number;

  @Column({ type: 'simple-json', nullable: true })
  matches?: Array<{ name: string; program?: string; score: number }> | null;

  @Column({ type: 'varchar', length: 20 })
  disposition!: ScreeningDisposition;

  @Column({ name: 'screened_by', length: 100, nullable: true })
  screenedBy?: string | null;

  @Column({ name: 'screened_at', type: Date, nullable: true })
  screenedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
