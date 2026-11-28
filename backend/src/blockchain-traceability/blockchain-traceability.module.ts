import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BlockchainTraceabilityController } from './blockchain-traceability.controller';
import { BlockchainTraceabilityService } from './blockchain-traceability.service';
import { SmartContractService } from './services/smart-contract.service';
import { TokenService } from './services/token.service';
import { OracleService } from './services/oracle.service';
import { TraceEntity } from './entities/trace.entity';
import { SmartContractEntity } from './entities/smart-contract.entity';
import { TokenEntity } from './entities/token.entity';
import { OracleEntity } from './entities/oracle.entity';
import { VerificationEntity } from './entities/verification.entity';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      TraceEntity,
      SmartContractEntity,
      TokenEntity,
      OracleEntity,
      VerificationEntity,
    ]),
  ],
  controllers: [BlockchainTraceabilityController],
  providers: [
    BlockchainTraceabilityService,
    SmartContractService,
    TokenService,
    OracleService,
  ],
  exports: [
    BlockchainTraceabilityService,
    SmartContractService,
    TokenService,
    OracleService,
  ],
})
export class BlockchainTraceabilityModule {}