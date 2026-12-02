import { Module, Global } from '@nestjs/common';
import { EncryptionService } from './crypto.util';

@Global()
@Module({
  providers: [EncryptionService],
  exports: [EncryptionService],
})
export class UtilsModule {}
