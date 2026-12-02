<#
  Repo-wide repair of the "period instead of semicolon" corruption that hit the
  untracked expansion files: statement-terminating lines end with '.' where a ';'
  belongs (property declarations, and the closing '}' / '}>' of an inline object
  type). Only trailing terminators are rewritten — dots inside expressions and
  string literals are untouched.
#>

$src = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src'
$total = 0
$files = 0

$candidates = Get-ChildItem -Path $src -Recurse -Filter *.ts -File | Where-Object {
  $_.FullName -notmatch '\\migrations\\'
}

# a terminator line: "name: Type." (optionally with [] or unions) or "}." / "}>."
$declPattern = '^\s*[\w$]+\??:\s*[\w$\.<>\[\]\|,\s]+\.\s*$'
$closePattern = '^\s*\}\s*\.\s*$'
$closeArrowPattern = '^\s*\}\>\s*\.\s*$'

foreach ($f in $candidates) {
  $txt = [System.IO.File]::ReadAllText($f.FullName)
  $nl = "`n"
  if ($txt -match "`r`n") { $nl = "`r`n" }
  $lines = $txt -split "`r?`n"
  $changed = 0
  for ($i = 0; $i -lt $lines.Count; $i++) {
    $l = $lines[$i]
    if (($l -match $declPattern) -or ($l -match $closePattern) -or ($l -match $closeArrowPattern)) {
      # never touch a line that is already a valid member access, e.g. "  obj.prop"
      $lines[$i] = ($l -replace '\.\s*$', ';')
      $changed++
    }
  }
  if ($changed -gt 0) {
    [System.IO.File]::WriteAllText($f.FullName, ($lines -join $nl))
    $total += $changed
    $files++
  }
}

"repaired $total terminators across $files files"