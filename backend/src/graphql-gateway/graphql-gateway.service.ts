import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ApolloGateway, RemoteGraphQLDataSource } from '@apollo/gateway';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware, type ExpressContextFunctionArgument } from '@as-integrations/express5';
import { GraphQLObjectType, GraphQLSchema, GraphQLString, printSchema } from 'graphql';
import type { RequestHandler } from 'express';
import { SubgraphConfig, SubgraphHealth, GatewayMetrics, GraphQLOperation } from './interfaces';
import { SchemaRegistryService } from './schema-registry.service';
import { FederationService } from './federation.service';
import { SubgraphManagerService } from './subgraph-manager.service';

@Injectable()
export class GraphQLGatewayService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GraphQLGatewayService.name);
  private gateway?: ApolloGateway;
  private server?: ApolloServer;
  private subgraphs: Map<string, SubgraphConfig> = new Map();
  private healthCheckInterval: NodeJS.Timeout;
  private metrics: GatewayMetrics = {
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    averageLatencyMs: 0,
    subgraphLatencies: new Map(),
    errorRates: new Map(),
    requestsPerMinute: 0,
    cacheHitRate: 0,
  };
  private readonly requestTimestamps: number[] = [];

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly schemaRegistry: SchemaRegistryService,
    private readonly federationService: FederationService,
    private readonly subgraphManager: SubgraphManagerService,
  ) {}

  async onModuleInit() {
    await this.initializeGateway();
    this.startHealthChecks();
    this.logger.log('GraphQL Gateway initialized with Apollo Federation');
  }

  async onModuleDestroy() {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }
    await this.server?.stop();
    this.logger.log('GraphQL Gateway stopped');
  }

  private async initializeGateway() {
    const subgraphs = await this.subgraphManager.getActiveSubgraphs();
    this.subgraphs = new Map(subgraphs.map((subgraph: SubgraphConfig) => [subgraph.name, subgraph]));

    if (subgraphs.length === 0) {
      const schema = new GraphQLSchema({
        query: new GraphQLObjectType({
          name: 'Query',
          fields: {
            _gatewayStatus: {
              type: GraphQLString,
              resolve: () => 'No subgraphs are registered',
            },
          },
        }),
      });
      this.gateway = undefined;
      this.server = new ApolloServer({ schema });
      await this.server.start();
      return;
    }

    this.gateway = new ApolloGateway({
      supergraphSdl: await this.federationService.composeSupergraph(subgraphs),
      buildService: ({ url }) => new AuthenticatedDataSource({ url }),
    });

    this.server = new ApolloServer({
      gateway: this.gateway,
      introspection: this.configService.get('NODE_ENV') !== 'production',
      csrfPrevention: true,
      cache: 'bounded',
    });

    await this.server.start();
  }

  private startHealthChecks() {
    this.healthCheckInterval = setInterval(async () => {
      await this.checkSubgraphHealth();
    }, 30000); // Every 30 seconds
  }

  async checkSubgraphHealth(): Promise<SubgraphHealth[]> {
    const results: SubgraphHealth[] = [];

    for (const [name, config] of this.subgraphs) {
      const start = Date.now();
      try {
        const response = await fetch(`${config.url}/health`, {
          method: 'GET',
          signal: AbortSignal.timeout(Math.min(config.timeout || 5000, 5000)),
        });
        const latency = Date.now() - start;

        results.push({
          name,
          status: response.ok ? 'healthy' : 'degraded',
          latency,
          lastCheck: new Date(),
          details: await response.json().catch(() => ({})),
        });
      } catch (error) {
        results.push({
          name,
          status: 'unhealthy',
          latency: Date.now() - start,
          lastCheck: new Date(),
          error: error.message,
        });
      }
    }

    // Update metrics
    for (const health of results) {
      this.metrics.subgraphLatencies.set(health.name, health.latency);
    }

    this.eventEmitter.emit('gateway.health.checked', { results });
    return results;
  }

  getGateway(): ApolloGateway | undefined {
    return this.gateway;
  }

  getServer() {
    return this.server;
  }

  getGatewaySchemaSDL(): string {
    return this.gateway?.schema ? printSchema(this.gateway.schema) : '';
  }

  getMiddleware(): RequestHandler {
    if (!this.server) {
      throw new Error('GraphQL Gateway is not initialized');
    }

    return expressMiddleware(this.server, {
      context: async ({ req, res }: ExpressContextFunctionArgument) => ({
        req,
        res,
        user: (req as any).user,
        organization: (req as any).organization,
      }),
    });
  }

  async executeOperation(operation: GraphQLOperation): Promise<any> {
    if (!this.server) throw new Error('GraphQL Gateway is not initialized');
    const start = Date.now();
    this.metrics.totalRequests++;

    try {
      const result = await this.server.executeOperation({
        query: operation.query,
        variables: operation.variables,
        operationName: operation.operationName,
      }, {
        contextValue: operation.context || {},
      });

      const latency = Date.now() - start;
      const hasErrors = result.body.kind === 'single' && Boolean(result.body.singleResult.errors?.length);
      this.updateMetrics(latency, !hasErrors);

      return result;
    } catch (error) {
      const latency = Date.now() - start;
      this.updateMetrics(latency, false);
      throw error;
    }
  }

  private updateMetrics(latency: number, success: boolean) {
    const now = Date.now();
    this.requestTimestamps.push(now);
    while (this.requestTimestamps.length && this.requestTimestamps[0] < now - 60_000) {
      this.requestTimestamps.shift();
    }
    this.metrics.requestsPerMinute = this.requestTimestamps.length;
    this.metrics.averageLatencyMs =
      (this.metrics.averageLatencyMs * (this.metrics.totalRequests - 1) + latency) / this.metrics.totalRequests;

    if (success) {
      this.metrics.successfulRequests++;
    } else {
      this.metrics.failedRequests++;
    }
  }

  getMetrics(): GatewayMetrics {
    return { ...this.metrics };
  }

  async addSubgraph(config: SubgraphConfig): Promise<void> {
    await this.subgraphManager.registerSubgraph(config);
    await this.refreshGateway();
  }

  async removeSubgraph(name: string): Promise<void> {
    await this.subgraphManager.unregisterSubgraph(name);
    await this.refreshGateway();
  }

  async updateSubgraph(config: SubgraphConfig): Promise<void> {
    const updated = await this.subgraphManager.updateSubgraph(config.name, config);
    if (!updated) await this.subgraphManager.registerSubgraph(config);
    await this.refreshGateway();
  }

  async refreshGateway() {
    const previousServer = this.server;
    if (previousServer) await previousServer.stop();
    this.server = undefined;
    this.gateway = undefined;
    await this.initializeGateway();
    const subgraphCount = this.subgraphs.size;
    this.logger.log(`Gateway refreshed with ${subgraphCount} subgraphs`);
    this.eventEmitter.emit('gateway.refreshed', { subgraphCount });
  }

  getSubgraphs(): SubgraphConfig[] {
    return Array.from(this.subgraphs.values());
  }
}

class AuthenticatedDataSource extends RemoteGraphQLDataSource {
  async willSendRequest({ request, context }: any) {
    const headers = context?.req?.headers || {};
    const authorization = headers.authorization || context?.authorization;
    const organizationId = headers['x-org-id'] || context?.organizationId;
    const apiKey = headers['x-api-key'] || context?.apiKey;
    if (authorization) {
      request.http.headers.set('authorization', authorization);
    }
    if (organizationId) {
      request.http.headers.set('x-org-id', organizationId);
    }
    if (apiKey) {
      request.http.headers.set('x-api-key', apiKey);
    }

    // Add tracing headers
    request.http.headers.set('x-request-id', headers['x-request-id'] || crypto.randomUUID());
    request.http.headers.set('x-gateway', 'indnetglobal-graphql-gateway');
  }

  async didReceiveResponse({ response, context }: any) {
    // Log slow responses
    const latency = context?.response?.latency;
    if (latency && latency > 1000) {
      console.warn(`Slow GraphQL response: ${latency}ms`);
    }
    return response;
  }
}
