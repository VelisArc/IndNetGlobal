$path = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\ehs-management\entities\ehs-inspection.entity.ts'
$lines = [System.IO.File]::ReadAllLines($path)

# 1) add the relation imports to the typeorm import block
$out = New-Object System.Collections.Generic.List[string]
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match "^\s*Entity,$") {
    $out.Add('  Entity,')
    $out.Add('  OneToMany,')
    continue
  }
  if ($lines[$i] -match "^\} from 'typeorm';$") {
    $out.Add("} from 'typeorm';")
    $out.Add("import { EhsFinding } from './ehs-finding.entity';")
    continue
  }
  $out.Add($lines[$i])
}
$lines = $out.ToArray()

# 2) add the inverse relation just before the class-closing brace
$last = $lines.Count - 1
while ($last -ge 0 -and $lines[$last].Trim() -eq '') { $last-- }
if ($lines[$last] -match '^\}$') {
  $payload = @'
  @OneToMany(() => EhsFinding, (finding) => finding.inspection, { cascade: true })
  findings: EhsFinding[];
'@ -split "`r?`n"
  $lines = $lines[0..($last - 1)] + $payload + $lines[$last..($lines.Count - 1)]
}

[System.IO.File]::WriteAllLines($path, $lines)
"EhsInspection.findings relation added ($($lines.Count) lines)"