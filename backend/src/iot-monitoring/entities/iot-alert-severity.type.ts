export const IOT_ALERT_SEVERITY = ['low', 'medium', 'high', 'critical'] as const;
export type IotAlertSeverity = (typeof IOT_ALERT_SEVERITY)[number];
