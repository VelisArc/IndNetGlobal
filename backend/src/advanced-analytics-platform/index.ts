// Main module export
export { AdvancedAnalyticsPlatformModule } from './advanced-analytics-platform.module';

// Service exports
export { AdvancedAnalyticsPlatformService } from './advanced-analytics-platform.service';

// Controller exports
export { AdvancedAnalyticsPlatformController } from './advanced-analytics-platform.controller';

// Entity exports from index barrel
export * from './entities';

// DTO exports
export * from './dto';

// Additional type exports
export {
  DashboardFilter,
  AlertNotificationChannels,
  DashboardWidgetConfig,
  DashboardTheme,
  DashboardLayout,
  WidgetPosition,
  WidgetInteraction,
  WidgetStyling,
} from './entities/analytics-dashboard.entity';