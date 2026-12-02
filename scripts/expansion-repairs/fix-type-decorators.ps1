<#
  Two corrupted @Type() forms in the untracked DTO files:
    1) `@Type((): XDto)`   -> `@Type(() => XDto)`   (colon instead of the arrow)
    2) `@Type(())`         -> `@Type(() => XDto)`   (both the arrow and the type
                                                    lost; the type is read from
                                                    the decorated property below)
#>

$src = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src'
$patternOne = 0
$patternTwo = 0
$touchedFiles = 0

$candidates = Get-ChildItem -Path $src -Recurse -Filter *.ts -File | Where-Object {
  $_.FullName -notmatch '\\migrations\\'
}

foreach ($f in $candidates) {
  $txt = [System.IO.File]::ReadAllText($f.FullName)
  $nl = "`n"
  if ($txt -match "`r`n") { $nl = "`r`n" }
  $lines = $txt -split "`r?`n"
  $changed = 0

  for ($i = 0; $i -lt $lines.Count; $i++) {
    # pattern 1: @Type((): SomeType)
    if ($lines[$i] -match "^(\s*)@Type\(\(\):\s*([\w]+)\)\s*$") {
      $lines[$i] = "$($Matches[1])@Type(() => $($Matches[2]))"
      $patternOne++
      $changed++
      continue
    }
    # pattern 2: @Type(()) — recover the type from the next property declaration
    if ($lines[$i] -match "^(\s*)@Type\(\(\)\)\s*$") {
      $type = ''
      for ($j = $i + 1; $j -lt [Math]::Min($i + 6, $lines.Count); $j++) {
        if ($lines[$j] -match "^\s*[\w]+\??:\s*([\w]+)(\[\])?\s*;") {
          $type = $Matches[1]
          break
        }
      }
      if ($type) {
        $lines[$i] = "$($Matches[1])@Type(() => $type)"
        $patternTwo++
        $changed++
      }
    }
  }

  if ($changed -gt 0) {
    [System.IO.File]::WriteAllText($f.FullName, ($lines -join $nl))
    $touchedFiles++
  }
}

"repaired $patternOne @Type((): X) and $patternTwo @Type(()) across $touchedFiles files"