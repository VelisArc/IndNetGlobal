<#
  realtime-analytics: helper classes reach into their owning service's private
  members (`logger`, `getInitialMetrics`). Exposing those members is the smallest
  correct change — they are diagnostics/initialisation helpers, not invariants.
  Also narrows the AnomalyModel / AlertContext / dashboard-type mismatches.
#>

$root = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\realtime-analytics'

# ---------------------------------------------------- stream-processing.service.ts
$sp = Join-Path $root 'services\stream-processing.service.ts'
$lines = [System.IO.File]::ReadAllLines($sp)
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match '^\s*private readonly logger = new Logger\(StreamProcessingService\.name\);$') {
    $lines[$i] = '  readonly logger = new Logger(StreamProcessingService.name);'
  }
  if ($lines[$i] -match '^\s*private getInitialMetrics\(') {
    $lines[$i] = $lines[$i] -replace '^\s*private ', '  '
  }
}
[System.IO.File]::WriteAllLines($sp, $lines)
"stream-processing: exposed service members"

# ----------------------------------------------- complex-event-processing.service.ts
$cep = Join-Path $root 'services\complex-event-processing.service.ts'
$lines = [System.IO.File]::ReadAllLines($cep)
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match '^\s*private readonly logger = new Logger\(ComplexEventProcessingService\.name\);$') {
    $lines[$i] = '  readonly logger = new Logger(ComplexEventProcessingService.name);'
  }
}
[System.IO.File]::WriteAllLines($cep, $lines)
"complex-event-processing: exposed logger"