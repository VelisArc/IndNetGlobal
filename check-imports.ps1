$ErrorActionPreference = 'Stop'

$backendSrc = Join-Path $PSScriptRoot 'backend/src'
$appModule = Join-Path $backendSrc 'app.module.ts'
if (-not (Test-Path -LiteralPath $appModule)) {
    throw "Cannot find backend app module: $appModule"
}

$source = Get-Content -LiteralPath $appModule -Raw
$moduleImports = [regex]::Matches(
    $source,
    "from\s+'\./([^']+)'",
    [System.Text.RegularExpressions.RegexOptions]::Multiline
)

$seen = @{}
$importedNames = [System.Collections.Generic.HashSet[string]]::new()
foreach ($match in $moduleImports) {
    $relativePath = $match.Groups[1].Value
    if ($relativePath -notmatch '(^|/)module$|\.module$') { continue }

    $resolvedPath = Join-Path $backendSrc "$relativePath.ts"
    $exists = Test-Path -LiteralPath $resolvedPath
    $flag = if ($exists) { 'OK  ' } else { 'MISS' }
    if (-not $seen.ContainsKey($relativePath)) {
        $seen[$relativePath] = $exists
        Write-Host "$flag  $relativePath"
    }
}

$importStatements = [regex]::Matches(
    $source,
    "(?s)import\s*\{([^}]+)\}\s*from\s*'[^']+'"
)
foreach ($statement in $importStatements) {
    foreach ($name in [regex]::Matches($statement.Groups[1].Value, '\b[A-Za-z_]\w*Module\b')) {
        [void]$importedNames.Add($name.Value)
    }
}

$rootImports = [regex]::Match(
    $source,
    'imports:\s*\[(.*)\],\s*controllers:',
    [System.Text.RegularExpressions.RegexOptions]::Singleline
).Groups[1].Value
if (-not $rootImports) {
    throw 'Could not locate the root AppModule imports array.'
}

$registrationCounts = @{}
foreach ($match in [regex]::Matches($rootImports, '\b([A-Za-z_]\w*Module)\b')) {
    $name = $match.Groups[1].Value
    if (-not $registrationCounts.ContainsKey($name)) { $registrationCounts[$name] = 0 }
    $registrationCounts[$name] += 1
}

Write-Host '=== Registered module imports ==='
foreach ($name in $registrationCounts.Keys | Sort-Object) {
    if (-not $importedNames.Contains($name)) {
        Write-Host "USED-NO-IMPORT: $name"
    }
    if ($registrationCounts[$name] -gt 1) {
        Write-Host "DUPLICATE-REGISTRATION: $name ($($registrationCounts[$name]))"
    }
}
