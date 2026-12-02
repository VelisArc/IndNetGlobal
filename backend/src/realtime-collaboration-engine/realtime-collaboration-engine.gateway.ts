import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { Logger, Injectable, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RealtimeCollaborationEngineService } from './realtime-collaboration-engine.service';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  organizationId?: string;
  sessionId?: string;
  user?: {
    id: string;
    email: string;
    name: string;
    roles: string[];
  };
}

@WebSocketGateway({
  namespace: '/collaboration',
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingInterval: 10000,
  pingTimeout: 5000,
})
@Injectable()
export class RealtimeCollaborationEngineGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleInit
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(RealtimeCollaborationEngineGateway.name);
  private authenticatedSockets = new Map<string, AuthenticatedSocket>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly eventEmitter: EventEmitter2,
    private readonly collaborationService: RealtimeCollaborationEngineService,
  ) {}

  onModuleInit(): void {
    this.setupEventListeners();
  }

  private setupEventListeners(): void {
    // Listen for collaboration events and broadcast to relevant sockets
    this.eventEmitter.on('collaboration.operation', (data) => {
      this.broadcastToSession(data.sessionId, 'operation', data, data.userId);
    });

    this.eventEmitter.on('collaboration.participant.joined', (data) => {
      this.broadcastToSession(data.sessionId, 'participant_joined', data);
    });

    this.eventEmitter.on('collaboration.participant.left', (data) => {
      this.broadcastToSession(data.sessionId, 'participant_left', data);
    });

    this.eventEmitter.on('collaboration.participant.role_changed', (data) => {
      this.broadcastToSession(data.sessionId, 'participant_role_changed', data);
    });

    this.eventEmitter.on('collaboration.comment.added', (data) => {
      this.broadcastToSession(data.sessionId, 'comment_added', data);
    });

    this.eventEmitter.on('collaboration.comment.mention', (data) => {
      this.sendToUser(data.mentionedUserId, 'comment_mention', data);
    });

    this.eventEmitter.on('collaboration.comment.reply', (data) => {
      this.sendToUser(data.repliedTo, 'comment_reply', data);
    });

    this.eventEmitter.on('collaboration.comment.resolved', (data) => {
      this.broadcastToSession(data.sessionId, 'comment_resolved', data);
    });

    this.eventEmitter.on('collaboration.presence.updated', (data) => {
      this.broadcastToSession(data.sessionId, 'presence_updated', data);
    });

    this.eventEmitter.on('collaboration.session.ended', (data) => {
      this.broadcastToSession(data.sessionId, 'session_ended', data);
      this.disconnectSession(data.sessionId);
    });

    this.eventEmitter.on('collaboration.session.restored', (data) => {
      this.broadcastToSession(data.sessionId, 'session_restored', data);
    });

    this.eventEmitter.on('collaboration.invitation.created', (data) => {
      // Would send email/notification
      this.logger.log(`Invitation created for session ${data.sessionId}`);
    });
  }

  afterInit(server: Server): void {
    this.logger.log('Realtime Collaboration Gateway initialized');
  }

  async handleConnection(client: AuthenticatedSocket): Promise<void> {
    try {
      // Extract token from handshake auth or query
      const token = client.handshake.auth?.token || client.handshake.query?.token;
      
      if (!token) {
        this.logger.warn(`Client ${client.id} connected without token`);
        client.disconnect();
        return;
      }

      // Verify JWT token
      const payload = this.jwtService.verify(token);
      
      client.userId = payload.sub;
      client.organizationId = payload.organizationId;
      client.user = {
        id: payload.sub,
        email: payload.email,
        name: payload.name,
        roles: payload.roles || [],
      };

      this.authenticatedSockets.set(client.id, client);
      this.logger.log(`Client connected: ${client.id} (user: ${client.userId})`);
    } catch (error) {
      this.logger.warn(`Authentication failed for client ${client.id}: ${error.message}`);
      client.disconnect();
    }
  }

  async handleDisconnect(client: AuthenticatedSocket): Promise<void> {
    if (client.sessionId && client.userId) {
      this.collaborationService.unregisterConnection(client.sessionId, client.userId);
      
      // Notify others in session
      this.broadcastToSession(client.sessionId, 'user_disconnected', {
        sessionId: client.sessionId,
        userId: client.userId,
      }, client.userId);
    }

    this.authenticatedSockets.delete(client.id);
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('join_session')
  async handleJoinSession(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { sessionId: string },
  ): Promise<{ success: boolean; sessionId: string }> {
    if (!client.userId || !client.organizationId) {
      throw new Error('Not authenticated');
    }

    const { sessionId } = data;
    client.sessionId = sessionId;
    client.join(`session:${sessionId}`);

    // Register connection
    this.collaborationService.registerConnection(sessionId, client.userId, client.id);

    // Get current presence and broadcast
    const presence = await this.collaborationService.getPresence(sessionId);
    
    this.broadcastToSession(sessionId, 'user_joined', {
      sessionId,
      userId: client.userId,
      user: client.user,
      presence: presence.find(p => p.userId === client.userId),
    }, client.userId);

    return { success: true, sessionId };
  }

  @SubscribeMessage('leave_session')
  async handleLeaveSession(
    @ConnectedSocket() client: AuthenticatedSocket,
  ): Promise<{ success: boolean }> {
    if (client.sessionId && client.userId) {
      client.leave(`session:${client.sessionId}`);
      this.collaborationService.unregisterConnection(client.sessionId, client.userId);
      client.sessionId = undefined;
    }
    return { success: true };
  }

  @SubscribeMessage('operation')
  async handleOperation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() operation: any,
  ): Promise<{ operationId: string; version: number; transformed: boolean }> {
    if (!client.userId || !client.sessionId) {
      throw new Error('Not in a session');
    }

    const result = await this.collaborationService.applyOperation(
      client.sessionId,
      client.userId,
      operation,
    );

    return {
      operationId: result.operation.id,
      version: result.operation.version,
      transformed: result.transformed,
    };
  }

  @SubscribeMessage('acknowledge')
  async handleAcknowledge(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { operationId: string },
  ): Promise<void> {
    if (!client.userId || !client.sessionId) {
      throw new Error('Not in a session');
    }

    await this.collaborationService.acknowledgeOperation(
      client.sessionId,
      client.userId,
      data.operationId,
    );
  }

  @SubscribeMessage('cursor')
  async handleCursor(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { cursor: any },
  ): Promise<void> {
    if (!client.userId || !client.sessionId) {
      throw new Error('Not in a session');
    }

    await this.collaborationService.updatePresence(client.sessionId, client.userId, {
      cursor: data.cursor,
    });
  }

  @SubscribeMessage('viewport')
  async handleViewport(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { viewport: any },
  ): Promise<void> {
    if (!client.userId || !client.sessionId) {
      throw new Error('Not in a session');
    }

    await this.collaborationService.updatePresence(client.sessionId, client.userId, {
      viewport: data.viewport,
    });
  }

  @SubscribeMessage('presence')
  async handlePresence(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { status: string; customStatus?: string; activeTool?: string },
  ): Promise<void> {
    if (!client.userId || !client.sessionId) {
      throw new Error('Not in a session');
    }

    await this.collaborationService.updatePresence(client.sessionId, client.userId, {
      status: data.status as any,
      customStatus: data.customStatus,
      activeTool: data.activeTool,
    });
  }

  @SubscribeMessage('heartbeat')
  async handleHeartbeat(
    @ConnectedSocket() client: AuthenticatedSocket,
  ): Promise<{ timestamp: number }> {
    if (!client.userId || !client.sessionId) {
      throw new Error('Not in a session');
    }

    await this.collaborationService.heartbeat(client.sessionId, client.userId);
    return { timestamp: Date.now() };
  }

  @SubscribeMessage('comment')
  async handleComment(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { content: string; anchor?: any; parentId?: string; mentions?: string[] },
  ): Promise<any> {
    if (!client.userId || !client.sessionId) {
      throw new Error('Not in a session');
    }

    const comment = await this.collaborationService.addComment(client.sessionId, client.userId, data);
    return comment;
  }

  @SubscribeMessage('get_operations')
  async handleGetOperations(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { fromVersion: number; toVersion?: number },
  ): Promise<any[]> {
    if (!client.userId || !client.sessionId) {
      throw new Error('Not in a session');
    }

    return this.collaborationService.getOperations(
      client.sessionId,
      data.fromVersion,
      data.toVersion,
    );
  }

  @SubscribeMessage('get_presence')
  async handleGetPresence(
    @ConnectedSocket() client: AuthenticatedSocket,
  ): Promise<any[]> {
    if (!client.userId || !client.sessionId) {
      throw new Error('Not in a session');
    }

    return this.collaborationService.getPresence(client.sessionId);
  }

  @SubscribeMessage('get_participants')
  async handleGetParticipants(
    @ConnectedSocket() client: AuthenticatedSocket,
  ): Promise<any[]> {
    if (!client.userId || !client.sessionId) {
      throw new Error('Not in a session');
    }

    return this.collaborationService.getParticipants(client.sessionId);
  }

  @SubscribeMessage('create_snapshot')
  async handleCreateSnapshot(
    @ConnectedSocket() client: AuthenticatedSocket,
  ): Promise<any> {
    if (!client.userId || !client.sessionId) {
      throw new Error('Not in a session');
    }

    return this.collaborationService.createSnapshot(client.sessionId, client.userId);
  }

  private broadcastToSession(
    sessionId: string,
    event: string,
    data: any,
    excludeUserId?: string,
  ): void {
    this.server.to(`session:${sessionId}`).emit(event, data);
  }

  private sendToUser(userId: string, event: string, data: any): void {
    for (const [socketId, socket] of this.authenticatedSockets) {
      if (socket.userId === userId) {
        socket.emit(event, data);
      }
    }
  }

  private disconnectSession(sessionId: string): void {
    this.server.in(`session:${sessionId}`).socketsLeave(`session:${sessionId}`);
    this.server.to(`session:${sessionId}`).emit('force_disconnect', { sessionId });
  }

  // Helper method to send to specific socket
  sendToSocket(socketId: string, event: string, data: any): void {
    const socket = this.authenticatedSockets.get(socketId);
    if (socket) {
      socket.emit(event, data);
    }
  }

  // Get connected users in a session
  getSessionParticipants(sessionId: string): AuthenticatedSocket[] {
    const participants: AuthenticatedSocket[] = [];
    for (const socket of this.authenticatedSockets.values()) {
      if (socket.sessionId === sessionId) {
        participants.push(socket);
      }
    }
    return participants;
  }

  // Check if user is in session
  isUserInSession(userId: string, sessionId: string): boolean {
    for (const socket of this.authenticatedSockets.values()) {
      if (socket.userId === userId && socket.sessionId === sessionId) {
        return true;
      }
    }
    return false;
  }
}