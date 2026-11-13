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
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { PageDto } from '../stock-control/dto';
import { InboundService } from './inbound.service';
import {
  CancelInboundDto,
  CreateInboundDto,
  InboundQueryDto,
  ItemQueryDto,
  ReceiveInboundDto,
  SourceQueryDto,
  UpdateInboundDto,
} from './dto';
const READ = [
  Role.OWNER,
  Role.SUPER_ADMIN,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];
const WRITE = [
  Role.OWNER,
  Role.SUPER_ADMIN,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];
@Controller('api/v1/private/inbound')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...READ)
export class InboundController {
  constructor(private readonly inbound: InboundService) {}
  @Get('warehouses') warehouses(@Req() req: any) {
    return this.inbound.warehouses(req.user);
  }
  @Get('items') items(@Req() req: any, @Query() q: ItemQueryDto) {
    return this.inbound.items(req.user, q);
  }
  @Get('items/:id') item(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.inbound.itemReference(req.user, id);
  }
  @Get('purchase-orders') @Roles(...WRITE) orders(
    @Req() req: any,
    @Query() q: SourceQueryDto,
  ) {
    return this.inbound.purchaseOrders(req.user, q);
  }
  @Get('purchase-orders/:id/lines') @Roles(...WRITE) lines(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.inbound.orderLines(req.user, id);
  }
  @Get('summary') summary(@Req() req: any) {
    return this.inbound.summary(req.user);
  }
  @Get('plans') list(@Req() req: any, @Query() q: InboundQueryDto) {
    return this.inbound.list(req.user, q);
  }
  @Post('plans') @Roles(...WRITE) create(
    @Req() req: any,
    @Body() dto: CreateInboundDto,
  ) {
    return this.inbound.create(req.user, dto);
  }
  @Get('plans/:id') detail(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.inbound.detail(req.user, id);
  }
  @Patch('plans/:id') @Roles(...WRITE) update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInboundDto,
  ) {
    return this.inbound.update(req.user, id, dto);
  }
  @Post('plans/:id/receive') @Roles(...WRITE) receive(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReceiveInboundDto,
  ) {
    return this.inbound.receive(req.user, id, dto);
  }
  @Post('plans/:id/cancel') @Roles(...WRITE) cancel(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelInboundDto,
  ) {
    return this.inbound.cancel(req.user, id, dto);
  }
  @Post('plans/:id/quality-task') @Roles(...WRITE) quality(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.inbound.qualityTask(req.user, id);
  }
  @Get('plans/:id/receipts') receipts(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PageDto,
  ) {
    return this.inbound.receipts(req.user, id, q.page);
  }
  @Get('plans/:id/events') events(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PageDto,
  ) {
    return this.inbound.events(req.user, id, q.page);
  }
}
