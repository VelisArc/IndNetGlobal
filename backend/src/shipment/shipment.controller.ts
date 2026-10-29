import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ShipmentService } from './shipment.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { Public } from '../auth/decorators/public.decorator';
import { parseBoundedInt, optionalDate } from '../utils/validation.util';

@Controller('api/v1')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ShipmentController {
  constructor(private readonly shipmentService: ShipmentService) {}

  // ============================================================
  // CRUD
  // ============================================================

  @Post('private/shipments')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async create(@Body() body: any, @Req() req: any) {
    return this.shipmentService.createShipment(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Get('private/shipments')
  async list(
    @Req() req: any,
    @Query('po_id') poId: string,
    @Query('status') status: string,
    @Query('carrier') carrier: string,
  ) {
    return this.shipmentService.getShipments(req.user.organization_id, {
      po_id: poId,
      status,
      carrier,
    });
  }

  @Get('private/shipments/:id')
  async getOne(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.shipmentService.getShipment(req.user.organization_id, id);
  }

  // ============================================================
  // Tracking
  // ============================================================

  @Public()
  @Get('public/tracking/:trackingNumber')
  async trackPublic(@Param('trackingNumber') trackingNumber: string) {
    return this.shipmentService.getPublicTracking(trackingNumber);
  }

  @Post('private/shipments/:id/status')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string; location: string; description: string },
    @Req() req: any,
  ) {
    return this.shipmentService.updateStatus(
      req.user.organization_id,
      id,
      body.status,
      body.location,
      body.description,
      req.user.id,
    );
  }

  @Get('private/shipments/:id/tracking')
  async getTracking(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.shipmentService.getTrackingHistory(
      req.user.organization_id,
      id,
    );
  }

  // ============================================================
  // Container & Freight
  // ============================================================

  @Post('private/shipments/:id/container')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createContainer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      container_type:
        | '20ft_std'
        | '40ft_std'
        | '40ft_hc'
        | '20ft_refrigerated'
        | '40ft_refrigerated';
      container_number?: string;
      seal_number?: string;
    },
    @Req() req: any,
  ) {
    return this.shipmentService.createContainer(
      req.user.organization_id,
      id,
      body,
      req.user.id,
    );
  }

  @Get('private/shipments/:id/manifest')
  async getManifest(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.shipmentService.generateManifest(req.user.organization_id, id);
  }

  @Post('private/shipments/:id/freight')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async setFreight(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.shipmentService.setFreightDetails(
      req.user.organization_id,
      id,
      body,
      req.user.id,
    );
  }

  @Post('private/shipments/:id/customs')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async setCustoms(
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      hs_code: string;
      declared_value: number;
      duty_paid: number;
      cleared_at?: string;
    },
    @Req() req: any,
  ) {
    return this.shipmentService.setCustomsInfo(req.user.organization_id, id, {
      ...body,
      cleared_at: optionalDate(body.cleared_at, 'cleared_at'),
    });
  }

  // ============================================================
  // Quotes & Rates
  // ============================================================

  @Post('private/shipments/rates')
  async getRates(
    @Body()
    body: {
      carrier?: string;
      weight_kg: number;
      volume_cbm: number;
      origin_country: string;
      destination_country: string;
      service_level?: string;
    },
  ) {
    return { rates: this.shipmentService.calculateRates(body) };
  }

  @Get('private/carriers')
  listCarriers() {
    return { carriers: this.shipmentService.listCarriers() };
  }

  @Get('private/incoterms')
  listIncoterms() {
    return { incoterms: this.shipmentService.listIncoterms() };
  }

  @Get('private/shipments/:id/expedite-quote')
  async expediteQuote(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('level') level: 'express' | 'overnight',
  ) {
    return this.shipmentService.getExpeditedShippingQuote(
      req.user.organization_id,
      id,
      level || 'express',
    );
  }

  // ============================================================
  // Returns
  // ============================================================

  @Post('private/shipments/:id/return')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async initiateReturn(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string },
    @Req() req: any,
  ) {
    return this.shipmentService.initiateReturn(
      req.user.organization_id,
      id,
      body.reason,
      req.user.id,
    );
  }

  // ============================================================
  // Analytics
  // ============================================================

  @Get('private/shipments/analytics/carrier-performance')
  async carrierPerformance(@Req() req: any, @Query('days') days: string) {
    return this.shipmentService.getCarrierPerformance(
      req.user.organization_id,
      parseBoundedInt(days, 90, 1, 3650),
    );
  }
}
