import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { OperationsService } from './operations.service';
import {
  BulkUpdateTasksDto,
  CommentDto,
  CreateTaskDto,
  EventQueryDto,
  ScorecardQueryDto,
  SignalDto,
  TaskQueryDto,
  UpdateTaskDto,
} from './dto';

const READ = [
  Role.OWNER,
  Role.SUPER_ADMIN,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.PRODUCT_DESIGNER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];
const WRITE = READ.filter(
  (role) => role !== Role.VIEWER && role !== Role.FINANCE_VIEWER,
);
const MANAGE = [
  Role.OWNER,
  Role.SUPER_ADMIN,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/operations')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...READ)
export class OperationsController {
  constructor(private readonly operations: OperationsService) {}
  @Get('tasks/export') async exportTasks(
    @Req() req: any,
    @Query() query: TaskQueryDto,
    @Res() res: any,
  ) {
    const result = await this.operations.exportTasksCsv(req.user, query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.setHeader('X-Export-Count', String(result.count));
    res.setHeader('X-Export-Truncated', String(result.truncated));
    return res.send(result.content);
  }
  @Post('tasks/bulk-update') @Roles(...MANAGE) bulkUpdate(
    @Req() req: any,
    @Body() dto: BulkUpdateTasksDto,
  ) {
    return this.operations.bulkUpdate(req.user, dto);
  }
  @Get('tasks') list(@Req() req: any, @Query() query: TaskQueryDto) {
    return this.operations.list(req.user, query);
  }
  @Get('summary') summary(@Req() req: any) {
    return this.operations.summary(req.user);
  }
  @Get('members') members(@Req() req: any) {
    return this.operations.members(req.user);
  }
  @Get('signals') @Roles(...MANAGE) signals(@Req() req: any) {
    return this.operations.signals(req.user);
  }
  @Get('supplier-scorecards') @Roles(...MANAGE) scorecards(
    @Req() req: any,
    @Query() query: ScorecardQueryDto,
  ) {
    return this.operations.scorecards(req.user, query.since);
  }
  @Post('signals/task') @Roles(...MANAGE) triage(
    @Req() req: any,
    @Body() dto: SignalDto,
  ) {
    return this.operations.triage(req.user, dto);
  }
  @Post('tasks') @Roles(...WRITE) create(
    @Req() req: any,
    @Body() dto: CreateTaskDto,
  ) {
    return this.operations.create(req.user, dto);
  }
  @Get('tasks/:id') detail(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.operations.detail(req.user, id);
  }
  @Patch('tasks/:id') @Roles(...WRITE) update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.operations.update(req.user, id, dto);
  }
  @Get('tasks/:id/events') events(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: EventQueryDto,
  ) {
    return this.operations.events(req.user, id, query.page);
  }
  @Post('tasks/:id/comments') @Roles(...WRITE) comment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CommentDto,
  ) {
    return this.operations.comment(req.user, id, dto.message);
  }
}
