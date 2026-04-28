import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IamController } from './iam.controller.js';
import { IamService } from './iam.service.js';
import { User } from './entities/user.entity.js';
import { Organization } from './entities/organization.entity.js';
import { Team } from './entities/team.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Organization, Team]),
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'indnetglobal-dev-secret-change-me',
      signOptions: { expiresIn: '1h' },
    }),
  ],
  controllers: [IamController],
  providers: [IamService],
  exports: [IamService, TypeOrmModule, JwtModule],
})
export class IamModule {}
