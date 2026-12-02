<#
  The analytics service was written against a snake_case property generation while
  the canonical entities use camelCase properties with snake_case column names.
  This script renames property identifiers ONLY outside of string literals, so SQL
  fragments such as 'ds.is_shared = :isShared' keep their database column names.
#>

$path = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\advanced-analytics-platform\advanced-analytics-platform.service.ts'
$lines = [System.IO.File]::ReadAllLines($path)

$map = [ordered]@{
  'connection_config'        = 'connectionConfig'
  'access_control'           = 'accessControl'
  'last_tested_at'           = 'lastTestedAt'
  'last_test_status'         = 'lastTestStatus'
  'last_test_error'          = 'lastTestError'
  'query_definition'         = 'queryDefinition'
  'metrics_definitions'      = 'metricsDefinitions'
  'dimensions_definitions'   = 'dimensionsDefinitions'
  'materialization_config'   = 'materializationConfig'
  'global_filters'           = 'globalFilters'
  'updated_by_id'            = 'updatedById'
  'current_state'            = 'currentState'
  'last_triggered_at'        = 'lastTriggeredAt'
  'trigger_count'            = 'triggerCount'
  'widget_id'                = 'widgetId'
  'query_timeout_seconds'    = 'queryTimeoutSeconds'
  'max_rows_limit'           = 'maxRowsLimit'
  'created_by_id'            = 'createdById'
  'organization_id'          = 'organizationId'
  'data_source_id'           = 'dataSourceId'
  'entity_id'                = 'entityId'
  'entity_type'              = 'entityType'
  'model_id'                 = 'modelId'
  'prediction_type'          = 'predictionType'
  'input_data'               = 'inputData'
  'predicted_values'         = 'predictedValues'
  'confidence_intervals'     = 'confidenceIntervals'
  'confidence_level'         = 'confidenceLevel'
  'target_entity_type'       = 'targetEntityType'
  'target_field'             = 'targetField'
  'trained_at'               = 'trainedAt'
  'last_error'               = 'lastError'
  'dataset_id'               = 'datasetId'
  'dashboard_id'             = 'dashboardId'
  'from_type'                = 'fromType'
  'from_id'                  = 'fromId'
  'to_type'                  = 'toType'
  'to_id'                    = 'toId'
  'next_run_at'              = 'nextRunAt'
  'last_run_at'              = 'lastRunAt'
  'usage_date'               = 'usageDate'
  'active_users'             = 'activeUsers'
  'rows_scanned'             = 'rowsScanned'
  'bytes_scanned'            = 'bytesScanned'
  'error_message'            = 'errorMessage'
  'duration_ms'              = 'durationMs'
  'row_count'                = 'rowCount'
  'alert_id'                 = 'alertId'
  'created_by'               = 'createdBy'
}

$keys = ($map.Keys | Sort-Object -Property Length -Descending)

for ($i = 0; $i -lt $lines.Count; $i++) {
  $line = $lines[$i]
  # Split the line into alternating [code, literal, code, literal, ...] chunks.
  $chunks = [regex]::Split($line, "('[^']*'|""[^""]*""|`"[^`"]*`")")
  for ($c = 0; $c -lt $chunks.Count; $c++) {
    if ($c % 2 -eq 1) { continue }  # string literals stay untouched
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
"renamed property identifiers in $($lines.Count) lines"