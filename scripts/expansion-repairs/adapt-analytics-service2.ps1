<#
  Second naming pass over the analytics service: object-literal keys and property
  accesses that the first pass did not cover (the entity shape had not been
  finalised yet). String literals are still excluded so SQL fragments keep their
  database column names.
#>

$path = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\advanced-analytics-platform\advanced-analytics-platform.service.ts'
$lines = [System.IO.File]::ReadAllLines($path)

$map = [ordered]@{
  'connection_config'      = 'connectionConfig'
  'access_control'         = 'accessControl'
  'global_filters'         = 'globalFilters'
  'notification_config'    = 'notificationConfig'
  'cron_expression'        = 'cronExpression'
  'start_date'             = 'startDate'
  'end_date'               = 'endDate'
  'filter_values'          = 'filterValues'
  'bytes_processed'        = 'bytesProcessed'
  'execution_time_ms'      = 'executionTimeMs'
  'started_at'             = 'startedAt'
  'completed_at'           = 'completedAt'
  'acknowledged_at'        = 'acknowledgedAt'
  'acknowledged_by'        = 'acknowledgedBy'
  'acknowledged_by_id'     = 'acknowledgedById'
  'resolution_notes'       = 'resolutionNotes'
  'downstream_id'          = 'downstreamId'
  'downstream_type'        = 'downstreamType'
  'upstream_id'            = 'upstreamId'
  'upstream_type'          = 'upstreamType'
  'user_id'                = 'userId'
  'view_count'             = 'viewCount'
  'is_materialized'        = 'isMaterialized'
  'last_triggered_at'      = 'lastTriggeredAt'
  'trigger_count'          = 'triggerCount'
  'widget_id'              = 'widgetId'
  'created_at'             = 'createdAt'
  'created_by'             = 'createdBy'
  'updated_by'             = 'updatedBy'
  'last_refreshed_at'      = 'lastRefreshedAt'
  'refresh_schedule'       = 'refreshSchedule'
  'query_timeout_seconds'  = 'queryTimeoutSeconds'
  'max_rows_limit'         = 'maxRowsLimit'
  'metadata'               = 'metadata'
}

$keys = ($map.Keys | Sort-Object -Property Length -Descending)

for ($i = 0; $i -lt $lines.Count; $i++) {
  $chunks = [regex]::Split($lines[$i], "('[^']*'|""[^""]*""|`"[^`"]*`")")
  for ($c = 0; $c -lt $chunks.Count; $c++) {
    if ($c % 2 -eq 1) { continue }
    $chunk = $chunks[$c]
    if (-not $chunk) { continue }
    foreach ($key in $keys) {
      $pattern = "(?<![\w`$])$key(?![\w`$])"
      if ([regex]::IsMatch($chunk, $pattern)) {
        $chunk = [regex]::Replace($chunk, $pattern, $map[$key])
      }
    }
    $chunks[$c] = $chunk
  }
  $lines[$i] = [string]::Join('', $chunks)
}

[System.IO.File]::WriteAllLines($path, $lines)
"second pass applied to $($lines.Count) lines"