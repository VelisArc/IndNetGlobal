import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('auth_password_resets')
export class PasswordReset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  user_id: string;

  @Column()
  token: string;

  @Column({ default: false })
  is_used: boolean;

  @Column({ default: 0 })
  attempts: number;

  // Identifier embedded in the short-lived reset JWT so that a token can be
  // consumed exactly once;
  @Column({ nullable: true })
  reset_jti: string;

  @Column({ default: false })
  reset_jti_used: boolean;

  @Column()
  expires_at: Date;

  @Column({ nullable: true })
  used_at: Date;

  @Column({ nullable: true })
  ip_address: string;

  @CreateDateColumn()
  created_at: Date;
}

