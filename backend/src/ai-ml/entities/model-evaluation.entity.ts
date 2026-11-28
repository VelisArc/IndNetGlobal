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
import { FineTune } from './fine-tune.entity';
import { AIAgent } from './ai-agent.entity';

export enum EvaluationType {
  BENCHMARK = 'benchmark',
  A_B_TEST = 'a_b_test',
  HUMAN_EVAL = 'human_eval',
  AUTOMATED = 'automated',
  REGRESSION = 'regression',
  PRODUCTION_MONITORING = 'production_monitoring',
}

export enum EvaluationStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum EvaluationMetric {
  ACCURACY = 'accuracy',
  PRECISION = 'precision',
  RECALL = 'recall',
  F1_SCORE = 'f1_score',
  BLEU = 'bleu',
  ROUGE = 'rouge',
  BERT_SCORE = 'bert_score',
  PERPLEXITY = 'perplexity',
  LATENCY_MS = 'latency_ms',
  THROUGHPUT = 'throughput',
  COST_PER_1K_TOKENS = 'cost_per_1k_tokens',
  HALLUCINATION_RATE = 'hallucination_rate',
  TOXICITY_SCORE = 'toxicity_score',
  BIAS_SCORE = 'bias_score',
  FAITHFULNESS = 'faithfulness',
  RELEVANCY = 'relevancy',
  CONTEXT_PRECISION = 'context_precision',
  CONTEXT_RECALL = 'context_recall',
  ANSWER_RELEVANCY = 'answer_relevancy',
  CUSTOM = 'custom',
}

@Entity('ai_model_evaluations')
@Index(['organization_id', 'type'])
@Index(['organization_id', 'status'])
@Index(['model_id'])
export class ModelEvaluation {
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
    enum: EvaluationType,
  })
  type: EvaluationType;

  @Column({
    type: 'enum',
    enum: EvaluationStatus,
    default: EvaluationStatus.PENDING,
  })
  status: EvaluationStatus;

  @Column({ length: 200, nullable: true })
  model_id: string;

  @Column({ nullable: true })
  fine_tune_id: string;

  @ManyToOne(() => FineTune, { nullable: true })
  @JoinColumn({ name: 'fine_tune_id' })
  fine_tune: FineTune;

  @Column({ nullable: true })
  agent_id: string;

  @ManyToOne(() => AIAgent, { nullable: true })
  @JoinColumn({ name: 'agent_id' })
  agent: AIAgent;

  @Column({ length: 200, nullable: true })
  baseline_model_id: string;

  @Column({ length: 200, nullable: true })
  comparison_model_id: string;

  @Column('simple-json')
  dataset: {
    name: string;
    source: string;
    num_samples: number;
    split: 'train' | 'test' | 'validation' | 'full';
    format: 'jsonl' | 'csv' | 'parquet' | 'huggingface';
    file_id?: string;
    metadata?: Record<string, any>;
  };

  @Column('simple-json')
  metrics: Array<{
    name: EvaluationMetric | string;
    weight?: number;
    threshold?: number;
    higher_is_better?: boolean;
  }>;

  @Column('simple-json', { nullable: true })
  evaluator_config: {
    evaluator?: string;
    provider?: string;
    judge_provider?: string;
    model?: string;
    temperature?: number;
    max_tokens?: number;
    few_shot_examples?: number;
    chain_of_thought?: boolean;
    criteria?: string[];
  };

  @Column('simple-json', { nullable: true })
  results: {
    overall_score: number;
    metric_scores: Record<string, number>;
    per_sample_scores?: Array<{
      sample_id: string;
      input: string;
      expected: string;
      predicted: string;
      scores: Record<string, number>;
      passed: boolean;
    }>;
    statistics?: {
      mean: number;
      median: number;
      std: number;
      min: number;
      max: number;
      percentile_25: number;
      percentile_75: number;
      percentile_90: number;
      percentile_95: number;
    };
    comparison?: {
      baseline_score: number;
      comparison_score: number;
      winner: 'baseline' | 'comparison' | 'tie';
      significance: number;
      confidence_interval: [number, number];
    };
    error_analysis?: {
      false_positives: number;
      false_negatives: number;
      common_errors: Array<{ pattern: string; count: number; examples: string[] }>;
    };
  };

  @Column({ type: 'int', default: 0 })
  total_samples: number;

  @Column({ type: 'int', default: 0 })
  processed_samples: number;

  @Column({ type: 'int', default: 0 })
  failed_samples: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0 })
  estimated_cost_usd: number;

  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0 })
  actual_cost_usd: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface EvaluationRequest {
  organization_id: string;
  created_by: string;
  name: string;
  description?: string;
  type: EvaluationType;
  model_id: string;
  baseline_model_id?: string;
  comparison_model_id?: string;
  fine_tune_id?: string;
  agent_id?: string;
  dataset: ModelEvaluation['dataset'];
  metrics: ModelEvaluation['metrics'];
  evaluator_config?: ModelEvaluation['evaluator_config'];
}

export interface EvaluationResult {
  evaluation: ModelEvaluation;
  summary: {
    status: EvaluationStatus;
    overall_score: number;
    metric_scores: Record<string, number>;
    passed: boolean;
    recommendations: string[];
  };
}
