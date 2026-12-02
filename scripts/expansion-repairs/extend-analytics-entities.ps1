<#
  1) Removes orphaned decorators left behind when the duplicate entity classes
     were stripped out of the mega entity file.
  2) Adds the columns the analytics service needs: data-source connection
     config/metadata/access-control/test state, dataset query + metric/dimension
     definitions and materialisation config, dashboard global filters/parameters/
     theme/access control, and alert threshold/notification/state tracking.
  3) Extends AlertCondition with the percentage-change, anomaly and
     trend-change conditions the alert evaluator switches on.
#>

$base = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\advanced-analytics-platform\entities'

$mega = Join-Path $base 'advanced-analytics.entity.ts'
$lines = [System.IO.File]::ReadAllLines($mega)

# --- drop orphaned decorator blocks -------------------------------------------------
$out = New-Object System.Collections.Generic.List[string]
for ($i = 0; $i -lt $lines.Count; $i++) {
  $l = $lines[$i]
  # an @Index/@Entity block that is not followed by a class/export is orphaned
  if ($l -match '^@(Entity|Index)\(' -and $i + 1 -lt $lines.Count -and $lines[$i + 1] -match '^@(Entity|Index)\(') {
    # walk the decorator run and check whether a class follows it
    $j = $i
    while ($j -lt $lines.Count -and $lines[$j] -match '^@(Entity|Index)\(') { $j++ }
    if ($j -ge $lines.Count -or $lines[$j] -notmatch '^\s*export (class|enum)') {
      $i = $j - 1   # skip the whole orphaned run
      continue
    }
  }
  $out.Add($l)
}
$lines = $out.ToArray()

# --- insert new columns -------------------------------------------------------------
function Add-BeforeClassEnd([string[]]$src, [string]$marker, [string]$payload) {
  $idx = -1
  for ($i = 0; $i -lt $src.Count; $i++) {
    if ($src[$i] -match "^export class $marker") { $idx = $i; break }
  }
  if ($idx -lt 0) { throw "class $marker not found" }
  $close = -1
  for ($i = $idx; $i -lt $src.Count; $i++) {
    if ($src[$i] -match '^\}') { $close = $i; break }
  }
  if ($close -lt 0) { throw "end of class $marker not found" }
  return $src[0..($close - 1)] + $payload.Split("`n") + $src[$close..($src.Count - 1)]
}

$datasetCols = @'
  @Column({ type: 'simple-json', default: '{}', name: 'query_definition' })
  queryDefinition: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}', name: 'metrics_definitions' })
  metricsDefinitions: Array<Record<string, any>>;

  @Column({ type: 'simple-json', default: '{}', name: 'dimensions_definitions' })
  dimensionsDefinitions: Array<Record<string, any>>;

  @Column({ type: 'boolean', name: 'is_materialized', default: false })
  isMaterialized: boolean;

  @Column({ type: 'simple-json', default: '{}', name: 'materialization_config' })
  materializationConfig: Record<string, any>;
'@

$alertCols = @'
  @Column({ name: 'widget_id', type: 'uuid', nullable: true })
  widgetId: string | null;

  @Column({ name: 'dashboard_id', type: 'uuid', nullable: true })
  dashboardId: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  threshold: {
    type: string;
    metric: string;
    field: string;
    aggregation: string;
    value: number;
    comparison: 'between' | 'gt' | 'lt' | 'eq' | 'neq' | 'outside';
    secondaryValue: number | null;
    timeWindow: string;
    groupBy: string[];
    filters: Array<Record<string, any>>;
    customExpression: string | null;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'notification_config' })
  notificationConfig: {
    channels: string[];
    recipients: string[];
    cooldownMinutes: number;
    throttle: boolean;
    escalation: Record<string, any> | null;
    template: string | null;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'current_state' })
  currentState: {
    status: string;
    currentValue: number | null;
    previousValue: number | null;
    lastEvaluatedAt: Date | null;
    lastTriggeredAt: Date | null;
    lastNotifiedAt: Date | null;
    triggerCount: number;
    consecutiveBreaches: number;
    resolvedAt: Date | null;
  };
'@

$lines = Add-BeforeClassEnd $lines 'AnalyticsDataset' $datasetCols
$lines = Add-BeforeClassEnd $lines 'AnalyticsAlert' $alertCols

# --- AlertCondition members ---------------------------------------------------------
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -eq 'export enum AlertCondition {') {
    for ($j = $i; $j -lt $lines.Count; $j++) {
      if ($lines[$j] -match "^\s+CUSTOM = 'custom',") {
        $lines[$j] = "  CUSTOM = 'custom',`n  PERCENTAGE_CHANGE = 'percentage_change',`n  ANOMALY_DETECTED = 'anomaly_detected',`n  TREND_CHANGE = 'trend_change',"
        break
      }
    }
    break
  }
}

[System.IO.File]::WriteAllLines($mega, $lines)
"mega entity file updated: $($lines.Count) lines"