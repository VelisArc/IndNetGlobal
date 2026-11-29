import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('support_canned_responses')
@Check('CHK_support_canned_body', "length(body) > 0")
@Index('UQ_support_canned_key', ['organization_id', 'shortcut'], {
  unique: true,
})
export class SupportCannedResponse {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Typed in the reply box as `/shortcut`. */
  @Column({ length: 60 })
  shortcut: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ length: 30, default: 'other' })
  category: string;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}