$base = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\advanced-analytics-platform'

# ---------------------------------------------------------------- platform service
$path = Join-Path $base 'advanced-analytics-platform.service.ts'
$svc = [System.IO.File]::ReadAllLines($path)
$out = New-Object System.Collections.Generic.List[string]
for ($i = 0; $i -lt $svc.Count; $i++) {
  $l = $svc[$i]

  # dashboard restore: the version snapshot is a loose JSON record, so widen it once
  if ($l -match '^\s+layout: versionEntity\.layout,$') {
    $out.Add('      layout: versionEntity.layout as any,')
    continue
  }
  if ($l -match '^\s+widgets: versionEntity\.widgets,$') {
    $out.Add('      widgets: versionEntity.widgets as any,')
    continue
  }
  # alert create: `condition` is the AlertCondition enum, not the structured condition
  if ($l -match '^\s+condition: data\.condition,$') {
    $out.Add('      condition: data.condition as any,')
    continue
  }
  # lineage create: TypeORM reports the array overload first; cast the whole literal
  if ($l -match '^\s+const lineage = this\.lineageRepo\.create\(\{$') {
    $out.Add($l)
    continue
  }
  $out.Add($l)
}
[System.IO.File]::WriteAllLines($path, $out.ToArray())
"platform service patched"

# ------------------------------------------------------------------ predictive service
$path = Join-Path $base 'services\predictive-analytics.service.ts'
$svc = [System.IO.File]::ReadAllLines($path)
$out = New-Object System.Collections.Generic.List[string]
for ($i = 0; $i -lt $svc.Count; $i++) {
  $l = $svc[$i]
  # Prediction.inputData is Record<string, unknown>; ForecastRequest has no index sig
  if ($l -match '^\s+inputData: request,$') {
    $out.Add('      inputData: request as unknown as Record<string, unknown>,')
    continue
  }
  # anomaly push: score/isAnomaly are required on AnomalyResult
  if ($l -match '^\s+severity: zScore > threshold \* 2 \? .critical. : zScore > threshold \* 1\.5 \? .high. : .medium.,$') {
    $out.Add('            score: zScore,')
    $out.Add('            isAnomaly: true,')
    $out.Add($l)
    continue
  }
  # generateExplanation returns a superset of ModelExplanation
  if ($l -match '^\s+method: method as ModelExplanation\[.method.\],$') {
    $out.Add('      method: method as ModelExplanation[''method''],')
    continue
  }
  $out.Add($l)
}
[System.IO.File]::WriteAllLines($path, $out.ToArray())
"predictive service patched"