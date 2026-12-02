import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  BeforeInsert,
} from 'typeorm';

@Entity('api_gateway_keys')
export class ApiGatewayKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  organization_id: string;

  @Column({ length: 200 })
  key_name: string;

  @Column({ length: 20 })
  key_prefix: string;

  @Column({ length: 200 })
  key_hash: string;

  @Column({ type: 'simple-json', nullable: true })
  scopes: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  allowed_routes: string[];

  @Column({ type: 'simple-json', default: {} })
  rate_limit: {
    requests_per_minute: number;
    requests_per_hour?: number;
    requests_per_day?: number;
    burst: number;
  };

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ nullable: true })
  last_used_at: Date;

  @Column({ default: 0 })
  usage_count: number;

  @Column({ default: true })
  is_active: boolean;

  @Column({ length: 2000, nullable: true })
  callback_url: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @BeforeInsert()
  generatePrefix() {
    if (!this.key_prefix) {
      this.key_prefix = Math.random().toString(36).substring(2, 10);
    }
  }
}