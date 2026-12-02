import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * A half-finished sign-up. Step one stores the identity (hashed password
 * included) and the hashed email code. The account row is only created after
 * the code is verified and the contact page is completed, so an unverified
 * address never occupies a user row;
 *
 * One active row per email: issuing a new code consumes the previous one, so
 * an inbox cannot accumulate several live codes at the same time;
 */
@Entity('auth_registration_otps')
@Index('idx_registration_otp_email_created', ['email', 'created_at'])
export class RegistrationOtp {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  email: string;

  @Column({ length: 128 })
  otp_hash: string;

  @Column({ length: 255 })
  password_hash: string;

  @Column({ length: 100 })
  first_name: string;

  @Column({ length: 100 })
  last_name: string;

  @Column({ nullable: true, length: 200 })
  invitation_token: string;

  @Column({ default: 0 })
  attempts: number;

  @Column()
  expires_at: Date;

  // Set only after the emailed code was entered correctly. Acting as the
  // second factor, it guards the final account-creation step;
  @Column({ nullable: true })
  verified_at: Date;

  @Column({ nullable: true })
  consumed_at: Date;

  @Column({ nullable: true, length: 64 })
  ip_address: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

