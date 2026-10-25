import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RealtimeGateway } from './realtime.gateway';
import { Session } from '../auth/entities/session.entity';
import { ConversationParticipant } from '../chat/entities';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([Session, ConversationParticipant]),
  ],
  providers: [RealtimeGateway],
  exports: [RealtimeGateway],
})
export class RealtimeModule {}
