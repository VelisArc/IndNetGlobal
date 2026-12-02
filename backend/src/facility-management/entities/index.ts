/* =====================================================================
   Facility management entities.

   The facility domain is served by two complementary API surfaces that
   share one physical schema:

     * `facility-management` (FacilityManagementModule) - the workplace
       services surface: facilities, rooms, desks, visitors, room
       bookings, work orders and assets.
     * `facilities` (FacilityModule) - the operations surface: facility
       spaces/zones, preventive maintenance plans and vendor contracts.

   Both use the canonical tables created by migration
   `20261231000000-FacilityManagement`.
   ===================================================================== */

export * from './facility.entity';
export * from './facility-room-booking.entity';
export * from './facility-space.entity';
export * from './facility-work-order.entity';
export * from './facility-asset.entity';
export * from './facility-preventive-maintenance.entity';
export * from './facility-vendor.entity';
export * from './room.entity';
export * from './desk.entity';
export * from './visitor.entity';

// Backwards-compatible aliases for the legacy operations surface (/private/facilities)
// Re-export canonical constants and types under their legacy names
import {
  WORK_ORDER_STATUSES,
  WORK_ORDER_PRIORITIES,
  WORK_ORDER_TYPES,
  WorkOrderStatus,
  WorkOrderPriority,
  WorkOrderType,
} from './facility-work-order.entity';

import {
  ASSET_STATUSES,
  ASSET_CONDITIONS,
  AssetStatus,
  AssetCondition,
} from './facility-asset.entity';

import {
  FACILITY_SPACE_TYPE,
  FACILITY_SPACE_STATUS,
  FacilitySpaceType,
  FacilitySpaceStatus,
} from './facility-space.entity';

import {
  FACILITY_PM_FREQUENCY,
  FACILITY_PM_STATUS,
  FacilityPmFrequency,
  FacilityPmStatus,
} from './facility-preventive-maintenance.entity';

import {
  FACILITY_VENDOR_STATUS,
  FACILITY_VENDOR_TYPE,
  FacilityVendorStatus,
  FacilityVendorType,
} from './facility-vendor.entity';

export {
  WORK_ORDER_STATUSES,
  WORK_ORDER_PRIORITIES,
  WORK_ORDER_TYPES,
  ASSET_STATUSES,
  ASSET_CONDITIONS,
  FACILITY_SPACE_TYPE,
  FACILITY_SPACE_STATUS,
  FACILITY_PM_FREQUENCY,
  FACILITY_PM_STATUS,
  FACILITY_VENDOR_STATUS,
  FACILITY_VENDOR_TYPE,
  // Legacy aliases for /private/facilities surface
  WORK_ORDER_STATUSES as FACILITY_WO_STATUS,
  WORK_ORDER_PRIORITIES as FACILITY_WO_PRIORITY,
  WORK_ORDER_TYPES as FACILITY_WO_TYPE,
  ASSET_STATUSES as FACILITY_ASSET_STATUS,
  ASSET_CONDITIONS as FACILITY_ASSET_TYPE,
};
export type {
  WorkOrderStatus,
  WorkOrderPriority,
  WorkOrderType,
  AssetStatus,
  AssetCondition,
  FacilitySpaceType,
  FacilitySpaceStatus,
  FacilityPmFrequency,
  FacilityPmStatus,
  FacilityVendorStatus,
  FacilityVendorType,
  // Legacy aliases
  WorkOrderStatus as FacilityWoStatus,
  WorkOrderPriority as FacilityWoPriority,
  WorkOrderType as FacilityWoType,
  AssetStatus as FacilityAssetStatus,
  AssetCondition as FacilityAssetType,
};
