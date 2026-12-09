import { Module } from '@nestjs/common';
import { GraphQLModule as NestGraphQLModule, Query, Resolver } from '@nestjs/graphql';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';

import { AiAgentMarketplaceModule } from '../ai-agent-marketplace/ai-agent-marketplace.module';
import { AIAgentSwarmModule } from '../ai-agent-swarm/ai-agent-swarm.module';
import { AdvancedAnalyticsDashboardModule } from '../advanced-analytics-dashboard/advanced-analytics-dashboard.module';
import { QuantumOptimizationModule } from '../quantum-optimization/quantum-optimization.module';
import { CrossModuleIntelligenceModule } from '../cross-module-intelligence/cross-module-intelligence.module';
import { AuthModule } from '../auth/auth.module';

@Resolver()
export class GraphqlRootResolver {
  @Query(() => String, { name: 'health' })
  health(): string {
    return 'ok';
  }
}

@Module({
  imports: [
    NestGraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: true,
      sortSchema: true,
      playground: true,
      introspection: true,
      context: ({ req, res }: { req: unknown; res: unknown }) => ({ req, res }),
      formatError: (error) => ({
        message: error.message,
        code: error.extensions?.code || 'INTERNAL_SERVER_ERROR',
        path: error.path,
        locations: error.locations,
      }),
      plugins: [],
    }),
    AiAgentMarketplaceModule,
    AIAgentSwarmModule,
    AdvancedAnalyticsDashboardModule,
    QuantumOptimizationModule,
    CrossModuleIntelligenceModule,
    AuthModule,
  ],
  providers: [GraphqlRootResolver],
})
export class GraphQLModule {}
