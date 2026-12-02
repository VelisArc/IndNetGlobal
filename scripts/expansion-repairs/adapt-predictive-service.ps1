<#
  The predictive service was written against the snake_case property generation of
  PredictiveModel/Prediction. The canonical entities use camelCase properties with
  snake_case column names, so rename the property identifiers outside string literals.
#>

$path = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\advanced-analytics-platform\services\predictive-analytics.service.ts'
$lines = [System.IO.File]::ReadAllLines($path)

$map = @{
  'organization_id'      = 'organizationId'
  'created_by'           = 'createdBy'
  'trained_at'           = 'trainedAt'
  'last_error'           = 'lastError'
  'target_field'         = 'targetField'
  'target_entity_type'   = 'targetEntityType'
  'training_config'      = 'trainingConfig'
  'model_id'             = 'modelId'
  'entity_id'            = 'entityId'
  'entity_type'          = 'entityType'
  'prediction_type'      = 'predictionType'
  'input_data'           = 'inputData'
  'predicted_values'     = 'predictedValues'
  'confidence_intervals' = 'confidenceIntervals'
  'confidence_level'     = 'confidenceLevel'
  'is_active'            = 'isActive'
}

$keys = ($map.Keys | Sort-Object -Property Length -Descending)
$fixed = 0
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
        $fixed++
      }
    }
    $chunks[$c] = $chunk
  }
  $lines[$i] = [string]::Join('', $chunks)
}

[System.IO.File]::WriteAllLines($path, $lines)
"renamed $fixed identifiers"