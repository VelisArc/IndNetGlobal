import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('feedback_reports')
export class FeedbackReport {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() user_id: string;
  @Column({ nullable: true }) organization_id: string;
  @Column({ length: 200 }) title: string;
  @Column({ length: 60, default: 'problem' }) category: string;
  @Column({ type: 'text' }) description: string;
  @Column({ type: 'simple-json', nullable: true }) image_urls: string[];
  @Column({ type: 'text', nullable: true }) page_url: string;
  @Column({ length: 30, default: 'new' }) status: string;
  @Column({ length: 20, default: 'normal' }) priority: string;
  @Column({ type: 'text', nullable: true }) admin_notes: string;
  @Column({ nullable: true }) resolved_by: string;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
