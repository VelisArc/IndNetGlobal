import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
  Unique,
  ManyToMany,
  JoinTable,
} from 'typeorm';

export enum LocaleStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
}

export enum TranslationStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  REVIEW = 'review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PUBLISHED = 'published',
}

export enum TranslationSource {
  MANUAL = 'manual',
  MACHINE = 'machine',
  IMPORT = 'import',
  MEMORY = 'memory',
  GLOSSARY = 'glossary',
}

@Entity('i18n_locales')
@Index(['organizationId', 'code'], { unique: true })
export class LocaleEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 10 })
  code: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 100, nullable: true })
  nativeName: string;

  @Column({ length: 10, nullable: true })
  fallbackCode: string;

  @Column({
    type: 'simple-enum',
    enum: LocaleStatus,
    default: LocaleStatus.ACTIVE,
  })
  status: LocaleStatus;

  @Column({ type: 'simple-json', default: '{}' })
  formatting: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ default: false })
  isDefault: boolean;

  @Column({ default: false })
  isRtl: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @OneToMany(() => LocaleTranslationEntity, (lt) => lt.locale)
  translations: LocaleTranslationEntity[];

  @ManyToOne(() => LocaleEntity, { nullable: true })
  @JoinColumn({ name: 'fallbackCode', referencedColumnName: 'code' })
  fallbackLocale: LocaleEntity;

  @OneToMany(() => LocaleEntity, (locale) => locale.fallbackLocale)
  fallbackLocales: LocaleEntity[];
}

@Entity('i18n_translation_keys')
@Index(['organizationId', 'namespaceId', 'key'], { unique: true })
export class TranslationKeyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  namespaceId: string;

  @Column({ length: 500 })
  key: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  context: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ default: false })
  isPlural: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  pluralForms: Record<string, any>;

  @Column({ default: 0 })
  usageCount: number;

  @Column({ type: Date, nullable: true })
  lastUsedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => TranslationNamespaceEntity, (ns) => ns.keys)
  @JoinColumn({ name: 'namespaceId' })
  namespace: TranslationNamespaceEntity;

  @OneToMany(() => TranslationEntity, (t) => t.key)
  translations: TranslationEntity[];
}

@Entity('i18n_translation_namespaces')
@Index(['organizationId', 'projectId', 'name'], { unique: true })
export class TranslationNamespaceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  projectId: string;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ default: 0 })
  keyCount: number;

  @Column({ default: 0 })
  translationCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => TranslationProjectEntity, (p) => p.namespaces)
  @JoinColumn({ name: 'projectId' })
  project: TranslationProjectEntity;

  @OneToMany(() => TranslationKeyEntity, (k) => k.namespace)
  keys: TranslationKeyEntity[];
}

@Entity('i18n_translation_projects')
@Index(['organizationId', 'name'], { unique: true })
export class TranslationProjectEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '[]' })
  sourceLocales: string[];

  @Column({ type: 'simple-json', default: '[]' })
  targetLocales: string[];

  @Column({ type: 'simple-json', default: '{}' })
  settings: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ default: 0 })
  namespaceCount: number;

  @Column({ default: 0 })
  keyCount: number;

  @Column({ default: 0 })
  translationCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @OneToMany(() => TranslationNamespaceEntity, (ns) => ns.project)
  namespaces: TranslationNamespaceEntity[];
}

@Entity('i18n_translations')
@Index(['keyId', 'localeId'], { unique: true })
export class TranslationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  keyId: string;

  @Column({ type: 'uuid' })
  localeId: string;

  @Column({ type: 'text' })
  value: string;

  @Column({
    type: 'simple-enum',
    enum: TranslationStatus,
    default: TranslationStatus.PENDING,
  })
  status: TranslationStatus;

  @Column({
    type: 'simple-enum',
    enum: TranslationSource,
    default: TranslationSource.MANUAL,
  })
  source: TranslationSource;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  context: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  translatedById: string;

  @Column({ type: Date, nullable: true })
  translatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewedById: string;

  @Column({ type: Date, nullable: true })
  reviewedAt: Date;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @Column({ default: 0 })
  version: number;

  @Column({ type: 'simple-json', default: '[]' })
  history: any[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => TranslationKeyEntity, (k) => k.translations)
  @JoinColumn({ name: 'keyId' })
  key: TranslationKeyEntity;

  @ManyToOne(() => LocaleEntity)
  @JoinColumn({ name: 'localeId' })
  locale: LocaleEntity;
}

@Entity('i18n_locale_translations')
@Index(['localeId', 'key'], { unique: true })
export class LocaleTranslationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  localeId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 500 })
  key: string;

  @Column({ type: 'uuid', nullable: true })
  namespaceId: string;

  @Column({ type: 'text' })
  value: string;

  @Column({
    type: 'simple-enum',
    enum: TranslationStatus,
    default: TranslationStatus.PENDING,
  })
  status: TranslationStatus;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => LocaleEntity, (l) => l.translations)
  @JoinColumn({ name: 'localeId' })
  locale: LocaleEntity;
}

@Entity('i18n_translation_memory')
@Index(['organizationId', 'sourceLocale', 'targetLocale', 'sourceHash'], { unique: true })
export class TranslationMemoryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 10 })
  sourceLocale: string;

  @Column({ length: 10 })
  targetLocale: string;

  @Column({ type: 'text' })
  sourceText: string;

  @Column({ length: 64 })
  sourceHash: string;

  @Column({ type: 'text' })
  targetText: string;

  @Column({ length: 64 })
  targetHash: string;

  @Column({ type: 'simple-json', default: '{}' })
  context: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ default: 1 })
  quality: number;

  @Column({ default: 0 })
  usageCount: number;

  @Column({ type: Date, nullable: true })
  lastUsedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;
}

@Entity('i18n_glossaries')
@Index(['organizationId', 'name'], { unique: true })
export class GlossaryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '[]' })
  locales: string[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ default: 0 })
  termCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @OneToMany(() => GlossaryTermEntity, (t) => t.glossary)
  terms: GlossaryTermEntity[];
}

@Entity('i18n_glossary_terms')
@Index(['glossaryId', 'sourceTerm', 'sourceLocale'], { unique: true })
export class GlossaryTermEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  glossaryId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 500 })
  sourceTerm: string;

  @Column({ length: 10 })
  sourceLocale: string;

  @Column({ type: 'simple-json', default: '{}' })
  translations: Record<string, string>;

  @Column({ type: 'text', nullable: true })
  definition: string;

  @Column({ type: 'text', nullable: true })
  context: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ default: false })
  caseSensitive: boolean;

  @Column({ default: false })
  exactMatch: boolean;

  @Column({ default: 0 })
  usageCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => GlossaryEntity, (g) => g.terms)
  @JoinColumn({ name: 'glossaryId' })
  glossary: GlossaryEntity;
}

export { TranslationKeyEntity } from './i18n.entity';
export { TranslationNamespaceEntity } from './i18n.entity';
export { TranslationProjectEntity } from './i18n.entity';
export { TranslationEntity } from './i18n.entity';
export { LocaleTranslationEntity } from './i18n.entity';
export { TranslationMemoryEntity } from './i18n.entity';
export { GlossaryEntity } from './i18n.entity';
export { GlossaryTermEntity } from './i18n.entity';