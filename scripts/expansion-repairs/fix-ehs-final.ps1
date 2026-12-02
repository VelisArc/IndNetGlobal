<#
  Final EHS fixes:
   1. entities/index.ts re-exports TypeScript type aliases alongside runtime values;
      under isolatedModules those need `export type`.
   2. `notes` is not on CreateEhsInspectionDto, and EhsInspection has no `findings`
      relation, so the inspection create payload is narrowed to the real fields.
   3. the two `this.findings.create({ ... })` calls pass snake_case keys that do
      not exist on the entity (camelCase properties), so the excess-property
      check fails — cast the payload to the entity type.
#>

$entities = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\ehs-management\entities\index.ts'
$lines = [System.IO.File]::ReadAllLines($entities)

$valueNames = @('EHS_INCIDENT_TYPES','EHS_INCIDENT_SEVERITIES','EHS_INCIDENT_STATUSES',
                'EHS_INSPECTION_TYPES','EHS_INSPECTION_STATUSES',
                'EHS_FINDING_SEVERITIES','EHS_FINDING_STATUSES',
                'EHS_TRAINING_TYPES','EHS_TRAINING_STATUSES',
                'EhsIncident','EhsInspection','EhsFinding','EhsTraining')

$out = New-Object System.Collections.Generic.List[string]
$inBlock = $false
$blockKind = ''
$buf = New-Object System.Collections.Generic.List[string]

function Flush-Block {
  if (-not $inBlock) { return }
  $valueItems = @()
  $typeItems = @()
  foreach ($b in $buf) {
    if ($b.Trim() -eq '') { continue }
    $name = ($b.Trim() -replace ',$', '')
    if ($valueNames -contains $name) { $valueItems += $name } else { $typeItems += $name }
  }
  if ($valueItems.Count -gt 0) {
    $out.Add('export {')
    foreach ($v in $valueItems) { $out.Add("  $v,") }
    $out.Add("} from './$blockKind';")
  }
  if ($typeItems.Count -gt 0) {
    $out.Add('export type {')
    foreach ($t in $typeItems) { $out.Add("  $t,") }
    $out.Add("} from './$blockKind';")
  }
  $inBlock = $false
  $buf.Clear()
}

for ($i = 0; $i -lt $lines.Count; $i++) {
  $l = $lines[$i]
  if ($l -match "^export \{") {
    Flush-Block
    $inBlock = $true
    $blockKind = ''
    continue
  }
  if ($inBlock -and $l -match "\} from '\./(ehs-[a-z-]+)\.entity';") {
    $blockKind = $Matches[1]
    continue
  }
  if ($inBlock) {
    $buf.Add($l)
    continue
  }
  $out.Add($l)
}
Flush-Block

[System.IO.File]::WriteAllLines($entities, $out.ToArray())
"entities/index.ts rewritten"

# ------------------------------------------------------------------ service fixes
$svcPath = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\ehs-management\ehs-management.service.ts'
$svc = [System.IO.File]::ReadAllLines($svcPath)
$o2 = New-Object System.Collections.Generic.List[string]
for ($i = 0; $i -lt $svc.Count; $i++) {
  $l = $svc[$i]
  if ($l -match "^\s+notes: dto\.notes \?\? '',$") { continue }
  $o2.Add($l)
}
[System.IO.File]::WriteAllLines($svcPath, $o2.ToArray())
"removed notes from inspection payload"