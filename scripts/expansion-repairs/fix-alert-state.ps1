$path = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\advanced-analytics-platform\advanced-analytics-platform.service.ts'
$svc = [System.IO.File]::ReadAllLines($path)

$block = @'
      alert.currentState = {
        status: 'triggered',
        value: currentValue,
        currentValue: currentValue,
        previousValue: null,
        lastEvaluatedAt: new Date(),
        lastTriggeredAt: new Date(),
        lastNotifiedAt: null,
        acknowledgedAt: null,
        acknowledgedBy: null,
        triggerCount: 1,
        consecutiveBreaches: 1,
        resolvedAt: null,
        triggeredAt: new Date().toISOString(),
      };
'@ -split "`r?`n"

$out = New-Object System.Collections.Generic.List[string]
for ($i = 0; $i -lt $svc.Count; $i++) {
  if ($svc[$i] -match '^\s+alert\.currentState = \{$') {
    foreach ($b in $block) { $out.Add($b) }
    $i++
    while ($i -lt $svc.Count -and $svc[$i] -notmatch '^\s+\};$') { $i++ }
    continue
  }
  if ($svc[$i] -match '^\s+resourceId: alert\.id,$') {
    $out.Add('                resource_id: alert.id,')
    continue
  }
  $out.Add($svc[$i])
}
[System.IO.File]::WriteAllLines($path, $out.ToArray())
"patched: $($out.Count) lines"