import { Global, Module } from '@nestjs/common';
import { JobHealthService } from './job-health.service';

@Global()
@Module({ providers: [JobHealthService], exports: [JobHealthService] })
export class JobHealthModule {}
