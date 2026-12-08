# Scans backend/src for relative imports whose target file does not exist.
# Read-only diagnostic. Handles nodenext ".js" -> ".ts" specifier mapping.
$root = Join-Path $PSScriptRoot '..\backend\src'
$rootFull = (Get-Item $root).FullName
$rx = [regex]'from\s+[''"](\.[^''"]+)[''"]'
$broken = New-Object System.Collections.Generic.List[string]
Get-ChildItem $root -Recurse -File | Where-Object { $_.Extension -in '.ts','.tsx','.d.ts' } | ForEach-Object {
  $file = $_.FullName
  $i = 0
  foreach ($line in [System.IO.File]::ReadLines($file)) {
    $i++
    foreach ($m in $rx.Matches($line)) {
      $spec = $m.Groups[1].Value
      $base = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine([System.IO.Path]::GetDirectoryName($file), $spec))
      # strip a trailing .js (nodenext style) to probe .ts
      $stripped = $base
      if ($base.EndsWith('.js', [System.StringComparison]::OrdinalIgnoreCase)) { $stripped = $base.Substring(0, $base.Length - 3) }
      $candidates = @(
        $base, $base + '.ts', $base + '.tsx', $base + '.d.ts',
        $stripped + '.ts', $stripped + '.tsx', $stripped + '.d.ts',
        (Join-Path $base 'index.ts'), (Join-Path $base 'index.js'),
        (Join-Path $stripped 'index.ts')
      )
      $exists = $false
      foreach ($c in $candidates) { if (Test-Path -LiteralPath $c) { $exists = $true; break } }
      if (-not $exists) {
        $rel = $file.Substring($rootFull.Length + 1)
        $broken.Add("$rel`:$i`: $spec")
      }
    }
  }
}
$broken | Sort-Object | Out-File -FilePath (Join-Path $PSScriptRoot '..\broken-imports.txt') -Encoding utf8
Write-Output "Broken relative imports: $($broken.Count)"
