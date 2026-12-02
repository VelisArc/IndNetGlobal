import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { NegotiationSession } from './negotiation-session.entity';

export enum MessageType {
  OFFER = 'offer',
  COUNTER_OFFER = 'counter_offer',
  ACCEPTANCE = 'acceptance',
  REJECTION = 'rejection',
  CLARIFICATION = 'clarification',
  CONCESSION = 'concession',
  WALK_AWAY = 'walk_away',
  PAUSE_REQUEST = 'pause_request',
  RESUME_REQUEST = 'resume_request',
  ESCALATION = 'escalation',
  INFORMATION_REQUEST = 'information_request',
  INFORMATION_PROVIDED = 'information_provided',
  TERMS_PROPOSAL = 'terms_proposal',
  TERMS_AGREEMENT = 'terms_agreement',
  FINAL_AGREEMENT = 'final_agreement',
  SYSTEM_NOTIFICATION = 'system_notification',
}

export enum MessageSender {
  BUYER = 'buyer',
  SUPPLIER = 'supplier',
  AI_AGENT = 'ai_agent',
  SYSTEM = 'system',
  MEDIATOR = 'mediator',
}

export enum MessageChannel {
  PORTAL = 'portal',
  EMAIL = 'email',
  API = 'api',
  EDI = 'edi',
  CHAT = 'chat',
  VIDEO = 'video',
  PHONE = 'phone',
  IN_PERSON = 'in_person',
}

@Entity('negotiation_messages')
@Index(['organization_id', 'session_id'])
@Index(['session_id', 'round_number'])
@Index(['organization_id', 'sender'])
@Index(['organization_id', 'created_at'])
export class NegotiationMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  session_id: string;

  @ManyToOne(() => NegotiationSession, (session) => session.messages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: NegotiationSession;

  @Column({ type: 'int' })
  round_number: number;

  @Column({
    type: 'simple-enum',
    enum: MessageType,
  })
  type: MessageType;

  @Column({
    type: 'simple-enum',
    enum: MessageSender,
  })
  sender: MessageSender;

  @Column({
    type: 'simple-enum',
    enum: MessageChannel,
    default: MessageChannel.PORTAL,
  })
  channel: MessageChannel;

  @Column({ type: 'uuid', nullable: true })
  sender_user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'sender_user_id' })
  sender_user: User;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'simple-json', nullable: true })
  structured_data: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  ai_analysis: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  attachments: any[];

  @Column({ type: 'boolean', default: false })
  is_read: boolean;

  @Column({ type: Date, nullable: true })
  read_at: Date;

  @Column({ type: 'uuid', nullable: true })
  read_by: string;

  @Column({ type: 'boolean', default: false })
  is_ai_generated: boolean;

  @Column({ type: 'simple-json', nullable: true })
  ai_generation_metadata: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  requires_response: boolean;

  @Column({ type: Date, nullable: true })
  response_deadline: Date;

  @Column({ type: 'int', default: 0 })
  response_time_minutes: number;

  @Column({ type: 'text', nullable: true })
  reply_to_message_id: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}