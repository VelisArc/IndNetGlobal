import { Module, Global } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { RealtimeGateway } from './realtime.gateway';
import { appConfig } from '../config/app.config';

@Global()
@Module({
  imports: [
    JwtModule.register({
      secret: appConfig.jwtSecret,
    }),
  ],
  providers: [RealtimeGateway],
  exports: [RealtimeGateway],
})
export class RealtimeModule {}
