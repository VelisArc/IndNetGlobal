import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type RoutingAction = 'forward' | 'copy' | 'transform' | 'drop';

/**
 * Content-based routing rules for the Enterprise Integration Bus.
 *
 * A rule matches messages on a source topic using a JSON condition and
 * forwards/copies them to target topics, optionally applying a transformation.
 */
@Entity('eib_routing_rules')
@Index(['organization_id', 'source_topic', 'is_enabled'])
@Index(['organization_id', 'priority'])
@Index(['created_at'])
export class RoutingRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 200 })
  source_topic: string;

  /**
   * JSON condition evaluated against message payload/headers. Example:
   * `{ "payload.priority": { "$gte": 5 }, "headers.source": "procurement" }`
   */
  @Column('simple-json')
  condition: Record<string, any>;

  @Column('simple-json')
  target_topics: string[];

  @Column({ length: 20, default: 'forward' })
  action: RoutingAction;

  @Column({ length: 200, nullable: true })
  transformation_id: string;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ default: true })
  is_enabled: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
