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

export type ForecastModelType = 'moving_average' | 'exponential_smoothing' | 'arima' | 'linear_regression' | 'neural_network';

@Entity('ai_performance_forecasts')
@Index(['organization_id', 'metric_name'])
@Index(['organization_id', 'model_type'])
@Index(['created_at'])
@Index(['expires_at'])
export class AiPerformanceForecast {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

  @Column({ type: 'varchar', length: 200 })
  @Index()
  metric_name!: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  model_type!: string;

  @Column({ type: 'int' })
  forecast_periods!: number;

  @Column({ type: 'int' })
  data_points_used!: number;

  @Column({ type: 'decimal', precision: 5, scale: 4 })
  accuracy!: number;

  @Column({ type: 'simple-json' })
  forecast_values!: Array<{
    period: string;
    value: number;
    confidence_lower?: number;
    confidence_upper?: number;
  }>;

  @Column({ type: 'timestamp' })
  @Index()
  created_at!: Date;

  @Column({ type: 'timestamp' })
  @Index()
  expires_at!: Date;

  @Column({ type: 'simple-json', nullable: true })
  model_parameters?: Record<string, any>;

  @Column({ type: 'varchar', length: 50, nullable: true })
  status?: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by?: string;

  @CreateDateColumn()
  updated_at!: Date;
}