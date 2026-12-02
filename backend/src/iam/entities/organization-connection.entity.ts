import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from './organization.entity';

@Entity('iam_organization_connections')
@Index(['sender_org_id', 'receiver_org_id'], { unique: true })
export class OrganizationConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  sender_org_id: string;

  @Index()
  @Column()
  receiver_org_id: string;

  @Index()
  @Column({ length: 50, default: 'pending' })
  status: string; // 'pending', 'accepted', 'rejected'

  /** Member who sent the original request. */
  @Column({ nullable: true })
  requested_by: string;

  /**
   * Display-name snapshot taken when the request was made. Attribution must
   * survive the member being removed from the workspace;
   */
  @Column({ nullable: true })
  requested_by_name: string;

  /** Member of the receiving company who accepted or rejected it. */
  @Column({ nullable: true })
  responded_by: string;

  @Column({ nullable: true })
  responded_by_name: string;

  @Column({ nullable: true })
  responded_at: Date;

  @ManyToOne(() => Organization, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'sender_org_id' })
  sender_organization: Organization;

  @ManyToOne(() => Organization, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'receiver_org_id' })
  receiver_organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

