import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  BeforeInsert,
} from 'typeorm';

@Entity('api_routes')
export class ApiRoute {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  organization_id: string;

  @Column({ length: 500 })
  route_path: string;

  @Column({ length: 10 })
  method: string;

  @Column({ length: 200 })
  target_service: string;

  @Column({ length: 500 })
  target_path: string;

  @Column({ nullable: true, length: 2000 })
  target_url: string;

  @Column({ type: 'simple-json', nullable: true })
  headers: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  query_params: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  request_transform: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  response_transform: Record<string, any>;

  @Column({ type: 'simple-json', default: {} })
  rate_limit: {
    requests_per_minute: number;
    burst: number;
    requests_per_hour?: number;
    requests_per_day?: number;
  };

  @Column({ type: 'simple-json', default: {} })
  auth_config: {
    api_key_required: boolean;
    jwt_required: boolean;
    required_scopes: string[];
    allowed_roles: string[];
  };

  @Column({ type: 'simple-json', default: {} })
  circuit_breaker: {
    threshold: number;
    timeout: number;
    reset_time: number;
  };

  @Column({ default: 0 })
  hit_count: number;

  @Column({ default: 0 })
  error_count: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, nullable: true })
  avg_response_time_ms: number;

  @Column({ default: true })
  is_active: boolean;

  @Column({ length: 50, default: 'active' })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ default: false })
  allow_caching: boolean;

  @Column({ nullable: true })
  cache_ttl_seconds: number;

  @Column({ type: 'simple-json', nullable: true })
  versioning: string[];

  @Column({ nullable: true })
  created_by: string;

  @Column({ nullable: true })
  last_deleted_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @BeforeInsert()
  generatePath() {
    if (!this.route_path?.startsWith('/')) {
      this.route_path = `/${this.route_path}`;
    }
  }
}