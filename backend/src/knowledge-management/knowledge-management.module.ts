import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Article } from './entities/article.entity';
import { ArticleVersion } from './entities/article-version.entity';
import { ArticleComment } from './entities/article-comment.entity';
import { ArticleAttachment } from './entities/article-attachment.entity';
import { Category } from './entities/category.entity';
import { KnowledgeManagementService } from './knowledge-management.service';
import { KnowledgeManagementController } from './knowledge-management.controller';
import { IamModule } from '../iam/iam.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DocumentModule } from '../document/document.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Article,
      ArticleVersion,
      ArticleComment,
      ArticleAttachment,
      Category,
    ]),
    IamModule,
    NotificationsModule,
    DocumentModule,
    AuditModule,
  ],
  controllers: [KnowledgeManagementController],
  providers: [KnowledgeManagementService],
  exports: [KnowledgeManagementService],
})
export class KnowledgeManagementModule {}