import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('verification_cases')
export class VerificationCase {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  org_id: string;

  @Column()
  status: string; // e.g., pending, approved, rejected

  @Column({ type: 'simple-json', nullable: true })
  evidence_docs: any;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'org_id' })
  organization: Organization;
}
