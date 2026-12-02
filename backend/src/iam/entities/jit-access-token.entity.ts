import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from './organization.entity';

@Entity('jit_access_tokens')
export class JitAccessToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  user_id: string;

  @Index()
  @Column()
  organization_id: string;

  @Column({ length: 100 })
  role_assigned: string;

  @Column({ type: 'text', nullable: true })
  permissions: string[];

  @Column({ default: 0 })
  session_duration_minutes: number;

  @Column({ nullable: true })
  used_at: Date;

  @Column({ nullable: true })
  revoked_at: Date;

  @Column({ nullable: true })
  revoked_by: string;

  @Column({ nullable: true })
  revocation_reason: string;

  @Column({ default: false })
  is_valid: boolean;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}