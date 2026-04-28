import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('conversations')
export class Conversation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  context_type: string; // e.g., 'RFQ', 'PO', 'General'

  @Column()
  context_id: string; // ID of the specific RFQ or PO

  @CreateDateColumn()
  created_at: Date;
}
