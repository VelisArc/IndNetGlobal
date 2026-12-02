import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { TreasuryPaymentFactoryService } from './treasury-payment-factory.service';
import {
  CreateBankProfileDto,
  UpdateBankProfileDto,
  CreatePaymentDto,
  ConfirmPaymentDto,
  RejectPaymentDto,
  CreatePaymentMandateDto,
  UpdatePaymentMandateDto,
  CreatePaymentRunDto,
  ApproveRunDto,
  ReleaseRunDto,
  ExecuteRunDto,
  CancelRunDto,
  GenerateFileDto,
  TransmitFileDto,
  AcknowledgeFileDto,
  ListQueryDto,
} from './dto';

@ApiTags('treasury-payment-factory')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/treasury-payment-factory')
export class TreasuryPaymentFactoryController {
  constructor(private readonly treasury: TreasuryPaymentFactoryService) {}

  /* ========================= Mandates ========================= */

  @Get('mandates')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List payment mandates' })
  listMandates(@CurrentUser() user: any, @Query() filters: ListQueryDto) {
    return this.treasury.listMandates(user.organization_id, filters);
  }

  @Post('mandates')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a payment mandate' })
  createMandate(@CurrentUser() user: any, @Body() dto: CreatePaymentMandateDto) {
    return this.treasury.createMandate(user.sub, user.organization_id, dto);
  }

