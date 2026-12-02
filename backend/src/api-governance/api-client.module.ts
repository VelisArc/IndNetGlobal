import { Module, Global } from '@nestjs/common';
import { ApiClientWrapperService } from './services/api-client-wrapper.service';
import { ApiDiscoveryService } from './services/api-discovery.service';

@Global()
@Module({
  providers: [ApiClientWrapperService, ApiDiscoveryService],
  exports: [ApiClientWrapperService, ApiDiscoveryService],
})
export class ApiClientModule {}