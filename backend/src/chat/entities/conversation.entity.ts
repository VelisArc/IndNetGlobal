import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('conversations')
export class Conversation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  title: string;

  @Column({ default: 'direct' })
  type: string; // direct, rfq_thread, order_discussion, team_chat, supplier_chat

  @Column({ type: 'simple-json', nullable: true })
  participants: string[]; // org_ids or user_ids

  @Column({ nullable: true })
  related_entity_type: string; // rfq, order, bom

  @Column({ nullable: true })
  related_entity_id: string;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;
}
