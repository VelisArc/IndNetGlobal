import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('ai_sentiments')
@Index(['organization_id', 'document_id'])
@Index(['created_at'])
export class AiSentiment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  document_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  message_id: string | null;

  @Column({ type: 'text' })
  text_snippet: string;

  @Column({ type: 'varchar', length: 20 })
  sentiment: 'positive' | 'negative' | 'neutral' | 'mixed';

  @Column({ type: 'real' })
  score: number;

  @Column({ type: 'real', nullable: true })
  magnitude: number | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  model: string | null;

  @Column({ type: 'jsonb', nullable: true })
  emotion_breakdown: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  aspect_sentiments: Array<{ aspect: string; sentiment: string; score: number }>;

  @Column({ type: 'timestamptz' })
  created_at: Date;
}