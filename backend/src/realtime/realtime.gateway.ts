import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { Logger, OnApplicationShutdown } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { appConfig } from '../config/app.config';
import { Session } from '../auth/entities/session.entity';
import { User } from '../iam/entities/user.entity';
import { Conversation, ConversationParticipant } from '../chat/entities';
import { isUUID } from 'class-validator';
import Redis from 'ioredis';
import { createAdapter } from '@socket.io/redis-adapter';

interface AuthenticatedSocket extends Socket {
  user_id?: string;
  organization_id?: string;
  user_name?: string;
  session_id?: string;
  expires_at?: number;
  expiryTimer?: NodeJS.Timeout;
}

const wsCorsOrigins = (
  process.env.WS_CORS_ORIGINS ||
  process.env.CORS_ORIGINS ||
  process.env.CORS_ORIGIN ||
  process.env.FRONTEND_URL ||
  'http://localhost:3000'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

@WebSocketGateway({
  cors: { origin: wsCorsOrigins, credentials: true },
  allowRequest: (request, callback) => {
    const origin = request.headers.origin;
    callback(null, origin === undefined || wsCorsOrigins.includes(origin));
  },
  maxHttpBufferSize: 64 * 1024,
  namespace: '/ws',
  transports: ['websocket', 'polling'],
})
export class RealtimeGateway
  implements
    OnGatewayInit,
    OnGatewayConnection,
    OnGatewayDisconnect,
    OnApplicationShutdown
{
  @WebSocketServer() server: Namespace;
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly onlineUsers: Map<string, Set<string>> = new Map();
  private readonly userSockets: Map<string, Set<string>> = new Map();
  private redisPublisher?: Redis;
  private redisSubscriber?: Redis;
  private sessionSweep?: NodeJS.Timeout;
  private checkingSessions = false;

  constructor(
    private readonly jwtService: JwtService,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(ConversationParticipant)
    private readonly participantRepo: Repository<ConversationParticipant>,
  ) {}

  private async assertParticipant(
    socket: AuthenticatedSocket,
    conversationId: string,
  ) {
    if (!socket.user_id || typeof conversationId !== 'string' || !isUUID(conversationId)) return false;
    const participant = await this.participantRepo.findOne({
      where: {
        conversation_id: conversationId,
        user_id: socket.user_id,
        is_active: true,
      },
    });
    return !!participant;
  }

  afterInit() {
    this.logger.log('Realtime WebSocket gateway initialized');
    void this.configureRedisAdapter().catch(() => {
      this.logger.warn('Realtime Redis adapter unavailable; using local sockets');
    });
    this.sessionSweep = setInterval(() => void this.checkActiveSessions(), 60_000);
    this.sessionSweep.unref();
    this.server.use((socket: AuthenticatedSocket, next) => {
      void (async () => {
        try {
          const token = socket.handshake.auth?.token;
          if (typeof token !== 'string' || !token || token.length > 8192) {
            next(new Error('Authentication token required'));
            return;
          }
          const payload = this.jwtService.verify(token, {
            secret: appConfig.jwtSecret,
            algorithms: ['HS256'],
          });

          // The access token must still be bound to an active session, otherwise
          // logout / password change / revocation would not affect live sockets.
          if (!payload.session_id || !Number.isSafeInteger(payload.exp)) {
            next(new Error('Invalid authentication token'));
            return;
          }
          const [session, user] = await Promise.all([
            this.sessionRepo.findOne({
              where: { id: payload.session_id, user_id: payload.sub, is_active: true },
            }),
            this.userRepo.findOne({
              where: { id: payload.sub, status: 'active' },
              relations: ['organization'],
            }),
          ]);
          const exp = Math.min(payload.exp * 1000, session?.expires_at?.getTime() ?? Infinity);
          if (
            !this.canKeepSession(session, user, payload.organization_id) ||
            !Number.isFinite(exp) || exp <= Date.now()
          ) {
            next(new Error('Session has been revoked'));
            return;
          }

          socket.user_id = payload.sub;
          socket.organization_id = payload.organization_id;
          socket.user_name = [user.first_name, user.last_name].filter(Boolean).join(' ');
          socket.session_id = payload.session_id;
          socket.expires_at = exp;
          next();
        } catch (err) {
          next(new Error('Invalid authentication token'));
        }
      })();
    });
  }

  private canKeepSession(session: Session | null, user: User | null, orgId: string): boolean {
    return Boolean(
      session?.is_active &&
      (!session.expires_at || session.expires_at.getTime() > Date.now()) &&
      user?.status === 'active' &&
      (user.organization?.id ?? user.organization_id) === orgId &&
      session.organization_id === orgId &&
      session.user_id === user.id &&
      !['suspended', 'deactivated', 'disabled'].includes(user.organization?.status),
    );
  }

  private async checkActiveSessions(): Promise<void> {
    if (this.checkingSessions || !this.server?.sockets.size) return;
    this.checkingSessions = true;
    try {
      const sockets = Array.from(this.server.sockets.values()) as AuthenticatedSocket[];
      for (let index = 0; index < sockets.length; index += 250) {
        const batch = sockets.slice(index, index + 250);
        const [sessions, users] = await Promise.all([
          this.sessionRepo.findBy({ id: In(batch.map((socket) => socket.session_id)), is_active: true }),
          this.userRepo.find({
            where: { id: In(batch.map((socket) => socket.user_id)), status: 'active' },
            relations: ['organization'],
          }),
        ]);
        const bySession = new Map(sessions.map((session) => [session.id, session]));
        const byUser = new Map(users.map((user) => [user.id, user]));
        for (const socket of batch) {
          if (socket.expires_at <= Date.now() || !this.canKeepSession(
            bySession.get(socket.session_id), byUser.get(socket.user_id), socket.organization_id,
          )) socket.disconnect(true);
        }
      }
    } catch {
      this.logger.warn('Realtime session check could not reach the database');
    } finally {
      this.checkingSessions = false;
    }
  }

  private async configureRedisAdapter() {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) {
      this.logger.log(
        'Realtime Redis adapter disabled; using single-instance adapter.',
      );
      return;
    }

    const options = {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      commandTimeout: 2500,
      enableReadyCheck: true,
    };
    this.redisPublisher = new Redis(redisUrl, options);
    this.redisSubscriber = this.redisPublisher.duplicate();
    this.redisPublisher.on('error', (error) => {
      this.logger.warn(`Realtime Redis publisher error: ${error.message}`);
    });
    this.redisSubscriber.on('error', (error) => {
      this.logger.warn(`Realtime Redis subscriber error: ${error.message}`);
    });

    try {
      await Promise.all([
        this.redisPublisher.connect(),
        this.redisSubscriber.connect(),
      ]);

      this.server.server.adapter(createAdapter(this.redisPublisher, this.redisSubscriber));
      this.logger.log(
        'Realtime Redis adapter enabled for multi-instance sockets.',
      );
    } catch (error) {
      // Never leave half-open Redis clients behind when the adapter cannot be
      // installed; the gateway continues with the single-instance adapter.
      this.redisPublisher?.disconnect();
      this.redisSubscriber?.disconnect();
      this.redisPublisher = undefined;
      this.redisSubscriber = undefined;
      throw error;
    }
  }

  onApplicationShutdown() {
    clearInterval(this.sessionSweep);
    this.redisPublisher?.disconnect();
    this.redisSubscriber?.disconnect();
  }

  async handleConnection(socket: AuthenticatedSocket) {
    if (!socket.user_id) {
      socket.emit('error', {
        code: 'unauthorized',
        message: 'No valid authentication token',
      });
      socket.disconnect();
      return;
    }
    const userId = socket.user_id;
    const orgId = socket.organization_id;
    socket.expiryTimer = setTimeout(
      () => socket.disconnect(true),
      Math.max(1, Math.min(socket.expires_at - Date.now(), 2_147_483_647)),
    );
    socket.expiryTimer.unref();
    if (!this.userSockets.has(userId)) this.userSockets.set(userId, new Set());
    this.userSockets.get(userId).add(socket.id);
    if (orgId) {
      if (!this.onlineUsers.has(orgId)) this.onlineUsers.set(orgId, new Set());
      this.onlineUsers.get(orgId).add(userId);
      socket.join(`org:${orgId}`);
    }
    socket.join(`user:${userId}`);
    this.logger.log(`User ${userId} connected (socket ${socket.id})`);

    if (this.redisPublisher) {
      try {
        const socketKey = `presence:user:${userId}:sockets`;
        await this.redisPublisher.sadd(socketKey, socket.id);
        await this.redisPublisher.expire(socketKey, 86400);
        if (orgId) {
          await this.redisPublisher.sadd(`presence:org:${orgId}:users`, userId);
        }
      } catch (err: any) {
        this.logger.warn(
          `Failed to update Redis presence on connect: ${err.message}`,
        );
      }
    }

    if (orgId) {
      this.server
        .to(`org:${orgId}`)
        .emit('user:online', { user_id: userId, online_at: new Date() });
    }
  }

  async handleDisconnect(socket: AuthenticatedSocket) {
    clearTimeout(socket.expiryTimer);
    if (!socket.user_id) return;
    const userId = socket.user_id;
    const orgId = socket.organization_id;
    this.userSockets.get(userId)?.delete(socket.id);
    const remainingSockets = this.userSockets.get(userId)?.size || 0;
    if (remainingSockets === 0) {
      this.userSockets.delete(userId);
      if (orgId) {
        const members = this.onlineUsers.get(orgId);
        members?.delete(userId);
        if (!members?.size) this.onlineUsers.delete(orgId);
      }
    }

    let isGloballyOffline = remainingSockets === 0;
    if (this.redisPublisher) {
      try {
        const socketKey = `presence:user:${userId}:sockets`;
        await this.redisPublisher.srem(socketKey, socket.id);
        const card = await this.redisPublisher.scard(socketKey);
        if (card === 0) {
          isGloballyOffline = true;
          await this.redisPublisher.del(socketKey);
          if (orgId) {
            await this.redisPublisher.srem(
              `presence:org:${orgId}:users`,
              userId,
            );
          }
        } else {
          isGloballyOffline = false;
        }
      } catch (err: any) {
        this.logger.warn(
          `Failed to update Redis presence on disconnect: ${err.message}`,
        );
      }
    }

    if (isGloballyOffline && orgId) {
      this.server
        .to(`org:${orgId}`)
        .emit('user:offline', { user_id: userId, offline_at: new Date() });
    }
    this.logger.log(`User ${userId} disconnected (socket ${socket.id})`);
  }

  /**
   * A conversation room is scoped to one authenticated user. Private events
   * must select eligible recipients from the database on every emission;
   * Socket.IO room membership alone is not an authorization decision.
   */
  private conversationUserRoom(conversationId: string, userId: string): string {
    return `conversation:${conversationId}:user:${userId}`;
  }

  private async emitConversationEvent(
    conversationId: string,
    event: string,
    payload: unknown,
    socket?: AuthenticatedSocket,
  ): Promise<void> {
    if (!this.server || typeof conversationId !== 'string' || !isUUID(conversationId)) return;
    await this.participantRepo.manager.transaction(async (manager) => {
      // Membership deletion takes a write lock on the conversation. Serialize
      // the authorization snapshot and emission against that deletion.
      const conversation = await manager.getRepository(Conversation).findOne({
        where: { id: conversationId, is_active: true },
        ...(manager.connection.options.type === 'postgres'
          ? { lock: { mode: 'pessimistic_read' as const } } : {}),
      });
      if (!conversation) return;
      const participants = await manager.getRepository(ConversationParticipant).find({
        where: { conversation_id: conversationId, is_active: true },
        select: ['user_id'],
      });
      // Also fence socket-originated events against a concurrent removal.
      if (socket && !participants.some(member => member.user_id === socket.user_id)) return;
      const rooms = participants.map(member => this.conversationUserRoom(conversationId, member.user_id));
      if (!rooms.length) return;
      const target = socket ? socket.to(rooms) : this.server.to(rooms);
      target.emit(event, payload);
    });
  }

  /** Best-effort cross-node cleanup; delivery never trusts stale rooms. */
  evictConversationMember(conversationId: string, userId: string): void {
    if (!this.server) return;
    this.server.in(`user:${userId}`).socketsLeave(this.conversationUserRoom(conversationId, userId));
  }

  @SubscribeMessage('typing:start')
  async handleTypingStart(
    @MessageBody() data: { conversation_id: string },
    @ConnectedSocket() socket: AuthenticatedSocket,
  ) {
    if (!(await this.assertParticipant(socket, data?.conversation_id))) return;
    await this.emitConversationEvent(data.conversation_id, 'typing:start', {
      user_id: socket.user_id,
      conversation_id: data.conversation_id,
      user_name: socket.user_name,
      started_at: new Date(),
    }, socket);
  }

  @SubscribeMessage('typing:stop')
  async handleTypingStop(
    @MessageBody() data: { conversation_id: string },
    @ConnectedSocket() socket: AuthenticatedSocket,
  ) {
    if (!(await this.assertParticipant(socket, data?.conversation_id))) return;
    await this.emitConversationEvent(data.conversation_id, 'typing:stop', {
      user_id: socket.user_id,
      conversation_id: data.conversation_id,
    }, socket);
  }

  @SubscribeMessage('conversation:join')
  async handleJoinConversation(
    @MessageBody() data: { conversation_id: string },
    @ConnectedSocket() socket: AuthenticatedSocket,
  ) {
    if (!(await this.assertParticipant(socket, data?.conversation_id))) {
      socket.emit('error', {
        code: 'forbidden',
        message: 'You are not a participant of this conversation',
      });
      return;
    }
    await socket.join(this.conversationUserRoom(data.conversation_id, socket.user_id));
    await this.emitConversationEvent(data.conversation_id, 'conversation:user_joined', {
      user_id: socket.user_id,
      user_name: socket.user_name,
      conversation_id: data.conversation_id,
    }, socket);
  }

  @SubscribeMessage('conversation:leave')
  async handleLeaveConversation(
    @MessageBody() data: { conversation_id: string },
    @ConnectedSocket() socket: AuthenticatedSocket,
  ) {
    if (!socket.user_id || typeof data?.conversation_id !== 'string' || !isUUID(data.conversation_id)) return;
    const room = this.conversationUserRoom(data.conversation_id, socket.user_id);
    if (!socket.rooms.has(room)) return;
    await socket.leave(room);
    // A removed member may clean up a stale room, but cannot announce an event.
    if (!(await this.assertParticipant(socket, data.conversation_id))) return;
    await this.emitConversationEvent(data.conversation_id, 'conversation:user_left', {
      user_id: socket.user_id,
      conversation_id: data.conversation_id,
    }, socket);
  }

  @SubscribeMessage('message:read')
  async handleMessageRead(
    @MessageBody() data: { conversation_id: string; message_id: string },
    @ConnectedSocket() socket: AuthenticatedSocket,
  ) {
    if (typeof data?.message_id !== 'string' || !isUUID(data.message_id)) return;
    if (!(await this.assertParticipant(socket, data?.conversation_id))) return;
    await this.emitConversationEvent(data.conversation_id, 'message:read', {
      user_id: socket.user_id,
      message_id: data.message_id,
      read_at: new Date(),
    }, socket);
  }

  @SubscribeMessage('presence:check')
  async handlePresenceCheck(
    @MessageBody() data: { user_ids: string[] },
    @ConnectedSocket() socket: AuthenticatedSocket,
  ) {
    const result: Record<string, boolean> = {};
    if (!socket.organization_id) return { online: result };
    // Use the Redis-backed presence set when available so multi-instance
    // deployments do not report peers connected elsewhere as offline.
    const onlineUsers = new Set(
      await this.getOnlineUsers(socket.organization_id),
    );
    const requested = Array.isArray(data?.user_ids)
      ? data.user_ids
          .filter((id): id is string => typeof id === 'string' && id.length > 0)
          .slice(0, 200)
      : [];
    for (const userId of requested) {
      // Online status is only disclosed for members of the caller's own
      // organisation, never for arbitrary platform users.
      result[userId] = onlineUsers.has(userId);
    }
    return { online: result };
  }

  // ============================================================
  // Server-side emitters (called by services via injected server)
  // ============================================================

  async emitNewMessage(conversationId: string, message: unknown): Promise<void> {
    await this.emitConversationEvent(conversationId, 'message:new', message);
  }

  /** Broadcast an edited message state (reactions, edits, deletion). */
  async emitMessageUpdated(conversationId: string, message: unknown): Promise<void> {
    await this.emitConversationEvent(conversationId, 'message:updated', message);
  }

  emitNotification(userId: string, notification: any) {
    this.server.to(`user:${userId}`).emit('notification:new', notification);
  }

  emitOrgEvent(orgId: string, event: string, payload: any) {
    this.server.to(`org:${orgId}`).emit(event, payload);
  }

  emitPoStatusUpdate(
    orgId: string,
    update: { po_id: string; status: string; supplier_name: string },
  ) {
    this.server.to(`org:${orgId}`).emit('po:status_update', update);
  }

  emitInventoryAlert(
    orgId: string,
    alert: {
      item_id: string;
      item_name: string;
      current_stock: number;
      reorder_point: number;
    },
  ) {
    this.server.to(`org:${orgId}`).emit('inventory:alert', alert);
  }

  async isUserOnline(userId: string): Promise<boolean> {
    if (this.redisPublisher) {
      try {
        const card = await this.redisPublisher.scard(
          `presence:user:${userId}:sockets`,
        );
        return card > 0;
      } catch (err: any) {
        this.logger.warn(
          `Redis presence error in isUserOnline: ${err.message}`,
        );
      }
    }
    return (this.userSockets.get(userId)?.size || 0) > 0;
  }

  async getOnlineUsers(orgId: string): Promise<string[]> {
    if (this.redisPublisher) {
      try {
        return await this.redisPublisher.smembers(
          `presence:org:${orgId}:users`,
        );
      } catch (err: any) {
        this.logger.warn(
          `Redis presence error in getOnlineUsers: ${err.message}`,
        );
      }
    }
    return Array.from(this.onlineUsers.get(orgId) || []);
  }
}
