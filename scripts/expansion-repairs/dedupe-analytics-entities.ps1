<#
  The mega entity file `advanced-analytics.entity.ts` declared AnalyticsDataSource,
  AnalyticsDashboard, AnalyticsReport (classes) and DataSourceType, DashboardStatus,
  ReportFormat, ScheduleFrequency (enums) that the per-entity sibling files already
  own. TypeORM rejects duplicate table names, so those seven declarations are removed
  and imported from the canonical sibling files instead.
#>

$path = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\advanced-analytics-platform\entities\advanced-analytics.entity.ts'
$lines = [System.IO.File]::ReadAllLines($path)

# 1-based inclusive ranges to delete
$ranges = @(
  @{ start = 26;  end = 52 },   # enum DataSourceType
  @{ start = 85;  end = 89 },   # enum DashboardStatus
  @{ start = 120; end = 128 },  # enum ReportFormat
  @{ start = 130; end = 139 },  # enum ScheduleFrequency
  @{ start = 141; end = 265 },  # class AnalyticsDataSource
  @{ start = 818; end = 1025 }, # class AnalyticsDashboard
  @{ start = 1111; end = 1267 } # class AnalyticsReport
)

# delete in reverse so indices stay valid
for ($r = $ranges.Count - 1; $r -ge 0; $r--) {
  $start = $ranges[$r].start - 1
  $end = $ranges[$r].end - 1
  $lines = $lines[0..($start - 1)] + $lines[($end + 1)..($lines.Count - 1)]
}

# insert imports right after the typeorm import block
$importBlock = @(
  ''
  '// Canonical entity/enum shapes live in the per-entity sibling files. They are'
  '// imported (not re-declared) so each table maps to exactly one entity.'
  "import { AnalyticsDataSource, DataSourceType, DataSourceStatus } from './analytics-datasource.entity';"
  "import { AnalyticsDashboard, DashboardStatus, DashboardType } from './analytics-dashboard.entity';"
  "import { AnalyticsReport, ReportFormat, ReportType, ReportStatus } from './analytics-report.entity';"
  "import { AnalyticsReportSchedule, ScheduleFrequency } from './analytics-report-schedule.entity';"
  "import { AnalyticsWidget } from './analytics-widget.entity';"
  "import { AnalyticsMetric } from './analytics-metric.entity';"
)

$insertAt = 0
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match "^} from 'typeorm';") { $insertAt = $i + 1; break }
}

$out = $lines[0..($insertAt - 1)] + $importBlock + $lines[$insertAt..($lines.Count - 1)]
[System.IO.File]::WriteAllLines($path, $out)
"removed $($ranges.Count) duplicate declarations; file now $($out.Count) lines"