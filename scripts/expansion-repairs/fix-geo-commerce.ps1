<#
  geo-commerce: the service assigns plain strings to enum-typed status fields and
  hits TypeORM's Repository#create() array-overload ambiguity when the payload
  spreads `data`. Pin the created entity types so `save()` returns the single
  entity, and widen the create payloads.
#>

$svcPath = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\geo-commerce\geo-commerce.service.ts'
$lines = [System.IO.File]::ReadAllLines($svcPath)

$fixes = 0
for ($i = 0; $i -lt $lines.Count; $i++) {
  # enum-typed status assignments: use the enum members
  if ($lines[$i] -match "^(\s*)listing\.status = 'pending_verification';$") {
    $lines[$i] = "$($Matches[1])listing.status = GeoListingStatus.PENDING_VERIFICATION;"; $fixes++
  }
  if ($lines[$i] -match "^(\s*)listing\.status = 'active';$") {
    $lines[$i] = "$($Matches[1])listing.status = GeoListingStatus.ACTIVE;"; $fixes++
  }
  if ($lines[$i] -match "^(\s*)listing\.status = 'rejected';$") {
    $lines[$i] = "$($Matches[1])listing.status = GeoListingStatus.REJECTED;"; $fixes++
  }

  # create() ambiguity: annotate the variable so save() returns one entity
  if ($lines[$i] -match "^(\s*)const (\w+) = this\.(\w+)\.create\(\{$") {
    $indent = $Matches[1]; $var = $Matches[2]; $repo = $Matches[3]
    $type = switch ($repo) {
      'imageRepo'   { 'GeoListingImage' }
      'inquiryRepo' { 'GeoInquiry' }
      'messageRepo' { 'GeoInquiryMessage' }
      default       { '' }
    }
    if ($type) {
      $lines[$i] = "$indent`const $var = this.$repo.create({"
      # annotate on the closing `}))` / `});`
      for ($j = $i + 1; $j -lt $lines.Count; $j++) {
        if ($lines[$j] -match "^\s+\}\)\)$") { $lines[$j] = "$indent}));"; break }
        if ($lines[$j] -match "^\s+\}\);$")  { $lines[$j] = "$indent} as $type);"; break }
      }
      # the save call must be typed too
      for ($j = $i + 1; $j -lt $lines.Count; $j++) {
        if ($lines[$j] -match "const saved = await this\.$repo\.save\(") {
          $lines[$j] = "$indent`const saved = (await this.$repo.save("
          break
        }
      }
      $fixes++
    }
  }
}

[System.IO.File]::WriteAllLines($svcPath, $lines)
"applied $fixes geo-commerce fixes"