import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RealtimeGateway } from './realtime.gateway';
import { Session } from '../auth/entities/session.entity';
import { ConversationParticipant } from '../chat/entities';
import { User } from '../iam/entities/user.entity';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([Session, ConversationParticipant, User])],
  providers: [RealtimeGateway],
  exports: [RealtimeGateway],
})
export class RealtimeModule {}
