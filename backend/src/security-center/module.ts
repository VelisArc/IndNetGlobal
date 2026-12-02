import { Module, Global } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';

@Global()
@Module({
  imports: [AuditModule],
  providers: [],
  exports: [],
})
export class SecurityCenterModule {}