import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  DeleteDateColumn,
} from 'typeorm';

@Entity('notifications')
@Index(['user_id'])
@Index(['is_read'])
@Index(['created_at'])
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  user_id: string;

  @Column({ length: 100 })
  type: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ length: 20, default: 'normal' })
  priority: string;

  @Column({ default: false })
  is_read: boolean;

  @Column({ type: 'simple-json', nullable: true })
  action_data: Record<string, any>;

  @Column({ nullable: true })
  read_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}
