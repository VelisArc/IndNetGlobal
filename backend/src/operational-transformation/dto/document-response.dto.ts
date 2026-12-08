import { ApiProperty } from '@nestjs/swagger';
import {
  DocumentType,
  DocumentStatus,
} from '../entities';

export class DocumentResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: DocumentType })
  document_type: DocumentType;

  @ApiProperty({ enum: DocumentStatus })
  status: DocumentStatus;

  @ApiProperty()
  content: string;

  @ApiProperty()
  version: number;

  @ApiProperty({ type: 'array' })
  operation_history: any[];

  @ApiProperty()
  metadata: any;

  @ApiProperty({ type: [String] })
  collaborators: string[];

  @ApiProperty({ type: 'array' })
  permissions: any[];

  @ApiProperty()
  parent_document_id: string;

  @ApiProperty()
  formatting: any;

  @ApiProperty()
  total_operations: number;

  @ApiProperty()
  total_collaborators: number;

  @ApiProperty()
  last_operation_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
