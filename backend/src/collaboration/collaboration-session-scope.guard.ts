import { CanActivate, ExecutionContext, Injectable, NotFoundException } from '@nestjs/common';
import { DocumentService } from './document.service';

@Injectable()
export class CollaborationSessionScopeGuard implements CanActivate {
  constructor(private readonly documentService: DocumentService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    let sessionId =
      request.params?.id ||
      request.params?.sessionId ||
      request.body?.sessionId ||
      request.query?.sessionId;

    if (!sessionId && request.params?.threadId) {
      sessionId = await this.documentService.getSessionIdForThread(request.params.threadId);
      if (!sessionId) throw new NotFoundException('Comment thread not found');
    }
    if (!sessionId && request.params?.commentId) {
      sessionId = await this.documentService.getSessionIdForComment(request.params.commentId);
      if (!sessionId) throw new NotFoundException('Comment not found');
    }

    // Routes without a session identifier are scoped by their own resource lookup.
    if (!sessionId) return true;

    const organizationId =
      request.organizationId ||
      request.user?.organization_id ||
      request.user?.organizationId;
    const belongsToOrganization = await this.documentService.sessionBelongsToOrganization(
      sessionId,
      organizationId,
    );
    if (!belongsToOrganization) throw new NotFoundException('Collaboration session not found');
    return true;
  }
}
