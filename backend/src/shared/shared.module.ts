import { Module, Global } from '@nestjs/common';
import { SeederService } from './seeder.service';
import { SchemaBootstrapService } from './schema-bootstrap.service';

@Global()
@Module({
  providers: [SeederService, SchemaBootstrapService],
  exports: [SeederService, SchemaBootstrapService],
})
export class SharedModule {}