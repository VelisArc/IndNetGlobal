import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export const EdiProtocol = {
  X12: 'x12',
  EDIFACT: 'edifact',
} as const;
export type EdiProtocol = (typeof EdiProtocol)[keyof typeof EdiProtocol];

export const EdiPartnerStatus = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  PENDING: 'pending',
  SUSPENDED: 'suspended',
} as const;
export type EdiPartnerStatus = (typeof EdiPartnerStatus)[keyof typeof EdiPartnerStatus];

@Entity('edi_partners')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'protocol'])
export class EdiPartner {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'partner_code' })
  partnerCode!: string;

  @Column()
  name!: string;

  @Column({ nullable: true })
  contactName?: string | null;

  @Column({ nullable: true })
  contactEmail?: string | null;

  @Column('simple-enum', {
    enum: ['x12', 'edifact'],
    default: 'x12',
  })
  protocol!: EdiProtocol;

  @Column({ name: 'sender_id', length: 60 })
  senderId!: string;

  @Column({ name: 'receiver_id', length: 60 })
  receiverId!: string;

  @Column({ name: 'qualifier_sender', length: 10, default: 'ZZ' })
  qualifierSender!: string;

  @Column({ name: 'qualifier_receiver', length: 10, default: 'ZZ' })
  qualifierReceiver!: string;

  @Column({ name: 'communication_method', length: 30, default: 'as2' })
  communicationMethod!: string;

  @Column({ name: 'as2_endpoint', nullable: true })
  as2Endpoint?: string | null;

  @Column({ name: 'as2_from', nullable: true })
  as2From?: string | null;

  @Column({ name: 'as2_to', nullable: true })
  as2To?: string | null;

  @Column({ name: 'certificate_ref', nullable: true })
  certificateRef?: string | null;

  @Column('simple-json', { nullable: true })
  sftpConfig?: {
    host: string;
    port: number;
    username: string;
    keyRef: string;
  } | null;

  @Column({ name: 'is_production', default: false })
  isProduction!: boolean;

  @Column('simple-enum', {
    enum: ['active', 'inactive', 'pending', 'suspended'],
    default: 'pending',
  })
  status!: EdiPartnerStatus;

  @Column({ name: 'created_by' })
  createdBy!: string;

  @Column({ name: 'notes', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
