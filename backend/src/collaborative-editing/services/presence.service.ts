import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PresenceEntity, PresenceType } from '../entities/presence.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface UserPresence {
  userId: string;
  userName: string;
  userColor: string;
  userAvatar?: string;
  type: PresenceType;
  data: Record<string, any>;
  lastUpdate: Date;
}

@Injectable()
export class PresenceService {
  private readonly logger = new Logger(PresenceService.name);
  private presenceCache = new Map<string, Map<string, UserPresence>>(); // documentId -> userId -> presence

  constructor(
    @InjectRepository(PresenceEntity)
    private readonly presenceRepo: Repository<PresenceEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async broadcastPresence(
    documentId: string,
    userId: string,
    userName: string,
    userColor: string,
    type: PresenceType,
    data: Record<string, any>,
    userAvatar?: string
  ): Promise<void> {
    const key = `${documentId}:${userId}`;
    let docPresence = this.presenceCache.get(documentId);

    if (!docPresence) {
      docPresence = new Map();
      this.presenceCache.set(documentId, docPresence);
    }

    const presence: UserPresence = {
      userId,
      userName,
      userColor,
      userAvatar,
      type,
      data,
      lastUpdate: new Date(),
    };

    docPresence.set(userId, presence);

    // Persist to database
    await this.persistPresence(documentId, userId, userName, userColor, userAvatar, type, data);

    // Emit event for real-time broadcast
    this.eventEmitter.emit('collaborative.presence.update', {
      documentId,
      userId,
      userName,
      userColor,
      userAvatar,
      type,
      data,
    });
  }

  private async persistPresence(
    documentId: string,
    userId: string,
    userName: string,
    userColor: string,
    userAvatar: string | undefined,
    type: PresenceType,
    data: Record<string, any>
  ): Promise<void> {
    const expiresAt = new Date(Date.now() + 30000); // 30 seconds TTL

    await this.presenceRepo
      .createQueryBuilder()
      .insert()
      .into(PresenceEntity)
      .values({
        document_id: documentId,
        user_id: userId,
        user_name: userName,
        user_color: userColor,
        user_avatar: userAvatar,
        type,
        data,
        expires_at: expiresAt,
        is_active: true,
      })
      .onConflict('(document_id, user_id, type) DO UPDATE SET data = EXCLUDED.data, expires_at = EXCLUDED.expires_at, is_active = EXCLUDED.is_active, updated_at = NOW()')
      .execute();
  }

  async removePresence(documentId: string, userId: string, type?: PresenceType): Promise<void> {
    const docPresence = this.presenceCache.get(documentId);
    if (docPresence) {
      if (type) {
        docPresence.delete(`${userId}:${type}`);
      } else {
        docPresence.delete(userId);
      }
    }

    if (type) {
      await this.presenceRepo.update(
        { document_id: documentId, user_id: userId, type },
        { is_active: false }
      );
    } else {
      await this.presenceRepo.update(
        { document_id: documentId, user_id: userId },
        { is_active: false }
      );
    }

    this.eventEmitter.emit('collaborative.presence.removed', {
      documentId,
      userId,
      type,
    });
  }

  async getDocumentPresence(documentId: string): Promise<UserPresence[]> {
    const docPresence = this.presenceCache.get(documentId);
    if (docPresence) {
      return Array.from(docPresence.values());
    }

    // Fallback to database
    const entities = await this.presenceRepo.find({
      where: { document_id: documentId, is_active: true },
    });

    return entities.map(e => ({
      userId: e.user_id,
      userName: e.user_name,
      userColor: e.user_color,
      userAvatar: e.user_avatar,
      type: e.type,
      data: e.data,
      lastUpdate: e.updated_at,
    }));
  }

  async getUserPresence(documentId: string, userId: string): Promise<UserPresence | null> {
    const docPresence = this.presenceCache.get(documentId);
    if (docPresence) {
      return docPresence.get(userId) || null;
    }

    const entity = await this.presenceRepo.findOne({
      where: { document_id: documentId, user_id: userId, is_active: true },
    });

    if (!entity) return null;

    return {
      userId: entity.user_id,
      userName: entity.user_name,
      userColor: entity.user_color,
      userAvatar: entity.user_avatar,
      type: entity.type,
      data: entity.data,
      lastUpdate: entity.updated_at,
    };
  }

  async getPresenceByType(documentId: string, type: PresenceType): Promise<UserPresence[]> {
    const docPresence = this.presenceCache.get(documentId);
    if (docPresence) {
      return Array.from(docPresence.values()).filter(p => p.type === type);
    }

    const entities = await this.presenceRepo.find({
      where: { document_id: documentId, type, is_active: true },
    });

    return entities.map(e => ({
      userId: e.user_id,
      userName: e.user_name,
      userColor: e.user_color,
      userAvatar: e.user_avatar,
      type: e.type,
      data: e.data,
      lastUpdate: e.updated_at,
    }));
  }

  async cleanupStalePresence(maxAgeMs = 60000): Promise<number> {
    const cutoff = new Date(Date.now() - maxAgeMs);
    let cleaned = 0;

    // Clean cache
    for (const [docId, docPresence] of this.presenceCache.entries()) {
      for (const [userId, presence] of docPresence.entries()) {
        if (presence.lastUpdate < cutoff) {
          docPresence.delete(userId);
          cleaned++;
        }
      }
    }

    // Clean database
    const result = await this.presenceRepo
      .createQueryBuilder()
      .update(PresenceEntity)
      .set({ is_active: false })
      .where('is_active = :active', { active: true })
      .andWhere('updated_at < :cutoff', { cutoff })
      .execute();

    cleaned += result.affected || 0;

    if (cleaned > 0) {
      this.logger.debug(`Cleaned up ${cleaned} stale presence entries`);
    }

    return cleaned;
  }

  async getPresenceStats(documentId: string): Promise<{
    totalUsers: number;
    byType: Record<PresenceType, number>;
    activeEditors: number;
    activeViewers: number;
  }> {
    const presences = await this.getDocumentPresence(documentId);

    const byType: Record<PresenceType, number> = {} as any;
    let activeEditors = 0;
    let activeViewers = 0;

    for (const p of presences) {
      byType[p.type] = (byType[p.type] || 0) + 1;
      if (p.type === PresenceType.CURSOR || p.type === PresenceType.SELECTION || p.type === PresenceType.TYPING) {
        activeEditors++;
      } else if (p.type === PresenceType.VIEWPORT || p.type === PresenceType.ACTIVE) {
        activeViewers++;
      }
    }

    return {
      totalUsers: new Set(presences.map(p => p.userId)).size,
      byType,
      activeEditors,
      activeViewers,
    };
  }
}
