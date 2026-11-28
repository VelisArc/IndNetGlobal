import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { EventStreamingService } from './event-streaming.service';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  organizationId?: string;
  subscriptions: Set<string>;
}

@WebSocketGateway({
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  },
  namespace: '/events',
  pingInterval: 10000,
  pingTimeout: 5000,
})
@Injectable()
export class EventStreamingGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EventStreamingGateway.name);
  private clientSubscriptions: Map<string, Set<string>> = new Map();

  constructor(
    private readonly jwtService: JwtService,
    private readonly eventStreaming: EventStreamingService,
  ) {}

  async onModuleInit() {
    this.logger.log('Event Streaming WebSocket initialized');
  }

  async handleConnection(client: AuthenticatedSocket) {
    try {
      const token = client.handshake.auth.token || client.handshake.headers.authorization?.split(' ')[1];

      if (!token) {
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify(token);
      client.userId = payload.sub;
      client.organizationId = payload.organization_id;
      client.subscriptions = new Set();

      this.clientSubscriptions.set(client.id, new Set());

      client.emit('connected', {
        socketId: client.id,
        userId: client.userId,
        message: 'Connected to Event Streaming',
      });

      this.logger.log(`Event WS client connected: ${client.id} (user: ${client.userId})`);
    } catch (error) {
      client.disconnect();
    }
  }

  async handleDisconnect(client: AuthenticatedSocket) {
    this.clientSubscriptions.delete(client.id);
    this.logger.log(`Event WS client disconnected: ${client.id}`);
  }

  @SubscribeMessage('subscribe')
  async handleSubscribe(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { topic: string; subscriptionId?: string }
  ) {
    client.subscriptions.add(data.topic);
    client.join(`topic:${data.topic}`);

    if (data.subscriptionId) {
      client.join(`sub:${data.subscriptionId}`);
    }

    client.emit('subscribed', { topic: data.topic });
    return { success: true, topic: data.topic };
  }

  @SubscribeMessage('unsubscribe')
  async handleUnsubscribe(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { topic: string }
  ) {
    client.subscriptions.delete(data.topic);
    client.leave(`topic:${data.topic}`);

    client.emit('unsubscribed', { topic: data.topic });
    return { success: true, topic: data.topic };
  }

  @SubscribeMessage('publish')
  async handlePublish(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: {
      topic: string;
      key?: string;
      payload: any;
      headers?: Record<string, string>;
      correlationId?: string;
    }
  ) {
    const message = await this.eventStreaming.publishEvent({
      organizationId: client.organizationId!,
      topic: data.topic,
      key: data.key,
      payload: data.payload,
      headers: data.headers,
      correlationId: data.correlationId,
    });

    return { success: true, messageId: message.id };
  }

  @SubscribeMessage('get_metrics')
  async handleGetMetrics(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { topic?: string; subscriptionId?: string; from: string; to: string }
  ) {
    if (data.topic) {
      const topic = await this.eventStreaming.getTopic(data.topic, client.organizationId!);
      if (topic) {
        const metrics = await this.eventStreaming.getTopicMetrics(
          topic.id,
          new Date(data.from),
          new Date(data.to)
        );
        return { metrics };
      }
    }

    if (data.subscriptionId) {
      const metrics = await this.eventStreaming.getSubscriptionMetrics(
        data.subscriptionId,
        new Date(data.from),
        new Date(data.to)
      );
      return { metrics };
    }

    return { error: 'topic or subscriptionId required' };
  }

  @SubscribeMessage('ping')
  handlePing() {
    return { pong: true, timestamp: Date.now() };
  }

  // Broadcast methods for real-time updates
  async broadcastEvent(topic: string, event: any) {
    this.server.to(`topic:${topic}`).emit('event', event);
  }

  async broadcastMetrics(topic: string, metrics: any) {
    this.server.to(`topic:${topic}`).emit('metrics', metrics);
  }

  async broadcastDeadLetter(dlqEntry: any) {
    this.server.emit('dead_letter', dlqEntry);
  }

  async broadcastSubscriptionStatus(subscriptionId: string, status: any) {
    this.server.to(`sub:${subscriptionId}`).emit('subscription:status', status);
  }

  getConnectedClients(): number {
    return this.server.sockets.sockets.size;
  }
}
