import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('auth_sessions')
export class Session {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  user_id: string;

  @Column()
  organization_id: string;

  @Column()
  token_hash: string;

  @Column({ nullable: true })
  device_type: string;

  @Column({ nullable: true })
  device_info: string;

  @Column({ nullable: true })
  ip_address: string;

  @Column({ nullable: true })
  user_agent: string;

  @Column({ nullable: true })
  location: string;

  @Column({ default: true })
  is_active: boolean;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ nullable: true })
  last_activity_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
