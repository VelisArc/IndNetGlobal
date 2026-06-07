import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('auth_invitations')
export class Invitation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  invited_by_user_id: string;

  @Column()
  email: string;

  @Column()
  role: string;

  @Column({ nullable: true })
  team_id: string;

  @Column({ unique: true })
  token: string;

  @Column({ default: 'pending' })
  status: string;

  @Column()
  expires_at: Date;

  @Column({ nullable: true })
  accepted_at: Date;

  @Column({ nullable: true })
  accepted_by_user_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
