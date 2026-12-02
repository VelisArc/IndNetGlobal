import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiGatewayService } from './api-gateway.service';
import { ApiGatewayController, ApiGatewayPublicController } from './api-gateway.controller';
import { ApiRoute } from './entities/api-route.entity';
import { ApiGatewayKey } from './entities/api-gateway-key.entity';
import { ApiGatewayLog } from './entities/api-gateway-log.entity';
import { ApiVersion } from './entities/api-version.entity';
import { AuditModule } from '../audit/audit.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    AuditModule,
    IamModule,
    TypeOrmModule.forFeature([
      ApiRoute,
      ApiGatewayKey,
      ApiGatewayLog,
      ApiVersion,
    ]),
  ],
  controllers: [ApiGatewayController, ApiGatewayPublicController],
  providers: [ApiGatewayService],
  exports: [ApiGatewayService],
})
export class ApiGatewayModule {}