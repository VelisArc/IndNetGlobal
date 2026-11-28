import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProcessModelEntity } from './entities/process-model.entity';

@Injectable()
export class ProcessMiningOrganizationGuard implements CanActivate {
  constructor(
    @InjectRepository(ProcessModelEntity)
    private readonly modelRepository: Repository<ProcessModelEntity>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const organizationId = request.user?.organization_id ?? request.user?.organizationId;
    if (!organizationId) throw new ForbiddenException('Missing organization context');

    const requestedOrganizationId = request.query?.organization_id ?? request.body?.organization_id;
    if (requestedOrganizationId && requestedOrganizationId !== 'current' && requestedOrganizationId !== organizationId) {
      throw new ForbiddenException('Organization mismatch');
    }

    const modelId = request.params?.modelId ?? request.params?.id;
    if (modelId) {
      const model = await this.modelRepository.findOne({ where: { id: modelId, organizationId } });
      if (!model) throw new NotFoundException('Process model not found');
    }

    return true;
  }
}
