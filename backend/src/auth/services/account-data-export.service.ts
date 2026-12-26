import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource, EntityTarget, ObjectLiteral } from 'typeorm';
import { ApiKey } from '../entities/api-key.entity';
import { ChatMessageDraft } from '../../chat/entities/chat-draft.entity';
import { ChatUpload } from '../../chat/entities/chat-upload.entity';
import { ConversationParticipant, Message } from '../../chat/entities';
import { Notification } from '../../notifications/entities/notification.entity';
import { WorkspaceSavedSearch } from '../../search/entities/saved-search.entity';
import { requireUuid } from '../../utils/validation.util';

export const ACCOUNT_EXPORT_SECTIONS = [
  'api-keys', 'chat-drafts', 'chat-messages', 'chat-uploads', 'notifications', 'saved-searches',
] as const;
type Section = typeof ACCOUNT_EXPORT_SECTIONS[number];

@Injectable()
export class AccountDataExportService {
  constructor(private readonly db: DataSource) {}

  async records(user: string, org: string, section: string, cursor?: string) {
    if (!user) throw new BadRequestException('Account required');
    if (!ACCOUNT_EXPORT_SECTIONS.includes(section as Section))
      throw new BadRequestException('Unknown account export section');
    if (cursor) requireUuid(cursor, 'cursor');
    if (section === 'saved-searches' && !org) return { section, items: [], next_cursor: null };
    const definitions: Record<Section, { entity: EntityTarget<ObjectLiteral>; fields: string[]; owner: string }> = {
      'api-keys': { entity: ApiKey, owner: 'owner_user_id',
        fields: ['id', 'name', 'key_scope', 'template_id', 'scopes', 'created_at', 'expires_at', 'revoked_at', 'disabled_at', 'last_used_at'] },
      'chat-drafts': { entity: ChatMessageDraft, owner: 'user_id',
        fields: ['id', 'conversation_id', 'content', 'revision', 'updated_at'] },
      'chat-messages': { entity: Message, owner: 'sender_id',
        fields: ['id', 'conversation_id', 'content', 'message_type', 'created_at'] },
      'chat-uploads': { entity: ChatUpload, owner: 'owner_user_id',
        fields: ['id', 'file_name', 'file_size', 'mime_type', 'created_at'] },
      notifications: { entity: Notification, owner: 'user_id',
        fields: ['id', 'type', 'title', 'body', 'priority', 'is_read', 'created_at', 'read_at'] },
      'saved-searches': { entity: WorkspaceSavedSearch, owner: 'user_id',
        fields: ['id', 'name', 'query', 'types', 'alert_enabled', 'created_at'] },
    };
    const definition = definitions[section as Section];
    const query = this.db.getRepository(definition.entity).createQueryBuilder('record')
      .select(definition.fields.map(field => 'record.' + field))
      .where('record.' + definition.owner + ' = :user', { user })
      .orderBy('record.id', 'ASC').take(101);
    if (cursor) query.andWhere('record.id > :cursor', { cursor });
    if (section === 'saved-searches') {
      query.andWhere('record.organization_id = :org', { org });
    }
    if (section === 'chat-drafts' || section === 'chat-messages') {
      // Legacy chat columns can differ in type across schemas.
      // Separate parameters let PostgreSQL infer each owner's column type independently.
      query.innerJoin(ConversationParticipant, 'participant',
        'CAST(participant.conversation_id AS text) = CAST(record.conversation_id AS text) AND participant.user_id = :participantUser AND participant.is_active = :active',
        { participantUser: user, active: true });
    }
    if (section === 'chat-messages') query.andWhere('record.is_deleted = :deleted', { deleted: false });
    const rows = await query.getMany();
    const items = rows.slice(0, 100);
    return { section, items, next_cursor: rows.length > 100 ? items[items.length - 1].id : null };
  }

  async firstPages(user: string, org: string) {
    return Promise.all(ACCOUNT_EXPORT_SECTIONS.map(section => this.records(user, org, section)));
  }
}
