import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum PermissionType {
  USER = 'user',
  ROLE = 'role',
  GROUP = 'group',
  ORGANIZATION = 'organization',
  PUBLIC = 'public',
  LINK = 'link',
}

export enum PermissionLevel {
  NONE = 'none',
  VIEW = 'view',
  COMMENT = 'comment',
  EDIT = 'edit',
  ADMIN = 'admin',
  OWNER = 'owner',
}

@Entity('document_permissions')
@Index(['documentId', 'entityType', 'entityId'])
@Index(['documentId', 'permissionLevel'])
export class DocumentPermission {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  documentId: string;

  @Column('uuid', { nullable: true })
  sessionId: string;

  @Column({ type: 'enum', enum: PermissionType })
  entityType: PermissionType;

  @Column('uuid', { nullable: true })
  entityId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  entityName: string;

  @Column({ type: 'enum', enum: PermissionLevel })
  permissionLevel: PermissionLevel;

  @Column('jsonb', { nullable: true })
  specificPermissions: SpecificPermissions;

  @Column('jsonb', { nullable: true })
  conditions: PermissionCondition[];

  @Column('timestamp', { nullable: true })
  expiresAt: Date;

  @Column('uuid', { nullable: true })
  grantedBy: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  grantedByName: string;

  @Column('boolean', { default: true })
  inheritable: boolean;

  @Column('boolean', { default: false })
  revoked: boolean;

  @Column('timestamp', { nullable: true })
  revokedAt: Date;

  @Column('uuid', { nullable: true })
  revokedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface SpecificPermissions {
  canView: boolean;
  canComment: boolean;
  canEdit: boolean;
  canSuggest: boolean;
  canResolveComments: boolean;
  canManagePermissions: boolean;
  canDelete: boolean;
  canExport: boolean;
  canPrint: boolean;
  canCopy: boolean;
  canViewHistory: boolean;
  canRestoreVersion: boolean;
  canManageSettings: boolean;
  canInviteOthers: boolean;
  canRemoveOthers: boolean;
  canChangeRoles: boolean;
  canCreateThreads: boolean;
  canReplyToThreads: boolean;
  canMention: boolean;
  canAttachFiles: boolean;
  canUseVoiceChat: boolean;
  canUseVideoChat: boolean;
  canShareScreen: boolean;
  canRecordSession: boolean;
}

export interface PermissionCondition {
  type: 'time' | 'ip' | 'location' | 'device' | 'mfa' | 'custom';
  operator: 'equals' | 'not_equals' | 'in' | 'not_in' | 'greater_than' | 'less_than' | 'contains' | 'matches';
  value: any;
  field?: string;
}
