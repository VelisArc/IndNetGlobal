import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { IamModule } from './iam/iam.module';
import { User } from './iam/entities/user.entity';
import { Organization } from './iam/entities/organization.entity';
import { Team } from './iam/entities/team.entity';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'sqlite',
      database: 'b2b-platform.sqlite',
      entities: [User, Organization, Team],
      synchronize: true, // Auto-create tables (Dev only)
    }),
    IamModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
