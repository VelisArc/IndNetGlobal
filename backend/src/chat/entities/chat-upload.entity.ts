import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('chat_uploads')
@Index('UQ_chat_upload_url', ['file_url'], { unique: true })
@Index('IDX_chat_upload_owner', ['owner_user_id', 'created_at'])
export class ChatUpload {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() owner_user_id: string;
  @Column({ length: 255 }) file_url: string;
  @Column({ length: 255 }) file_name: string;
  @Column('int') file_size: number;
  @Column({ length: 150 }) mime_type: string;
  @CreateDateColumn() created_at: Date;
}
