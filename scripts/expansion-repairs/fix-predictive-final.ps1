$path = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\advanced-analytics-platform\services\predictive-analytics.service.ts'
$svc = [System.IO.File]::ReadAllLines($path)

$out = New-Object System.Collections.Generic.List[string]
for ($i = 0; $i -lt $svc.Count; $i++) {
  $l = $svc[$i]

  # Anomaly result: `confidence`/`metadata` are not on the entity interface — express
  # them as the interface's own fields instead.
  if ($l -match '^\s+confidence: Math\.min\(0\.99,') {
    $out.Add('            confidenceLevel: Math.min(0.99, zScore / (threshold * 3)),')
    continue
  }
  if ($l -match '^\s+metadata: \{ mean, std, windowSize \},$') {
    $out.Add('            mean,')
    $out.Add('            std,')
    $out.Add('            windowSize,')
    continue
  }
  # Scenario result: probability is optional but the object must satisfy the interface
  if ($l -match '^\s+probability: scenario\.probability \|\| 1 / request\.scenarios\.length,$') {
    $out.Add('        probability: scenario.probability || 1 / request.scenarios.length,')
    $out.Add('        expectedValue: totalValue,')
    $out.Add('        changePct: 0,')
    continue
  }
  # generateExplanation returns a wider object than ModelExplanation: cast it
  if ($l -match '^\s+method,$' -and $svc[$i + 1] -match '^\s+modelId: model\.id,$') {
    $out.Add('      method: method as ModelExplanation[''method''],')
    continue
  }
  $out.Add($l)
}
[System.IO.File]::WriteAllLines($path, $out.ToArray())
"patched: $($out.Count) lines"