import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ProtocolAdapter, AdapterInvocation } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { UniversalProtocolAdaptersService } from './services/universal-protocol-adapters.service';
import { UniversalProtocolAdaptersController } from './controllers/universal-protocol-adapters.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProtocolAdapter,
      AdapterInvocation,
      Organization,
      User,
    ]),
  ],
  controllers: [UniversalProtocolAdaptersController],
  providers: [UniversalProtocolAdaptersService],
  exports: [UniversalProtocolAdaptersService],
})
export class UniversalProtocolAdaptersModule {}
