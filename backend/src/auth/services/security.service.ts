import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import * as crypto from 'crypto';

import { appConfig } from '../../config/app.config';
import { getClientIp } from '../../utils/request-client.util';
import { Session } from '../entities/session.entity';

@Injectable()
export class SecurityService {
  private readonly logger = new Logger(SecurityService.name);

  constructor(
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
  ) {}

  /**
   * Generate a device fingerprint from request info
   */
  generateDeviceFingerprint(req: any): string {
    const components = [
      req.headers['user-agent'] || '',
      req.headers['accept-language'] || '',
      getClientIp(req),
    ];
    return crypto
      .createHash('sha256')
      .update(components.join('|'))
      .digest('hex');
  }

  /**
   * Detect suspicious login activity
   */
  async detectSuspiciousActivity(
    userId: string,
    ip: string,
    deviceFingerprint: string,
  ): Promise<{
    isSuspicious: boolean;
    reasons: string[];
  }> {
    const reasons: string[] = [];
    const sessions = await this.sessionRepository.find({
      where: { user_id: userId, is_active: true },
      order: { created_at: 'DESC' },
      take: 10,
    });

    if (sessions.length > 0) {
      const recentSessions = sessions.slice(0, 5);

      // Check for IP change
      const uniqueIPs = new Set(recentSessions.map((s) => s.ip_address));
      if (uniqueIPs.size > 3 && !uniqueIPs.has(ip)) {
        reasons.push('Login from new IP address');
      }

      // Check for new device
      const uniqueDevices = new Set(recentSessions.map((s) => s.device_info));
      if (!uniqueDevices.has(deviceFingerprint)) {
        reasons.push('Login from new device');
      }

      // Check for rapid login attempts
      const recentLogins = sessions.filter((s) => {
        const diff = Date.now() - s.created_at.getTime();
        return diff < 60000 * 60; // Last hour
      });
      if (recentLogins.length > 5) {
        reasons.push('Multiple login attempts in short period');
      }
    }

    return {
      isSuspicious: reasons.length > 0,
      reasons,
    };
  }

  /**
   * Validate session is still active and not expired
   */
  async validateSession(sessionId: string): Promise<boolean> {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, is_active: true },
    });

    if (!session) return false;

    if (session.expires_at && new Date() > new Date(session.expires_at)) {
      await this.sessionRepository.update(sessionId, { is_active: false });
      return false;
    }

    return true;
  }

  /**
   * Cleanup old sessions for a user, keeping only the most recent ones
   */
  async cleanupOldSessions(
    userId: string,
    keepCount: number = 5,
  ): Promise<number> {
    const sessions = await this.sessionRepository.find({
      where: { user_id: userId },
      order: { created_at: 'DESC' },
    });

    const sessionsToDelete = sessions.slice(keepCount);
    if (sessionsToDelete.length > 0) {
      const ids = sessionsToDelete.map((s) => s.id);
      await this.sessionRepository.remove(sessionsToDelete);
      this.logger.log(
        `Cleaned up ${ids.length} old sessions for user ${userId}`,
      );
      return ids.length;
    }

    return 0;
  }
}
