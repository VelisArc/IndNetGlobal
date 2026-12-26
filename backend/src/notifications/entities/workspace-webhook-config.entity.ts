import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('workspace_webhook_configs')
export class WorkspaceWebhookConfig {
  @PrimaryColumn('varchar', { length: 64 }) organization_id: string;
  // A null value explicitly disables even an operator-provisioned endpoint.
  @Column('text', { nullable: true }) encrypted_url: string | null;
  @UpdateDateColumn() updated_at: Date;
}
