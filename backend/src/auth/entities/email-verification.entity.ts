import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('auth_email_verifications')
export class EmailVerification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  user_id: string;

  @Column()
  email: string;

  @Column({ unique: true })
  token: string;

  @Column({ default: false })
  is_verified: boolean;

  @Column()
  expires_at: Date;

  @Column({ nullable: true })
  verified_at: Date;

  @Column({ default: 0 })
  attempts: number;

  @CreateDateColumn()
  created_at: Date;
}
