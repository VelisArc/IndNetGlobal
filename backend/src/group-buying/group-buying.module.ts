import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { GroupBuyingController } from './group-buying.controller';
import { GroupBuyingService } from './group-buying.service';
import { GroupPool, GroupPoolParticipant } from './entities/group-pool.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([GroupPool, GroupPoolParticipant]),
    ScheduleModule.forRoot(),
  ],
  controllers: [GroupBuyingController],
  providers: [GroupBuyingService],
  exports: [GroupBuyingService],
})
export class GroupBuyingModule {}
