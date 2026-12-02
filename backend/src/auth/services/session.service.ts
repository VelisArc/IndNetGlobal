import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, Not } from 'typeorm';
import { Session } from '../entities/session.entity';

@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  constructor(
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
  ) {}

  /**
   * Create a new session
   */
  async create(
    data: Omit<Session, 'id' | 'created_at' | 'updated_at'>,
  ): Promise<Session> {
    const session = this.sessionRepository.create(data);
    const saved = await this.sessionRepository.save(session);
    this.logger.log(`Session created for user ${data.user_id}`);
    return saved;
  }

  /**
   * Get session by ID
   */
  async getById(id: string): Promise<Session | undefined> {
    return this.sessionRepository.findOne({
      where: { id, is_active: true },
    });
  }

  /**
   * Get all active sessions for a user
   */
  async getUserSessions(userId: string): Promise<Session[]> {
    return this.sessionRepository.find({
      where: { user_id: userId, is_active: true },
      order: { created_at: 'DESC' },
    });
  }

  /**
   * Find session by token hash
   */
  async findByTokenHash(hash: string): Promise<Session | undefined> {
    return this.sessionRepository.findOne({
      where: { token_hash: hash, is_active: true },
    });
  }

  /**
   * Update session activity
   */
  async updateActivity(
    sessionId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<void> {
    await this.sessionRepository.update(sessionId, {
      last_activity_at: new Date(),
      ip_address: ipAddress,
      user_agent: userAgent,
    });
  }

  /**
   * Revoke a session. Scoped by owner so a caller cannot revoke another
   * user's session by supplying its id.
   */
  async revoke(sessionId: string, user_id: string): Promise<void> {
    const result = await this.sessionRepository.update(
      { id: sessionId, user_id: user_id },
      { is_active: false },
    );
    if (!result.affected) {
      throw new NotFoundException('Session not found');
    }
    this.logger.log(`Session revoked: ${sessionId} (user ${user_id})`);
  }

  /**
   * Revoke all sessions for a user except the current one
   */
  async revokeAllExcept(
    userId: string,
    currentSessionId: string,
  ): Promise<void> {
    await this.sessionRepository.update(
      { user_id: userId, id: Not(currentSessionId), is_active: true },
      { is_active: false },
    );
  }

  /**
   * Revoke all sessions for a user
   */
  async revokeAllForUser(userId: string): Promise<void> {
    await this.sessionRepository.update(
      { user_id: userId, is_active: true },
      { is_active: false },
    );
    this.logger.log(`All sessions revoked for user ${userId}`);
  }

  /**
   * Cleanup expired sessions
   */
  async cleanupExpired(): Promise<number> {
    const result = await this.sessionRepository.delete({
      expires_at: LessThan(new Date()),
    });
    this.logger.log(`Cleaned up ${result.affected} expired sessions`);
    return result.affected || 0;
  }

  /**
   * Get active session count
   */
  async getActiveSessionCount(userId: string): Promise<number> {
    return this.sessionRepository.count({
      where: { user_id: userId, is_active: true },
    });
  }

  async findById(id: string): Promise<Session | undefined> {
    return this.sessionRepository.findOne({ where: { id } });
  }

  async validateSession(sessionId: string): Promise<boolean> {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, is_active: true },
    });
    if (!session) return false;
    if (session.expires_at && new Date(session.expires_at) < new Date()) {
      await this.sessionRepository.update(sessionId, { is_active: false });
      return false;
    }
    return true;
  }
}
