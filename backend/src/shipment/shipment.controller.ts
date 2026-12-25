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
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const SHIPMENT_STATUSES = [
  'pending',
  'picked_up',
  'in_transit',
  'customs',
  'out_for_delivery',
  'delivered',
  'returned',
  'lost',
] as const;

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
    @Query() query: { po_id?: string; status?: string; carrier?: string; page?: string; limit?: string; q?: string },
  ) {
    if (query.page !== undefined || query.limit !== undefined || query.q !== undefined)
      return this.shipmentService.searchShipments(req.user.organization_id, query);
    return this.shipmentService.getShipments(req.user.organization_id, {
      po_id: query.po_id,
      status: query.status,
      carrier: query.carrier,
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
    requireFields(body, ['status']);
    return this.shipmentService.updateStatus(
      req.user.organization_id,
      id,
      requireEnum(body.status, 'status', SHIPMENT_STATUSES),
      requireString(body.location, 'location', { max: 300 }),
      requireString(body.description, 'description', { max: 2000 }),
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
    requireFields(body, ['incoterm', 'bl_number']);
    return this.shipmentService.setFreightDetails(
      req.user.organization_id,
      id,
      {
        ...body,
        incoterm: requireString(body.incoterm, 'incoterm', {
          max: 10,
          required: true,
        }),
        bl_number: requireString(body.bl_number, 'bl_number', {
          max: 100,
          required: true,
        }),
      },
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
    requireFields(body, ['hs_code', 'declared_value', 'duty_paid']);
    return this.shipmentService.setCustomsInfo(req.user.organization_id, id, {
      hs_code: requireString(body.hs_code, 'hs_code', {
        max: 30,
        required: true,
      }),
      declared_value: requireNumber(body.declared_value, 'declared_value', {
        min: 0,
        required: true,
      }),
      duty_paid: requireNumber(body.duty_paid, 'duty_paid', {
        min: 0,
        required: true,
      }),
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
    const weight = requireNumber(body?.weight_kg, 'weight_kg', {
      required: true,
      min: 0.001,
    });
    const volume = requireNumber(body?.volume_cbm, 'volume_cbm', {
      required: true,
      min: 0.000001,
    });
    const origin = requireString(body?.origin_country, 'origin_country', {
      required: true,
      max: 100,
    });
    const destination = requireString(
      body?.destination_country,
      'destination_country',
      { required: true, max: 100 },
    );
    return {
      rates: this.shipmentService.calculateRates({
        ...body,
        weight_kg: weight,
        volume_cbm: volume,
        origin_country: origin,
        destination_country: destination,
      }),
    };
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
    requireFields(body, ['reason']);
    return this.shipmentService.initiateReturn(
      req.user.organization_id,
      id,
      requireString(body.reason, 'reason', {
        max: 2000,
        required: true,
      }),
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
