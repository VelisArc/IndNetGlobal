<#
  governance-risk-compliance passes an `as any` literal to Repository#create().
  With `any` the call is ambiguous between the single-entity and the array
  overload, and TypeScript resolves it to the array one, so every `saved` became
  `GRCXxx[]`. Annotating the created entity variable pins the return type.
#>

$path = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\governance-risk-compliance\governance-risk-compliance.service.ts'
$lines = [System.IO.File]::ReadAllLines($path)

$repoToType = [ordered]@{
  'regulationRepo' = 'GRCRegulation'
  'riskRepo'       = 'GRCRisk'
  'controlRepo'    = 'GRCControl'
  'policyRepo'     = 'GRCPolicy'
  'auditRepo'      = 'GRCAudit'
  'findingRepo'    = 'GRCFinding'
  'incidentRepo'   = 'GRCIncident'
  'trainingRepo'   = 'GRCTraining'
  'thirdPartyRepo' = 'GRCThirdPartyRisk'
  'bcpRepo'        = 'GRCBusinessContinuity'
}

$fixed = 0
for ($i = 0; $i -lt $lines.Count; $i++) {
  foreach ($repo in $repoToType.Keys) {
    $pattern = "^(\s*)const (\w+) = this\.$repo\.create\(\{"
    if ($lines[$i] -match $pattern) {
      $indent = $Matches[1]
      $varName = $Matches[2]
      $typeName = $repoToType[$repo]
      $lines[$i] = "${indent}const $varName = this.$repo.create({"
      # insert the type annotation on the closing `} as any);` line
      for ($j = $i + 1; $j -lt $lines.Count; $j++) {
        if ($lines[$j] -match "^\s+\} as any\);$") {
          $lines[$j] = "$indent} as $typeName);"
          $fixed++
          break
        }
      }
      break
    }
  }
}

[System.IO.File]::WriteAllLines($path, $lines)
"annotated $fixed create() calls with their entity types"