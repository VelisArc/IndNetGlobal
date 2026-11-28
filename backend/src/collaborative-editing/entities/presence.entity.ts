import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum PresenceType {
  CURSOR = 'cursor',
  SELECTION = 'selection',
  VIEWPORT = 'viewport',
  TYPING = 'typing',
  IDLE = 'idle',
  ACTIVE = 'active',
  AWAY = 'away',
}

@Entity('collaborative_presence')
@Index(['document_id', 'user_id'])
@Index(['document_id', 'type'])
@Index(['expires_at'])
export class PresenceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  document_id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ length: 100 })
  user_name: string;

  @Column({ length: 100, nullable: true })
  user_color: string;

  @Column({ length: 100, nullable: true })
  user_avatar: string;

  @Column({
    type: 'enum',
    enum: PresenceType,
  })
  type: PresenceType;

  @Column({ type: 'jsonb', nullable: true })
  data: Record<string, any>;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}