import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JobHealthService } from './job-health.service';
import { ScheduledJobHealth } from './job-health.entity';

@Global()
@Module({ imports: [TypeOrmModule.forFeature([ScheduledJobHealth])], providers: [JobHealthService], exports: [JobHealthService] })
export class JobHealthModule {}
