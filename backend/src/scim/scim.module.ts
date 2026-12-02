import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScimController } from './scim.controller';
import { ScimService } from './services/scim.service';
import { ScimUser } from './entities/scim-user.entity';
import { ScimGroup } from './entities/scim-group.entity';
import { AuditModule } from '../audit/audit.module';
import { ActivityModule } from '../activity/activity.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([ScimUser, ScimGroup]),
    AuditModule,
    ActivityModule,
  ],
  controllers: [ScimController],
  providers: [ScimService],
  exports: [ScimService],
})
export class ScimModule {}