  @Get('mandates/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a payment mandate' })
  getMandate(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.treasury.getMandate(user.organization_id, id);
  }

  @Post('mandates/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a payment mandate' })
  updateMandate(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePaymentMandateDto,
  ) {
    return this.treasury.updateMandate(user.sub, user.organization_id, id, dto);
  }

  @Delete('mandates/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a payment mandate' })
  deleteMandate(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.treasury.deleteMandate(user.sub, user.organization_id, id);
  }

  /* ========================= Bank Profiles ========================= */

  @Get('bank-profiles')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List bank connectivity profiles' })
  listBankProfiles(@CurrentUser() user: any, @Query() filters: ListQueryDto) {
    return this.treasury.listBankProfiles(user.organization_id, filters);
  }

  @Post('bank-profiles')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a bank profile' })
  createBankProfile(@CurrentUser() user: any, @Body() dto: CreateBankProfileDto) {
    return this.treasury.createBankProfile(user.sub, user.organization_id, dto);
  }

  @Get('bank-profiles/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a bank profile' })
  getBankProfile(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.treasury.getBankProfile(user.organization_id, id);
  }

  @Post('bank-profiles/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Update a bank profile' })
  updateBankProfile(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBankProfileDto,
  ) {
    return this.treasury.updateBankProfile(user.sub, user.organization_id, id, dto);
  }

  @Delete('bank-profiles/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a bank profile' })
  deleteBankProfile(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.treasury.deleteBankProfile(user.sub, user.organization_id, id);
  }

  /* ========================= Payment Runs ========================= */

  @Get('runs')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List payment runs' })
  listRuns(@CurrentUser() user: any, @Query() filters: ListQueryDto) {
    return this.treasury.listRuns(user.organization_id, filters);
  }

  @Post('runs')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a payment run' })
  createRun(@CurrentUser() user: any, @Body() dto: CreatePaymentRunDto) {
    return this.treasury.createRun(user.sub, user.organization_id, dto);
  }

  @Get('runs/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a payment run' })
  getRun(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.treasury.getRun(user.organization_id, id);
  }

  @Post('runs/:id/payments')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Add a payment to a run' })
  addPaymentToRun(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePaymentDto,
  ) {
    return this.treasury.addPaymentToRun(user.sub, user.organization_id, id, dto);
  }

  @Delete('runs/:runId/payments/:paymentId')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Remove a payment from a run' })
  removePaymentFromRun(
    @CurrentUser() user: any,
    @Param('runId', ParseUUIDPipe) runId: string,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
  ) {
    return this.treasury.removePaymentFromRun(user.sub, user.organization_id, runId, paymentId);
  }

  @Post('runs/:id/submit-for-approval')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Submit a run for approval' })
  submitForApproval(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.treasury.approveRun(user.sub, user.organization_id, id, {});
  }

  @Post('runs/:id/approve')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Approve a payment run' })
  approveRun(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ApproveRunDto) {
    return this.treasury.approveRun(user.sub, user.organization_id, id, dto);
  }

  @Post('runs/:id/reject')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Reject a payment run' })
  rejectRun(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
  ) {
    return this.treasury.rejectRun(user.sub, user.organization_id, id, body.reason || 'rejected');
  }

  @Post('runs/:id/release')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Release an approved run for execution' })
  releaseRun(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReleaseRunDto) {
    return this.treasury.releaseRun(user.sub, user.organization_id, id, dto);
  }

  @Post('runs/:id/execute')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Execute a released run' })
  executeRun(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ExecuteRunDto) {
    return this.treasury.executeRun(user.sub, user.organization_id, id, dto);
  }

  @Post('runs/:id/complete')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Mark an executed run as completed' })
  completeRun(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.treasury.completeRun(user.sub, user.organization_id, id);
  }

  @Post('runs/:id/cancel')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Cancel a payment run' })
  cancelRun(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelRunDto) {
    return this.treasury.cancelRun(user.sub, user.organization_id, id, dto);
  }

  /* ========================= Payments ========================= */

  @Get('payments')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List payments' })
  listPayments(@CurrentUser() user: any, @Query() filters: ListQueryDto) {
    return this.treasury.listPayments(user.organization_id, filters);
  }

  @Get('payments/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a payment' })
  getPayment(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.treasury.getPayment(user.organization_id, id);
  }

  @Post('payments')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a standalone payment' })
  createPayment(@CurrentUser() user: any, @Body() dto: CreatePaymentDto) {
    return this.treasury.createPayment(user.sub, user.organization_id, dto);
  }

  @Post('payments/:id/submit-for-approval')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Submit a payment for approval' })
  submitPaymentForApproval(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.treasury.submitPaymentForApproval(user.sub, user.organization_id, id);
  }

  @Post('payments/:id/approve')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Approve a payment' })
  approvePayment(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.treasury.approvePayment(user.sub, user.organization_id, id);
  }

  @Post('payments/:id/confirm')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Confirm an executed payment' })
  confirmPayment(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConfirmPaymentDto) {
    return this.treasury.confirmPayment(user.sub, user.organization_id, id, dto);
  }

  @Post('payments/:id/reject')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Reject a payment' })
  rejectPayment(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectPaymentDto) {
    return this.treasury.rejectPayment(user.sub, user.organization_id, id, dto);
  }

  @Delete('payments/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a payment' })
  deletePayment(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.treasury.deletePayment(user.sub, user.organization_id, id);
  }

  /* ========================= Payment Files ========================= */

  @Get('files')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List payment files' })
  listFiles(@CurrentUser() user: any, @Query() filters: ListQueryDto) {
    return this.treasury.listFiles(user.organization_id, filters);
  }

  @Post('runs/:runId/files')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Generate an ISO 20022 pain.001 file for a run' })
  generateFile(
    @CurrentUser() user: any,
    @Param('runId', ParseUUIDPipe) runId: string,
    @Body() dto: GenerateFileDto,
  ) {
    return this.treasury.generateFile(user.sub, user.organization_id, runId, dto);
  }

  @Post('files/:id/transmit')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Transmit a generated payment file' })
  transmitFile(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TransmitFileDto) {
    return this.treasury.transmitFile(user.sub, user.organization_id, id, dto);
  }

  @Post('files/:id/acknowledge')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Acknowledge a transmitted payment file' })
  acknowledgeFile(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AcknowledgeFileDto) {
    return this.treasury.acknowledgeFile(user.sub, user.organization_id, id, dto);
  }

  @Post('files/:id/reject')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Reject a payment file' })
  rejectFile(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: { reason?: string }) {
    return this.treasury.rejectFile(user.sub, user.organization_id, id, body.reason || 'rejected');
  }

  /* ========================= Dashboard & Export ========================= */

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Treasury payment dashboard' })
  getDashboard(@CurrentUser() user: any) {
    return this.treasury.getDashboard(user.organization_id);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List treasury lifecycle events' })
  listEvents(@CurrentUser() user: any, @Query() filters: { paymentId?: string; runId?: string }) {
    return this.treasury.listEvents(user.organization_id, filters);
  }

  @Get('payments/export-csv')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Export payments as CSV' })
  exportPaymentsCsv(@CurrentUser() user: any) {
    return this.treasury.exportPaymentsCsv(user.organization_id);
  }
}
