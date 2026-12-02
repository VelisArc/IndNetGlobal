import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export const PosTerminalStatus = {
  ACTIVE: 'active',
  MAINTENANCE: 'maintenance',
  OFFLINE: 'offline',
  RETIRED: 'retired',
} as const;
export type PosTerminalStatus = (typeof PosTerminalStatus)[keyof typeof PosTerminalStatus];

export const PosTerminalType = {
  COUNTER: 'counter',
  MOBILE: 'mobile',
  SELF_SERVICE: 'self_service',
  KIOSK: 'kiosk',
} as const;
export type PosTerminalType = (typeof PosTerminalType)[keyof typeof PosTerminalType];

@Entity('pos_terminals')
export class PosTerminal {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  @Index()
  organizationId!: string;

  @Column({ name: 'terminal_code', unique: true, length: 32 })
  terminalCode!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'enum', enum: ['counter', 'mobile', 'self_service', 'kiosk'] })
  type!: PosTerminalType;

  @Column({ type: 'enum', enum: ['active', 'maintenance', 'offline', 'retired'], default: 'active' })
  status!: PosTerminalStatus;

  @Column({ length: 200, nullable: true })
  location?: string;

  @Column({ length: 100, nullable: true })
  storeName?: string;

  @Column({ length: 100, nullable: true })
  deviceId?: string;

  @Column({ length: 100, nullable: true })
  ipAddress?: string;

  @Column({ name: 'last_heartbeat', type: 'timestamptz', nullable: true })
  lastHeartbeat?: Date;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdById?: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization!: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy?: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
