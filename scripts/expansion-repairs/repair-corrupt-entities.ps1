<#
  Repairs three entity files whose terminators were corrupted: every end-of-line
  semicolon from a given line onward was rewritten as a period. The script only
  rewrites a trailing '.' into ';' on lines that end a statement
  (property declarations, closing brackets/arrays) inside the corrupted tail.
#>

$files = @(
  'advanced-analytics-platform/entities/advanced-analytics.entity.ts',
  'realtime-collaboration/entities/realtime-collaboration.entity.ts',
  'workflow-engine/entities/workflow-template.entity.ts'
)

$srcRoot = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src'

foreach ($rel in $files) {
  $path = Join-Path $srcRoot $rel
  $lines = [System.IO.File]::ReadAllLines($path)

  # First line where a trailing '.' appears after the last trailing ';'
  $firstDot = 0
  $lastSemi = 0
  for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match '\.\s*$') { if ($firstDot -eq 0) { $firstDot = $i } }
    if ($lines[$i] -match ';\s*$') { $lastSemi = $i }
  }
  $start = [Math]::Max($firstDot, $lastSemi)

  $fixed = 0
  for ($i = $start; $i -lt $lines.Count; $i++) {
    $line = $lines[$i]
    # Only statement terminators: `name: Type.`, `name?: Type.`, `}>.`, `}.`
    if ($line -match '^(?<body>.*?[^\s])\s*\.\s*$' -and $line -notmatch ';\s*$') {
      $body = $Matches['body']
      if ($body -match '^\s*[\w$]+\??:\s*.*$' -or $body -match '^\s*\}' -or $body -match '^\s*\}>') {
        $lines[$i] = "$body;"
        $fixed++
      }
    }
  }

  [System.IO.File]::WriteAllLines($path, $lines)
  "repaired {0,-58} startLine={1} fixes={2}" -f $rel, ($start + 1), $fixed
}