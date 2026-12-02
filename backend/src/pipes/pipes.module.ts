import { Module, Global } from '@nestjs/common';
import { TrimStringsPipe } from './trim-strings.pipe';
import { ParseUuidPipe } from './parse-uuid.pipe';

@Global()
@Module({
  providers: [TrimStringsPipe, ParseUuidPipe],
  exports: [TrimStringsPipe, ParseUuidPipe],
})
export class PipesModule {}