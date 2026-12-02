<#
  The EHS DTOs decorate properties with @IsEnum(<TypeAlias>). class-validator needs a
  runtime value (an object/array of enum members), and under isolatedModules a bare
  type import cannot be emitted for decorator metadata. The entities export const
  arrays (EHS_*_SEVERITIES etc.) which are the runtime counterparts, so import
  those instead and keep the type aliases as type-only imports.
#>

$dto = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\ehs-management\dto\create-ehs.dto.ts'
$lines = [System.IO.File]::ReadAllLines($dto)

$replacements = [ordered]@{
  "from '../entities/ehs-incident.entity';"    = "import { EHS_INCIDENT_TYPES, EHS_INCIDENT_SEVERITIES, EHS_INCIDENT_STATUSES } from '../entities/ehs-incident.entity';"
  "from '../entities/ehs-inspection.entity';"  = "import { EHS_INSPECTION_TYPES, EHS_INSPECTION_STATUSES } from '../entities/ehs-inspection.entity';"
  "from '../entities/ehs-finding.entity';"     = "import { EHS_FINDING_SEVERITIES, EHS_FINDING_STATUSES } from '../entities/ehs-finding.entity';"
  "from '../entities/ehs-training.entity';"    = "import { EHS_TRAINING_TYPES, EHS_TRAINING_STATUSES } from '../entities/ehs-training.entity';"
}

for ($i = 0; $i -lt $lines.Count; $i++) {
  foreach ($suffix in $replacements.Keys) {
    if ($lines[$i] -match [regex]::Escape($suffix)) {
      $lines[$i] = 'import type { ' + (($lines[$i] -replace '^\s*import \{ ', '' -replace " \}$", '')) + ' } from ' + ($suffix -replace "^from ", "")
      $lines[$i] = $lines[$i].Replace('import type { EHS_', 'import type { ')
      # append the runtime value import on the next line
      $newLines = [System.Collections.Generic.List[string]]::new()
      for ($k = 0; $k -lt $lines.Count; $k++) {
        $newLines.Add($lines[$k])
        if ($k -eq $i) { $newLines.Add('import ' + ($replacements[$suffix] -replace '^import ', '')) }
      }
      $lines = $newLines.ToArray()
      $i++
      break
    }
  }
}

[System.IO.File]::WriteAllLines($dto, $lines)
"dto imports rewritten"