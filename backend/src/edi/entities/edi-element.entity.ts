import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
} from 'typeorm';
import { EdiSegment } from './edi-segment.entity';

@Entity('edi_elements')
@Index(['organizationId', 'segmentId', 'elementPosition'])
export class EdiElement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @ManyToOne(() => EdiSegment)
  @JoinColumn({ name: 'segment_id' })
  segment!: EdiSegment;

  @Column({ name: 'segment_id' })
  segmentId!: string;

  @Column({ name: 'element_position', default: 0 })
  elementPosition!: number;

  @Column({ name: 'element_id', length: 20, nullable: true })
  elementId?: string | null;

  @Column('text', { nullable: true })
  value?: string | null;

  @Column({ name: 'data_type', length: 20, nullable: true })
  dataType?: string | null;

  @Column({ name: 'is_composite', default: false })
  isComposite!: boolean;

  @Column('simple-json', { nullable: true })
  compositeValues?: Array<string> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
