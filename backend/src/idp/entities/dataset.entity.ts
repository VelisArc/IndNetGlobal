import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DatasetType {
  CLASSIFICATION = 'classification',
  EXTRACTION = 'extraction',
  TABLE_EXTRACTION = 'table_extraction',
  KEY_VALUE = 'key_value',
  LAYOUT = 'layout',
  CUSTOM = 'custom',
}

export enum DatasetStatus {
  CREATING = 'creating',
  READY = 'ready',
  PROCESSING = 'processing',
  FAILED = 'failed',
}

export enum AnnotationStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  REVIEWED = 'reviewed',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

@Entity('idp_datasets')
@Index(['organization_id', 'type'])
@Index(['organization_id', 'status'])
export class IDPDataset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DatasetType,
  })
  type: DatasetType;

  @Column({
    type: 'enum',
    enum: DatasetStatus,
    default: DatasetStatus.CREATING,
  })
  status: DatasetStatus;

  @Column({ length: 100, nullable: true })
  format: string; // COCO, VOC, YOLO, LabelStudio, Custom

  @Column('simple-json', { nullable: true })
  labels: string[];

  @Column({ type: 'int', default: 0 })
  total_samples: number;

  @Column({ type: 'int', default: 0 })
  annotated_samples: number;

  @Column({ type: 'int', default: 0 })
  reviewed_samples: number;

  @Column({ type: 'int', default: 0 })
  approved_samples: number;

  @Column('simple-json', { nullable: true })
  splits: {
    train: number;
    val: number;
    test: number;
  };

  @Column('simple-json', { nullable: true })
  storage: {
    provider: 'local' | 's3' | 'gcs' | 'azure';
    bucket?: string;
    prefix?: string;
    region?: string;
  };

  @Column('simple-json', { nullable: true })
  statistics: {
    avg_image_width: number;
    avg_image_height: number;
    total_annotations: number;
    annotations_per_image: number;
    class_distribution: Record<string, number>;
  };

  @Column({ nullable: true })
  last_annotation_at: Date;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface DatasetCreateRequest {
  organization_id: string;
  created_by: string;
  name: string;
  description?: string;
  type: DatasetType;
  format?: string;
  labels?: string[];
  splits?: IDPDataset['splits'];
  storage?: IDPDataset['storage'];
}

export interface Annotation {
  id: string;
  dataset_id: string;
  sample_id: string;
  annotator_id: string;
  status: AnnotationStatus;
  annotations: Array<{
    type: 'bbox' | 'polygon' | 'point' | 'text' | 'table' | 'key_value';
    label: string;
    coordinates: number[][]; // [[x1,y1], [x2,y2], ...] or [[x,y,w,h]]
    confidence?: number;
    attributes?: Record<string, any>;
    page?: number;
  }>;
  created_at: Date;
  updated_at: Date;
  reviewed_at?: Date;
  reviewed_by?: string;
}

export interface DatasetExportRequest {
  dataset_id: string;
  format: 'COCO' | 'VOC' | 'YOLO' | 'LabelStudio' | 'CSV' | 'JSON';
  split?: 'train' | 'val' | 'test' | 'all';
  include_images?: boolean;
}

export interface DatasetImportRequest {
  dataset_id: string;
  file_id: string; // Document ID
  format: 'COCO' | 'VOC' | 'YOLO' | 'LabelStudio' | 'CSV' | 'JSON';
}
