import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
  WsException,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DocumentService } from './document.service';
import { ParticipantRole } from './entities/collaboration-participant.entity';
import { PresenceService, PresenceUpdate } from './presence.service';
import { OperationalTransformService } from './operational-transform.service';
import { CRDTService } from './crdt.service';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  userRole?: string;
  organizationId?: string;
  sessionId?: string;
  participantId?: string;
}

@WebSocketGateway({
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  },
  namespace: '/collaboration',
  pingInterval: 10000,
  pingTimeout: 5000,
})
@Injectable()
export class CollaborationGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(CollaborationGateway.name);
  private clientSessions: Map<string, AuthenticatedSocket> = new Map();
  private sessionRooms: Map<string, Set<string>> = new Map(); // sessionId -> socketIds

  constructor(
    private readonly jwtService: JwtService,
    private readonly documentService: DocumentService,
    private readonly presenceService: PresenceService,
    private readonly otService: OperationalTransformService,
    private readonly crdtService: CRDTService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    this.setupEventListeners();
    this.logger.log('Collaboration Gateway initialized');
  }

  private setupEventListeners() {
    // Listen for presence events
    this.eventEmitter.on('presence.joined', (data) => {
      this.broadcastToSession(data.sessionId, 'participant_joined', data, data.participantId);
    });

    this.eventEmitter.on('presence.left', (data) => {
      this.broadcastToSession(data.sessionId, 'participant_left', data);
    });

    this.eventEmitter.on('presence.broadcast', (data) => {
      this.broadcastToSession(data.sessionId, 'presence_update', data.update, data.excludeParticipantId);
    });

    // Listen for operation events
    this.eventEmitter.on('operation.applied', (data) => {
      this.broadcastToSession(data.sessionId, 'operation_applied', {
        operation: data.operation,
        authorId: data.authorId,
      }, data.authorId);
    });

    // Listen for comment events
    this.eventEmitter.on('comment.created', (data) => {
      this.broadcastToSession(data.sessionId, 'comment_created', {
        threadId: data.threadId,
        commentId: data.commentId,
        authorId: data.authorId,
      });
    });

    // Listen for session events
    this.eventEmitter.on('session.created', (data) => {
      this.logger.log(`Session created: ${data.sessionId}`);
    });

    this.eventEmitter.on('session.ended', (data) => {
      this.handleSessionEnded(data.sessionId);
    });
  }

  async handleConnection(client: AuthenticatedSocket) {
    try {
      // Extract token from handshake
      const token = client.handshake.auth.token || client.handshake.headers.authorization?.split(' ')[1];

      if (!token) {
        throw new WsException('Authentication required');
      }

      // Verify JWT
      const payload = this.jwtService.verify(token);
      client.userId = payload.sub;
      client.userRole = payload.role;
      client.organizationId = payload.organization_id || payload.organizationId;

      this.clientSessions.set(client.id, client);
      this.logger.log(`Client connected: ${client.id} (user: ${client.userId})`);

      // Send connection confirmation
      client.emit('connected', {
        socketId: client.id,
        userId: client.userId,
      });
    } catch (error) {
      this.logger.error(`Connection failed: ${error.message}`);
      client.disconnect();
    }
  }

  async handleDisconnect(client: AuthenticatedSocket) {
    this.clientSessions.delete(client.id);

    // Leave any session rooms
    if (client.sessionId) {
      await this.leaveSession(client);
    }

    this.logger.log(`Client disconnected: ${client.id}`);
  }

  // ============ Session Management ============

  @SubscribeMessage('join_session')
  async handleJoinSession(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { sessionId: string; role?: string; deviceInfo?: any },
  ) {
    if (!data.sessionId) throw new WsException('Session ID required');

    const session = await this.documentService.getSession(data.sessionId);
    if (!session) throw new WsException('Session not found');

    if (!client.userId || !client.organizationId || session.organizationId !== client.organizationId) {
      throw new WsException('Session not found');
    }
    const alreadyParticipant = await this.documentService.hasParticipant(data.sessionId, client.userId);
    if (session.requireApproval && session.ownerId !== client.userId && !alreadyParticipant) {
      throw new WsException('Session access requires approval');
    }

    // Join socket room
    await client.join(`session:${data.sessionId}`);

    // Track session room
    if (!this.sessionRooms.has(data.sessionId)) {
      this.sessionRooms.set(data.sessionId, new Set());
    }
    this.sessionRooms.get(data.sessionId)!.add(client.id);

    // Update client state
    client.sessionId = data.sessionId;

    // Join presence
    const participant = await this.presenceService.joinSession(
      data.sessionId,
      client.userId!,
      `User ${client.userId}`, // Would get from user service
      '',
      '',
      session.ownerId === client.userId ? ParticipantRole.OWNER : ParticipantRole.VIEWER,
      data.deviceInfo || {
        userAgent: client.handshake.headers['user-agent'] || '',
        platform: '',
        browser: '',
        version: '',
        screenWidth: 0,
        screenHeight: 0,
        devicePixelRatio: 1,
        isMobile: false,
        isTablet: false,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        locale: 'en',
      }
    );

    client.participantId = participant.id;

    // Get current document state
    const operations = await this.documentService.getOperations(data.sessionId, 0);

    // Send session state
    client.emit('session_state', {
      session: {
        id: session.id,
        title: session.title,
        type: session.type,
        version: session.version,
        content: session.currentContent,
        syncStrategy: session.syncStrategy,
      },
      participant: {
        id: participant.id,
        userId: participant.userId,
        role: participant.role,
        status: participant.status,
      },
      operations: operations.map(op => ({
        id: op.id,
        version: op.version,
        type: op.type,
        position: op.position,
        text: op.text,
        length: op.length,
        attributes: op.attributes,
        participantId: op.participantId,
        timestamp: op.timestamp,
      })),
      presence: this.presenceService.getSessionPresence(data.sessionId),
    });

    // Notify others
    client.to(`session:${data.sessionId}`).emit('participant_joined', {
      participantId: participant.id,
      userId: client.userId,
      userName: participant.userName,
      role: participant.role,
      status: participant.status,
    });

    return { success: true, participantId: participant.id };
  }

  @SubscribeMessage('leave_session')
  async handleLeaveSession(@ConnectedSocket() client: AuthenticatedSocket) {
    if (!client.sessionId || !client.participantId) return { success: false };

    await this.leaveSession(client);
    return { success: true };
  }

  private async leaveSession(client: AuthenticatedSocket) {
    if (client.sessionId) {
      // Leave socket room
      await client.leave(`session:${client.sessionId}`);

      // Remove from session room tracking
      const room = this.sessionRooms.get(client.sessionId);
      if (room) {
        room.delete(client.id);
        if (room.size === 0) {
          this.sessionRooms.delete(client.sessionId);
        }
      }

      // Leave presence
      await this.presenceService.leaveSession(client.sessionId, client.participantId!);

      // Notify others
      client.to(`session:${client.sessionId}`).emit('participant_left', {
        participantId: client.participantId,
        userId: client.userId,
      });

      client.sessionId = undefined;
      client.participantId = undefined;
    }
  }

  // ============ Document Operations ============

  @SubscribeMessage('operation')
  async handleOperation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: {
      type: string;
      position: number;
      length?: number;
      text?: string;
      attributes?: Record<string, any>;
      format?: any;
      version: number;
      baseVersion?: number;
    },
  ) {
    if (!client.sessionId || !client.participantId) {
      throw new WsException('Not in a session');
    }

    try {
      const operation = await this.documentService.applyOperation({
        sessionId: client.sessionId,
        participantId: client.participantId,
        type: data.type as any,
        position: data.position,
        length: data.length,
        text: data.text,
        attributes: data.attributes,
        format: data.format,
        version: data.version,
        baseVersion: data.baseVersion,
      });

      // Acknowledge to sender
      client.emit('operation_ack', {
        operationId: operation.id,
        version: operation.version,
        timestamp: operation.timestamp,
      });

      // Broadcast to others is handled by event emitter
      return { success: true, operationId: operation.id };
    } catch (error) {
      client.emit('operation_error', { error: error.message });
      throw new WsException(error.message);
    }
  }

  @SubscribeMessage('get_operations')
  async handleGetOperations(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { fromVersion: number; toVersion?: number },
  ) {
    if (!client.sessionId) throw new WsException('Not in a session');

    const operations = await this.documentService.getOperations(
      client.sessionId,
      data.fromVersion,
      data.toVersion,
    );

    return { operations };
  }

  // ============ Presence Updates ============

  @SubscribeMessage('cursor_update')
  async handleCursorUpdate(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: {
      position: number;
      line?: number;
      column?: number;
      x?: number;
      y?: number;
      color: string;
      label: string;
      visible: boolean;
    },
  ) {
    if (!client.sessionId || !client.participantId) return;

    await this.presenceService.updateCursor(client.sessionId, client.participantId, data);
  }

  @SubscribeMessage('selection_update')
  async handleSelectionUpdate(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: {
      start: number;
      end: number;
      startLine?: number;
      startColumn?: number;
      endLine?: number;
      endColumn?: number;
      color: string;
      label: string;
      visible: boolean;
    },
  ) {
    if (!client.sessionId || !client.participantId) return;

    await this.presenceService.updateSelection(client.sessionId, client.participantId, data);
  }

  @SubscribeMessage('viewport_update')
  async handleViewportUpdate(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: {
      scrollTop: number;
      scrollLeft: number;
      width: number;
      height: number;
      zoom: number;
      centerX?: number;
      centerY?: number;
    },
  ) {
    if (!client.sessionId || !client.participantId) return;

    await this.presenceService.updateViewport(client.sessionId, client.participantId, data);
  }

  @SubscribeMessage('status_update')
  async handleStatusUpdate(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { status: string },
  ) {
    if (!client.sessionId || !client.participantId) return;

    await this.presenceService.updatePresence(client.sessionId, client.participantId, {
      status: data.status as any,
    });
  }

  // ============ Comments ============

  @SubscribeMessage('create_comment')
  async handleCreateComment(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: {
      threadId?: string;
      type: string;
      content: string;
      richContent?: any;
      documentPosition?: number;
      documentLength?: number;
      startLine?: number;
      endLine?: number;
      selection?: any;
      mentions?: any[];
      attachments?: any[];
      parentCommentId?: string;
    },
  ) {
    if (!client.sessionId) throw new WsException('Not in a session');

    const comment = await this.documentService.createComment({
      sessionId: client.sessionId,
      threadId: data.threadId,
      authorId: client.userId!,
      authorName: `User ${client.userId}`, // Would get from user service
      authorEmail: '',
      authorAvatar: '',
      type: data.type as any,
      content: data.content,
      richContent: data.richContent,
      documentPosition: data.documentPosition,
      documentLength: data.documentLength,
      startLine: data.startLine,
      endLine: data.endLine,
      selection: data.selection,
      mentions: data.mentions,
      attachments: data.attachments,
      parentCommentId: data.parentCommentId,
    });

    return { success: true, commentId: comment.id, threadId: comment.threadId };
  }

  @SubscribeMessage('create_thread')
  async handleCreateThread(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: {
      title: string;
      documentPosition?: number;
      documentLength?: number;
      startLine?: number;
      endLine?: number;
      selection?: any;
      assigneeId?: string;
      priority?: string;
      labels?: string[];
    },
  ) {
    if (!client.sessionId) throw new WsException('Not in a session');

    const thread = await this.documentService.createThread({
      sessionId: client.sessionId,
      title: data.title,
      documentPosition: data.documentPosition,
      documentLength: data.documentLength,
      startLine: data.startLine,
      endLine: data.endLine,
      selection: data.selection,
      assigneeId: data.assigneeId,
      priority: data.priority as any,
      labels: data.labels,
    });

    return { success: true, threadId: thread.id };
  }

  @SubscribeMessage('get_threads')
  async handleGetThreads(@ConnectedSocket() client: AuthenticatedSocket) {
    if (!client.sessionId) throw new WsException('Not in a session');

    const threads = await this.documentService.getSessionThreads(client.sessionId);
    return { threads };
  }

  @SubscribeMessage('resolve_thread')
  async handleResolveThread(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { threadId: string; note?: string },
  ) {
    if (!client.sessionId) throw new WsException('Not in a session');

    await this.documentService.resolveThread(data.threadId, client.userId!, data.note);
    return { success: true };
  }

  // ============ Session Control ============

  @SubscribeMessage('end_session')
  async handleEndSession(@ConnectedSocket() client: AuthenticatedSocket) {
    if (!client.sessionId) throw new WsException('Not in a session');

    const session = await this.documentService.getSession(client.sessionId);
    if (!session) throw new WsException('Session not found');

    // Check if user is owner or has admin permission
    if (session.ownerId !== client.userId) {
      throw new WsException('Insufficient permissions');
    }

    await this.documentService.endSession(client.sessionId);
    return { success: true };
  }

  // ============ Utility ============

  @SubscribeMessage('ping')
  handlePing() {
    return { pong: true, timestamp: Date.now() };
  }

  @SubscribeMessage('sync_request')
  async handleSyncRequest(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { fromVersion: number },
  ) {
    if (!client.sessionId) throw new WsException('Not in a session');

    const operations = await this.documentService.getOperations(client.sessionId, data.fromVersion);
    return { operations };
  }

  // ============ Broadcasting ============

  private broadcastToSession(sessionId: string, event: string, data: any, excludeParticipantId?: string) {
    const room = `session:${sessionId}`;

    // Get sockets in room
    const sockets = this.server.sockets.adapter.rooms.get(room);
    if (!sockets) return;

    for (const socketId of sockets) {
      const socket = this.server.sockets.sockets.get(socketId) as AuthenticatedSocket;
      if (socket && socket.participantId !== excludeParticipantId) {
        socket.emit(event, data);
      }
    }
  }

  private async handleSessionEnded(sessionId: string) {
    // Notify all participants
    this.server.to(`session:${sessionId}`).emit('session_ended', { sessionId });

    // Clean up room
    const room = this.sessionRooms.get(sessionId);
    if (room) {
      for (const socketId of room) {
        const socket = this.server.sockets.sockets.get(socketId);
        if (socket) {
          await socket.leave(`session:${sessionId}`);
        }
      }
      this.sessionRooms.delete(sessionId);
    }
  }

  // ============ Admin Methods ============

  async broadcastToAll(event: string, data: any) {
    this.server.emit(event, data);
  }

  async broadcastToOrganization(organizationId: string, event: string, data: any) {
    // Would filter by organization
    this.server.emit(event, { organizationId, ...data });
  }

  getConnectedClients(): number {
    return this.clientSessions.size;
  }

  getSessionParticipants(sessionId: string): number {
    const room = this.sessionRooms.get(sessionId);
    return room?.size || 0;
  }
}
