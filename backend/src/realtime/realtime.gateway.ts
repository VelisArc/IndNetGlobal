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
import { Server, Socket } from 'socket.io';
import { Logger, OnApplicationShutdown } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { appConfig } from '../config/app.config';
import { Session } from '../auth/entities/session.entity';
import { ConversationParticipant } from '../chat/entities';
import Redis from 'ioredis';
import { createAdapter } from '@socket.io/redis-adapter';

interface AuthenticatedSocket extends Socket {
  user_id?: string;
  organization_id?: string;
  user_name?: string;
  avatar_url?: string;
  role?: string;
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
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly onlineUsers: Map<string, Set<string>> = new Map();
  private readonly userSockets: Map<string, Set<string>> = new Map();
  private redisPublisher?: Redis;
  private redisSubscriber?: Redis;

  constructor(
    private readonly jwtService: JwtService,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    @InjectRepository(ConversationParticipant)
    private readonly participantRepo: Repository<ConversationParticipant>,
  ) {}

  private async assertParticipant(
    socket: AuthenticatedSocket,
    conversationId: string,
  ) {
    if (!socket.user_id || !conversationId) return false;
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
    void this.configureRedisAdapter().catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Realtime Redis adapter unavailable; continuing with single-instance sockets: ${message}`,
      );
    });
    this.server.use((socket: AuthenticatedSocket, next) => {
      void (async () => {
        try {
          const token =
            socket.handshake.auth?.token || socket.handshake.query?.token;
          if (!token) {
            next(new Error('Authentication token required'));
            return;
          }
          const payload = this.jwtService.verify(token, {
            secret: appConfig.jwtSecret,
          });

          // The access token must still be bound to an active session, otherwise
          // logout / password change / revocation would not affect live sockets.
          if (!payload.session_id) {
            next(new Error('Invalid authentication token'));
            return;
          }
          const session = await this.sessionRepo.findOne({
            where: { id: payload.session_id, user_id: payload.sub },
          });
          if (!session || !session.is_active) {
            next(new Error('Session has been revoked'));
            return;
          }

          socket.user_id = payload.sub;
          socket.organization_id = payload.organization_id;
          socket.user_name = payload.name;
          socket.avatar_url = payload.avatar_url;
          socket.role = payload.role;
          next();
        } catch (err) {
          next(new Error('Invalid authentication token'));
        }
      })();
    });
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
      maxRetriesPerRequest: null,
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

      // The gateway is bound to the `/ws` namespace, so `this.server` is a
      // Namespace instance. Namespace does not expose `adapter()`; the
      // underlying Socket.IO Server does (`namespace.server`).
      const io = ((this.server as unknown as { server?: Server }).server ??
        this.server) as Server & {
        adapter?: (adapter: unknown) => void;
      };
      if (typeof io.adapter !== 'function') {
        throw new Error('Socket.IO server adapter API is unavailable');
      }
      io.adapter(createAdapter(this.redisPublisher, this.redisSubscriber));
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

  async onApplicationShutdown() {
    await Promise.allSettled([
      this.redisPublisher?.quit(),
      this.redisSubscriber?.quit(),
    ]);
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
    if (!socket.user_id) return;
    const userId = socket.user_id;
    const orgId = socket.organization_id;
    this.userSockets.get(userId)?.delete(socket.id);
    const remainingSockets = this.userSockets.get(userId)?.size || 0;
    if (remainingSockets === 0) {
      this.userSockets.delete(userId);
      if (orgId) {
        this.onlineUsers.get(orgId)?.delete(userId);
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

  @SubscribeMessage('typing:start')
  async handleTypingStart(
    @MessageBody() data: { conversation_id: string },
    @ConnectedSocket() socket: AuthenticatedSocket,
  ) {
    if (!(await this.assertParticipant(socket, data?.conversation_id))) return;
    socket.to(`conversation:${data.conversation_id}`).emit('typing:start', {
      user_id: socket.user_id,
      conversation_id: data.conversation_id,
      user_name: socket.user_name,
      started_at: new Date(),
    });
  }

  @SubscribeMessage('typing:stop')
  async handleTypingStop(
    @MessageBody() data: { conversation_id: string },
    @ConnectedSocket() socket: AuthenticatedSocket,
  ) {
    if (!(await this.assertParticipant(socket, data?.conversation_id))) return;
    socket.to(`conversation:${data.conversation_id}`).emit('typing:stop', {
      user_id: socket.user_id,
      conversation_id: data.conversation_id,
    });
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
    socket.join(`conversation:${data.conversation_id}`);
    socket
      .to(`conversation:${data.conversation_id}`)
      .emit('conversation:user_joined', {
        user_id: socket.user_id,
        user_name: socket.user_name,
        conversation_id: data.conversation_id,
      });
  }

  @SubscribeMessage('conversation:leave')
  handleLeaveConversation(
    @MessageBody() data: { conversation_id: string },
    @ConnectedSocket() socket: AuthenticatedSocket,
  ) {
    socket.leave(`conversation:${data.conversation_id}`);
    socket
      .to(`conversation:${data.conversation_id}`)
      .emit('conversation:user_left', {
        user_id: socket.user_id,
        conversation_id: data.conversation_id,
      });
  }

  @SubscribeMessage('message:read')
  async handleMessageRead(
    @MessageBody() data: { conversation_id: string; message_id: string },
    @ConnectedSocket() socket: AuthenticatedSocket,
  ) {
    if (!(await this.assertParticipant(socket, data?.conversation_id))) return;
    socket.to(`conversation:${data.conversation_id}`).emit('message:read', {
      user_id: socket.user_id,
      message_id: data.message_id,
      read_at: new Date(),
    });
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

  @SubscribeMessage('rfq:broadcast')
  handleRfqBroadcast(
    @MessageBody()
    data: { rfq_id: string; title: string; target_suppliers: string[] },
    @ConnectedSocket() socket: AuthenticatedSocket,
  ) {
    // Only buyers with procurement privileges may push an RFQ event, and
    // only to a bounded, well-formed recipient list. Otherwise any socket
    // could spoof messages to arbitrary users.
    if (
      ![
        'org_admin',
        'workspace_owner',
        'super_admin',
        'owner',
        'procurement_manager',
      ].includes(socket.role || '')
    ) {
      socket.emit('error', {
        code: 'forbidden',
        message: 'Insufficient permissions to broadcast RFQs',
      });
      return;
    }
    const recipients = Array.isArray(data?.target_suppliers)
      ? data.target_suppliers
          .filter((id): id is string => typeof id === 'string' && id.length > 0)
          .slice(0, 500)
      : [];
    for (const supplierId of recipients) {
      this.server.to(`user:${supplierId}`).emit('rfq:new', {
        rfq_id: data.rfq_id,
        title: data.title,
        from_org: socket.organization_id,
        broadcast_at: new Date(),
      });
    }
  }

  // ============================================================
  // Server-side emitters (called by services via injected server)
  // ============================================================

  emitNewMessage(conversationId: string, message: any) {
    this.server
      .to(`conversation:${conversationId}`)
      .emit('message:new', message);
  }

  /** Broadcast an edited message state (reactions, edits, deletion). */
  emitMessageUpdated(conversationId: string, message: any) {
    this.server
      .to(`conversation:${conversationId}`)
      .emit('message:updated', message);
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
