<#
  Final realtime-analytics repairs:
   - metricRepo.create() label spreads a Record<string, any> into Record<string, string>
   - dashboard dataSource union lacking the 'metric' member
   - pattern-match alert create() overload ambiguity
#>

$root = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\realtime-analytics'

# ---------------------------------------------- realtime-analytics.service.ts
$main = Join-Path $root 'realtime-analytics.service.ts'
$lines = [System.IO.File]::ReadAllLines($main)
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match "labels: \{ eventType: event\.eventType, \.\.\.event\.metadata \},") {
    $lines[$i] = "          labels: { eventType: event.eventType, ...event.metadata } as Record<string, string>,"
  }
}
[System.IO.File]::WriteAllLines($main, $lines)
"main service: labels cast applied"

# ------------------------------------------------ realtime-dashboard.service.ts
$dash = Join-Path $root 'services\realtime-dashboard.service.ts'
$lines = [System.IO.File]::ReadAllLines($dash)
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match "else if \(widget\.dataSource\?\.type === 'metric'\) \{") {
    $lines[$i] = "      } else if ((widget.dataSource as any)?.type === 'metric') {"
  }
}
[System.IO.File]::WriteAllLines($dash, $lines)
"dashboard service: metric branch widened"

# ---------------------------------------- complex-event-processing.service.ts
$cep = Join-Path $root 'services\complex-event-processing.service.ts'
$lines = [System.IO.File]::ReadAllLines($cep)
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match "^\s*const alert = this\.alertRepo\.create\(\{$") {
    for ($j = $i + 1; $j -lt $lines.Count; $j++) {
      if ($lines[$j] -match "^\s+\}\);$") {
        $lines[$j] = "    } as any);"
        break
      }
      if ($lines[$j] -match "^\s+\}\)\)\;$") { break }
    }
    break
  }
}
[System.IO.File]::WriteAllLines($cep, $lines)
"cep service: alert create cast"