import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const COMM_SNIPPET_STATUSES = ['draft', 'active', 'archived'] as const;
export type CommSnippetStatus = (typeof COMM_SNIPPET_STATUSES)[number];

/** An approved reply template a member can insert without re-typing. */
@Entity('comm_snippets')
@Check(
  'CHK_comm_snippet_status',
  "status IN ('draft','active','archived')",
)
@Check('CHK_comm_snippet_body', "length(body) > 0")
@Index('UQ_comm_snippet_code', ['organization_id', 'shortcut'], { unique: true })
@Index('IDX_comm_snippet_org_status', ['organization_id', 'status', 'usage_count'])
export class CommSnippet {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  shortcut: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text' })
  body: string;

  /** Comma-separated channel types this snippet is offered on. */
  @Column({ length: 200, default: '' })
  channel_scope: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: CommSnippetStatus;

  @Column({ type: 'integer', default: 0 })
  usage_count: number;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}