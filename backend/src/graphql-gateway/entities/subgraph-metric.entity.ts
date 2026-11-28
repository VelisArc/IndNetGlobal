import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum OperationType {
  QUERY = 'query',
  MUTATION = 'mutation',
  SUBSCRIPTION = 'subscription',
}

@Entity('gateway_subgraph_metrics')
@Index(['subgraphName', 'timestamp'])
@Index(['subgraphName', 'operationType'])
export class SubgraphMetric {
  @PrimaryColumn('uuid')
  id: string;

  @Column('varchar', { length: 100 })
  subgraphName: string;

  @Column('int')
  latency: number;

  @Column('boolean')
  success: boolean;

  @Column({ type: 'enum', enum: OperationType })
  operationType: OperationType;

  @Column('text', { nullable: true })
  error: string;

  @CreateDateColumn()
  timestamp: Date;
}