import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('transformation_templates')
@Index(['category', 'isActive'])
@Index(['connectorId', 'isActive'])
export class TransformationTemplate {
  @PrimaryColumn('uuid')
  templateId: string;

  @Column({ length: 100, nullable: true })
  connectorId: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 50 })
  category: string;

  @Column('text', { nullable: true })
  description: string;

  @Column('jsonb')
  transformation: any;

  @Column('jsonb', { nullable: true })
  inputSchema: any;

  @Column('jsonb', { nullable: true })
  outputSchema: any;

  @Column('jsonb', { nullable: true })
  parameters: any;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isBuiltIn: boolean;

  @Column({ default: 0 })
  usageCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}