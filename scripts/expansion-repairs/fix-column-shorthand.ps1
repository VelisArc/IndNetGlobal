<#
  `@Column('simple-json', nullable: true)` uses the string shorthand overload, which
  takes no options object — TypeORM's signature is @Column(options) or
  @Column(type: string). Folding the type into an options object is the canonical form
  used everywhere else in this repo. Runs byte-safely (no line-ending rewriting).
#>

$src = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src'
$total = 0
$files = 0

$candidates = Get-ChildItem -Path $src -Recurse -Filter *.ts -File | Where-Object {
  $_.FullName -notmatch '\\migrations\\'
}

$pattern = "@Column\('([a-z_-]+)',\s*((?:nullable|default|name|length|type|unique|precision|scale)[^)]*)\)"

foreach ($f in $candidates) {
  $txt = [System.IO.File]::ReadAllText($f.FullName)
  $count = ([regex]::Matches($txt, $pattern)).Count
  if ($count -eq 0) { continue }
  $txt = [regex]::Replace($txt, $pattern, {
    param($m)
    $type = $m.Groups[1].Value
    $opts = $m.Groups[2].Value
    "{ type: '$type', $opts }"
  })
  [System.IO.File]::WriteAllText($f.FullName, $txt)
  $total += $count
  $files++
}

"folded $total shorthand @Column() calls into options objects across $files files"