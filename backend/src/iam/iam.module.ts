import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IamService } from './iam.service';
import { User } from './entities/user.entity';
import { Organization } from './entities/organization.entity';
import { Team } from './entities/team.entity';

@Module({
  imports: [TypeOrmModule.forFeature([User, Organization, Team])],
  providers: [IamService],
  exports: [IamService],
})
export class IamModule {}
