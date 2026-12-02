import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { NegotiationMessage } from './negotiation-message.entity';
import { NegotiationStrategy } from './negotiation-strategy.entity';

export enum NegotiationSessionStatus {
  DRAFT = 'draft',
  PENDING_SUPPLIER = 'pending_supplier',
  IN_PROGRESS = 'in_progress',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
}

export enum NegotiationType {
  PRICE = 'price',
  VOLUME_DISCOUNT = 'volume_discount',
  PAYMENT_TERMS = 'payment_terms',
  DELIVERY_TERMS = 'delivery_terms',
  CONTRACT_RENEWAL = 'contract_renewal',
  NEW_CONTRACT = 'new_contract',
  DISPUTE_RESOLUTION = 'dispute_resolution',
  SERVICE_LEVEL = 'service_level',
  WARRANTY_TERMS = 'warranty_terms',
  CUSTOM = 'custom',
}

export enum NegotiationMode {
  AUTONOMOUS = 'autonomous',
  ASSISTED = 'assisted',
  MANUAL = 'manual',
  HYBRID = 'hybrid',
}

export enum NegotiationInitiator {
  BUYER = 'buyer',
  SUPPLIER = 'supplier',
  SYSTEM = 'system',
}

/**
 * Session state stored as jsonb. Loose shape on purpose: the state machine is
 * defined in code (sessions carry `round`, offer tracking and deadlock flags)
 * while hypothesis/strategy payloads evolve per negotiation type. Every field
 * defaults in the service so a fresh row is never partially initialised.
 */
export interface NegotiationSessionState {
  round: number;
  current_offer: any;
  last_counter_offer: any;
  best_offer: any;
  concessions_made: Array<{
    round: number;
    concession: string;
    value_given: any;
    value_received: any;
  }>;
  supplier_concessions: Array<{
    round: number;
    concession: string;
    value_given: any;
    value_received: any;
  }>;
  issues_resolved: string[];
  issues_pending: string[];
  deadlock_detected: boolean;
  deadlock_reason?: string;
}

@Entity('negotiation_sessions')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'created_at'])
@Index(['session_number', 'organization_id'], { unique: true })
export class NegotiationSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  session_number: string;

  @Column({
    type: 'simple-enum',
    enum: NegotiationType,
    default: NegotiationType.PRICE,
  })
  type: NegotiationType;

  @Column({
    type: 'simple-enum',
    enum: NegotiationSessionStatus,
    default: NegotiationSessionStatus.DRAFT,
  })
  status: NegotiationSessionStatus;

  @Column({
    type: 'simple-enum',
    enum: NegotiationMode,
    default: NegotiationMode.ASSISTED,
  })
  mode: NegotiationMode;

  @Column({
    type: 'simple-enum',
    enum: NegotiationInitiator,
    default: NegotiationInitiator.BUYER,
  })
  initiator: NegotiationInitiator;

  @Column({ type: 'uuid', nullable: true })
  strategy_id: string;

  @ManyToOne(() => NegotiationStrategy)
  @JoinColumn({ name: 'strategy_id' })
  strategy: NegotiationStrategy;

  @Column({ type: 'uuid', nullable: true })
  template_id: string;

  @Column({ type: 'uuid', nullable: true })
  purchase_order_id: string;

  @Column({ type: 'uuid', nullable: true })
  contract_id: string;

  @Column({ type: 'uuid', nullable: true })
  requisition_id: string;

  @Column({ type: 'simple-json', nullable: true })
  context: Record<string, any> = {};

  @Column({ type: 'simple-json', nullable: true })
  objectives: Record<string, any> = {};

  @Column({ type: 'simple-json', nullable: true })
  current_state: NegotiationSessionState = {
    round: 0,
    current_offer: null,
    last_counter_offer: null,
    best_offer: null,
    concessions_made: [],
    supplier_concessions: [],
    issues_resolved: [],
    issues_pending: [],
    deadlock_detected: false,
  };

  @Column({ type: 'simple-json', nullable: true })
  ai_configuration: Record<string, any> = {};

  @Column({ type: 'simple-json', nullable: true })
  supplier_communication: Record<string, any> = {};

  @Column({ type: Date, nullable: true })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @Column({ type: Date, nullable: true })
  paused_at: Date;

  @Column({ type: 'uuid', nullable: true })
  paused_by: string;

  @Column({ type: 'text', nullable: true })
  pause_reason: string;

  @Column({ type: 'int', default: 0 })
  total_rounds: number;

  @Column({ type: 'int', default: 0 })
  messages_exchanged: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  estimated_savings: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  actual_savings: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  savings_percentage: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  final_value: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  assigned_to: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => NegotiationMessage, (message) => message.session)
  messages: NegotiationMessage[];
}