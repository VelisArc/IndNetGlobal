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
import { MarketplaceService } from './marketplace.service';
import { MarketplaceOrderStatus } from './entities/marketplace-order.entity';

@Controller('api/v1/private/marketplace/orders')
@UseGuards(JwtAuthGuard)
export class MarketplaceController {
  constructor(private readonly marketplace: MarketplaceService) {}

  @Post()
  createOrder(@Body() body: any, @Req() req: any) {
    return this.marketplace.createOrder(req.user, body);
  }

  @Get()
  listOrders(@Query() query: any, @Req() req: any) {
    return this.marketplace.listOrders(req.user, query);
  }

  @Get(':id')
  getOrder(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.marketplace.getOrder(req.user, id);
  }

  @Post(':id/pay')
  payOrder(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.marketplace.payOrder(req.user, id);
  }

  @Post(':id/verify')
  verifyPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.marketplace.verifyPayment(req.user, id, body);
  }

  @Post(':id/cancel')
  cancelOrder(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.marketplace.cancelOrder(req.user, id);
  }

  @Patch(':id/status')
  @UseGuards(RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
  )
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: MarketplaceOrderStatus; note?: string },
    @Req() req: any,
  ) {
    return this.marketplace.updateSellerStatus(req.user, id, body);
  }
}
