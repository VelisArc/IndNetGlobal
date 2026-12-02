<#
  `@Column({ type: 'Date', ... })` is not a valid TypeORM column type: the string
  literal 'Date' is not part of ColumnType. The runtime-safe form is the Date
  constructor reference (which TypeORM maps to a timestamp column) — exactly what
  the sibling entity files in this repo already use. Migrations are untouched
  because they embed SQL, not TypeORM decorator options.
#>

$src = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src'
$total = 0
$files = 0

$candidates = Get-ChildItem -Path $src -Recurse -Filter *.ts -File | Where-Object {
  $_.FullName -notmatch '\\migrations\\' -and
  ($_.Name -match '\.entity\.ts$' -or $_.DirectoryName -match '\\entities$')
}

foreach ($f in $candidates) {
  $lines = [System.IO.File]::ReadAllLines($f.FullName)
  $changed = 0
  for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match "type:\s*'Date'") {
      # only touch decorator option lines; skip plain object literals / SQL
      $isDecoratorOption = $lines[$i] -match '@Column\(|@PrimaryColumn\(|@CreateDateColumn\(|@UpdateDateColumn\(|nullable|name:'
      if ($isDecoratorOption) {
        $lines[$i] = $lines[$i] -replace "type:\s*'Date'", 'type: Date'
        $changed++
      }
    }
  }
  if ($changed -gt 0) {
    [System.IO.File]::WriteAllLines($f.FullName, $lines)
    $total += $changed
    $files++
  }
}

"rewrote $total column definitions across $files entity files"