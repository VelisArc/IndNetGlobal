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
import { printSchema } from 'graphql';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { GraphQLGatewayService } from './graphql-gateway.service';
import { SubgraphManagerService } from './subgraph-manager.service';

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
  namespace: '/graphql',
  pingInterval: 10000,
  pingTimeout: 5000,
})
@Injectable()
export class GraphQLGatewayGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(GraphQLGatewayGateway.name);
  private clientSubscriptions: Map<string, Set<string>> = new Map();
  private operationCounts: Map<string, number> = new Map();

  constructor(
    private readonly jwtService: JwtService,
    private readonly gatewayService: GraphQLGatewayService,
    private readonly subgraphManager: SubgraphManagerService,
  ) {}

  async onModuleInit() {
    this.logger.log('GraphQL Gateway WebSocket initialized');
  }

  async handleConnection(client: AuthenticatedSocket) {
    try {
      const token = client.handshake.auth.token || client.handshake.headers.authorization?.split(' ')[1];

      if (!token) {
        this.logger.warn(`Client ${client.id} connected without token`);
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify(token);
      client.userId = payload.sub;
      client.organizationId = payload.organization_id;
      client.subscriptions = new Set();

      this.clientSubscriptions.set(client.id, new Set());
      this.operationCounts.set(client.id, 0);

      this.logger.log(`GraphQL WS client connected: ${client.id} (user: ${client.userId})`);

      client.emit('connected', {
        socketId: client.id,
        userId: client.userId,
        message: 'Connected to GraphQL Gateway',
      });
    } catch (error) {
      this.logger.error(`GraphQL WS connection failed: ${error.message}`);
      client.disconnect();
    }
  }

  async handleDisconnect(client: AuthenticatedSocket) {
    this.clientSubscriptions.delete(client.id);
    this.operationCounts.delete(client.id);
    this.logger.log(`GraphQL WS client disconnected: ${client.id}`);
  }

  @SubscribeMessage('graphql')
  async handleGraphQLOperation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: {
      id?: string;
      query: string;
      variables?: Record<string, any>;
      operationName?: string;
      context?: Record<string, any>;
    }
  ) {
    const operationId = data.id || crypto.randomUUID();

    try {
      // Rate limiting
      const count = this.operationCounts.get(client.id) || 0;
      if (count > 100) { // 100 operations per connection
        return { id: operationId, errors: [{ message: 'Rate limit exceeded' }] };
      }
      this.operationCounts.set(client.id, count + 1);

      const result = await this.gatewayService.executeOperation({
        query: data.query,
        variables: data.variables,
        operationName: data.operationName,
        context: {
          ...data.context,
          userId: client.userId,
          organizationId: client.organizationId,
          socketId: client.id,
        },
      });

      client.emit('graphql:result', { id: operationId, ...result });
      return { id: operationId, ...result };
    } catch (error) {
      this.logger.error(`GraphQL operation failed: ${error.message}`);
      client.emit('graphql:result', {
        id: operationId,
        errors: [{ message: error.message }]
      });
      return { id: operationId, errors: [{ message: error.message }] };
    }
  }

  @SubscribeMessage('subscribe')
  async handleSubscription(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: {
      id: string;
      query: string;
      variables?: Record<string, any>;
      operationName?: string;
    }
  ) {
    // GraphQL subscriptions would be handled here
    // For now, acknowledge
    client.subscriptions.add(data.id);
    client.emit('subscription:ack', { id: data.id, status: 'subscribed' });
    return { id: data.id, status: 'subscribed' };
  }

  @SubscribeMessage('unsubscribe')
  async handleUnsubscribe(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { id: string }
  ) {
    client.subscriptions.delete(data.id);
    client.emit('subscription:ack', { id: data.id, status: 'unsubscribed' });
    return { id: data.id, status: 'unsubscribed' };
  }

  @SubscribeMessage('ping')
  handlePing(@ConnectedSocket() client: AuthenticatedSocket) {
    client.emit('pong', { timestamp: Date.now() });
  }

  @SubscribeMessage('get_schema')
  async handleGetSchema(@ConnectedSocket() client: AuthenticatedSocket) {
    const schema = this.gatewayService.getGateway()?.schema;
    const sdl = schema ? printSchema(schema) : '';
    client.emit('schema', { sdl });
  }

  // Broadcast methods for real-time updates
  async broadcastSchemaUpdate(subgraphName: string, version: number) {
    this.server.emit('schema:updated', { subgraphName, version, timestamp: new Date() });
  }

  async broadcastSubgraphHealth(health: any) {
    this.server.emit('subgraph:health', health);
  }

  async broadcastMetrics(metrics: any) {
    this.server.emit('metrics', metrics);
  }

  getConnectedClients(): number {
    return this.server.sockets.sockets.size;
  }

  getClientSubscriptions(clientId: string): string[] {
    return Array.from(this.clientSubscriptions.get(clientId) || []);
  }
}
