import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('integration_templates')
@Index(['category', 'isActive'])
@Index(['connectorIds', 'isActive'])
export class IntegrationTemplate {
  @PrimaryColumn('uuid')
  templateId: string;

  @Column({ length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ length: 50 })
  category: string;

  @Column('jsonb')
  connectorIds: string[];

  @Column('jsonb')
  flowDefinition: any;

  @Column('jsonb', { nullable: true })
  defaultConfig: any;

  @Column('jsonb', { nullable: true })
  parameterSchema: any;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isBuiltIn: boolean;

  @Column({ default: 0 })
  usageCount: number;

  @Column('decimal', { precision: 3, scale: 2, default: 0 })
  rating: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}