import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityEvent } from './entities/activity-event.entity';
import { ActivityService } from './activity.service';
import { ActivityInterceptor } from './activity.interceptor';
import { ActivityController } from './activity.controller';
import { ActivityAdminController } from './activity-admin.controller';
import { Organization } from '../iam/entities/organization.entity';
import { AuthModule } from '../auth/auth.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([ActivityEvent, Organization]),
    AuthModule,
  ],
  controllers: [ActivityController, ActivityAdminController],
  providers: [ActivityService, ActivityInterceptor],
  exports: [ActivityService, ActivityInterceptor],
})
export class ActivityModule {}
