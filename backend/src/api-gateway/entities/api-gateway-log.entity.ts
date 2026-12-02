import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('api_gateway_logs')
export class ApiGatewayLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  organization_id: string;

  @Index()
  @Column({ nullable: true })
  route_id: string;

  @Column({ length: 500 })
  route_path: string;

  @Column({ length: 10 })
  method: string;

  @Column({ nullable: true })
  key_id: string;

  @Column({ nullable: true })
  status_code: number;

  @Column({ nullable: true })
  response_time_ms: number;

  @Column({ nullable: true })
  request_size_bytes: number;

  @Column({ nullable: true })
  response_size_bytes: number;

  @Column({ nullable: true, length: 45 })
  client_ip: string;

  @Column({ nullable: true, length: 1000 })
  user_agent: string;

  @Column({ nullable: true, length: 1000 })
  error_message: string;

  @Column({ nullable: true })
  requested_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ default: 0 })
  is_cache_hit: number;

  @CreateDateColumn()
  created_at: Date;
}