import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { GraphQLGatewayService } from './graphql-gateway.service';
import { GraphQLGatewayController } from './graphql-gateway.controller';
import { SchemaRegistryService } from './schema-registry.service';
import { FederationService } from './federation.service';
import { SubgraphManagerService } from './subgraph-manager.service';
import { GraphQLGatewayGateway } from './graphql-gateway.gateway';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { PlatformFlagsModule } from '../platform-flags/platform-flags.module';
import { Subgraph } from './entities/subgraph.entity';
import { SubgraphMetric } from './entities/subgraph-metric.entity';
import { SchemaVersion } from './entities/schema-version.entity';
import { SchemaChange } from './entities/schema-change.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Subgraph,
      SubgraphMetric,
      SchemaVersion,
      SchemaChange,
    ]),
    ConfigModule,
    AuthModule,
    IamModule,
    PlatformFlagsModule,
  ],
  controllers: [GraphQLGatewayController],
  providers: [
    GraphQLGatewayService,
    SchemaRegistryService,
    FederationService,
    SubgraphManagerService,
    GraphQLGatewayGateway,
  ],
  exports: [
    GraphQLGatewayService,
    SchemaRegistryService,
    FederationService,
    SubgraphManagerService,
  ],
})
export class GraphQLGatewayModule {}