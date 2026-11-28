import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { LanguageEntity } from './language.entity';

@Entity('i18n_translations')
@Index(['language_id', 'namespace', 'key'])
@Unique(['language_id', 'namespace', 'key'])
export class TranslationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  language_id: string;

  @ManyToOne(() => LanguageEntity, (l) => l.translations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'language_id' })
  language: LanguageEntity;

  @Column({ length: 100 })
  namespace: string; // e.g., 'common', 'catalog', 'procurement', 'admin'

  @Column({ length: 255 })
  key: string; // e.g., 'button.save', 'error.not_found'

  @Column('text')
  value: string; // The translated text

  @Column({ type: 'text', nullable: true })
  context: string; // Optional context for translators

  @Column({ default: false })
  is_plural: boolean;

  @Column({ type: 'jsonb', nullable: true })
  plural_forms: Record<string, string>; // For languages with complex pluralization

  @Column({ default: 'machine' })
  source: 'machine' | 'human' | 'imported';

  @Column({ nullable: true })
  translated_by: string; // User ID who translated

  @Column({ nullable: true })
  reviewed_by: string; // User ID who reviewed

  @Column({ nullable: true })
  reviewed_at: Date;

  @Column({ default: 'draft' })
  status: 'draft' | 'approved' | 'deprecated';

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
