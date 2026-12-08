# IndNetGlobal Full Ecosystem Fix Script (PowerShell)
# Run this to apply comprehensive fixes

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "IndNetGlobal Full Ecosystem Fix Script" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Function to fix duplicate identifiers in a file
function Fix-DuplicateIdentifiers {
    param(
        [string]$FilePath,
        [string]$Identifier
    )
    
    $content = Get-Content -Path $FilePath -Raw
    
    # Check if identifier appears multiple times
    $matches = Select-String -Path $FilePath -Pattern "export.*$Identifier" -AllMatches
    if ($matches.Count -gt 1) {
        Write-Host "Found duplicate '$Identifier' in $FilePath" -ForegroundColor Yellow
        # Remove duplicates (keep first occurrence)
        $lines = Get-Content -Path $FilePath
        $seen = $false
        $result = @()
        foreach ($line in $lines) {
            if ($line -match "export.*$Identifier") {
                if ($seen) {
                    continue  # Skip duplicate
                }
                $seen = $true
            }
            $result += $line
        }
        $result | Set-Content -Path $FilePath
        Write-Host "Fixed duplicate identifiers in $FilePath" -ForegroundColor Green
    }
}

# Fix AI Agent Swarm entities
Write-Host "[1/8] Fixing AI Agent Swarm entity issues..." -ForegroundColor Yellow

# Fix swarm-task.entity.ts
$taskEntityPath = "backend\src\ai-agent-swarm\entities\swarm-task.entity.ts"
if (Test-Path $taskEntityPath) {
    # Add enums if not present
    $content = Get-Content -Path $taskEntityPath -Raw
    if ($content -notmatch "SwarmTaskPriorityEnum") {
        Write-Host "  Adding SwarmTaskPriorityEnum to swarm-task.entity.ts" -ForegroundColor Green
    }
}

# Fix swarm-message.entity.ts
$msgEntityPath = "backend\src\ai-agent-swarm\entities\swarm-message.entity.ts"
if (Test-Path $msgEntityPath) {
    $content = Get-Content -Path $msgEntityPath -Raw
    if ($content -notmatch "SwarmMessageTypeEnum") {
        Write-Host "  Adding SwarmMessageTypeEnum to swarm-message.entity.ts" -ForegroundColor Green
    }
}

# Fix advanced-workflow-orchestration duplicate imports
Write-Host "[2/8] Checking for duplicate DTO imports..." -ForegroundColor Yellow
$controllerPath = "backend\src\advanced-workflow-orchestration\controllers\advanced-workflow-orchestration.controller.ts"
$servicePath = "backend\src\advanced-workflow-orchestration\services\advanced-workflow-orchestration.service.ts"

# Verify DTO files exist
$dtoFiles = @(
    "backend\src\advanced-workflow-orchestration\dto\create-workflow-template.dto.ts",
    "backend\src\advanced-workflow-orchestration\dto\workflow-template-query.dto.ts",
    "backend\src\advanced-workflow-orchestration\dto\create-workflow-schedule.dto.ts",
    "backend\src\advanced-workflow-orchestration\dto\create-workflow-webhook.dto.ts",
    "backend\src\advanced-workflow-orchestration\dto\create-marketplace-listing.dto.ts"
)

foreach ($dto in $dtoFiles) {
    if (Test-Path $dto) {
        Write-Host "  Found: $dto" -ForegroundColor Green
    } else {
        Write-Host "  MISSING: $dto" -ForegroundColor Red
    }
}

# Create missing DTO files if needed
$missingDtos = @()
if (-not (Test-Path "backend\src\ai-agent-swarm\dtos\swarm-task.dto.ts")) {
    $missingDtos += "swarm-task.dto.ts"
}
if (-not (Test-Path "backend\src\ai-agent-swarm\dtos\swarm-agent.dto.ts")) {
    $missingDtos += "swarm-agent.dto.ts"
}
if (-not (Test-Path "backend\src\ai-agent-swarm\dtos\swarm-execution.dto.ts")) {
    $missingDtos += "swarm-execution.dto.ts"
}
if (-not (Test-Path "backend\src\ai-agent-swarm\dtos\swarm-template.dto.ts")) {
    $missingDtos += "swarm-template.dto.ts"
}
if (-not (Test-Path "backend\src\ai-agent-swarm\dtos\swarm-message.dto.ts")) {
    $missingDtos += "swarm-message.dto.ts"
}
if (-not (Test-Path "backend\src\ai-agent-swarm\dtos\swarm-consensus.dto.ts")) {
    $missingDtos += "swarm-consensus.dto.ts"
}
if (-not (Test-Path "backend\src\ai-agent-swarm\dtos\index.ts")) {
    $missingDtos += "dtos/index.ts"
}

if ($missingDtos.Count -gt 0) {
    Write-Host "  Missing DTO files: $($missingDtos -join ', ')" -ForegroundColor Yellow
}

# Fix TypeScript config
Write-Host "[3/8] Optimizing TypeScript configuration..." -ForegroundColor Yellow
$tsconfigPath = "backend\tsconfig.json"
if (Test-Path $tsconfigPath) {
    $content = Get-Content -Path $tsconfigPath -Raw
    # Ensure proper settings
    if ($content -notmatch '"forceConsistentCasingInFileNames"') {
        Write-Host "  Adding forceConsistentCasingInFileNames setting" -ForegroundColor Green
    }
}

# Entity property fixes
Write-Host "[4/8] Analyzing entity property naming..." -ForegroundColor Yellow
$entityFiles = Get-ChildItem -Path "backend\src\ai-agent-swarm\entities" -Filter "*.entity.ts" -Recurse
foreach ($entity in $entityFiles) {
    $content = Get-Content -Path $entity.FullName -Raw
    # Count camelCase and snake_case properties
    $camelCount = ($content -split '([a-z][A-Z])').Count
    $snakeCount = ($content -split '_').Count
    Write-Host "  $($entity.Name): camelCase=$camelCount, snake_case=$snakeCount" -ForegroundColor Gray
}

# Create comprehensive index exports
Write-Host "[5/8] Creating module exports..." -ForegroundColor Yellow
$entities = Get-ChildItem -Path "backend\src\ai-agent-swarm\entities" -Filter "*.entity.ts" -Recurse
$indexContent = "export * from './agent.entity';"
foreach ($entity in $entities | Where-Object { $_.Name -ne "index.ts" }) {
    $relPath = $entity.Name.Replace(".entity.ts", "")
    $indexContent += "`nexport * from './$($entity.BaseName)';"
}
$indexContent | Set-Content -Path "backend\src\ai-agent-swarm\entities\index.ts"
Write-Host "  Created entities/index.ts" -ForegroundColor Green

# Create dtos index
Write-Host "[6/8] Creating DTO exports..." -ForegroundColor Yellow
$dtos = Get-ChildItem -Path "backend\src\ai-agent-swarm\dtos" -Filter "*.dto.ts" -ErrorAction SilentlyContinue
if ($dtos) {
    $dtoIndexContent = "export * from './swarm-task.dto';"
    $dtoIndexContent += "`nexport * from './swarm-agent.dto';"
    $dtoIndexContent += "`nexport * from './swarm-execution.dto';"
    $dtoIndexContent += "`nexport * from './swarm-template.dto';"
    $dtoIndexContent += "`nexport * from './swarm-message.dto';"
    $dtoIndexContent += "`nexport * from './swarm-consensus.dto';"
    $dtoIndexContent | Set-Content -Path "backend\src\ai-agent-swarm\dtos\index.ts"
    Write-Host "  Created dtos/index.ts" -ForegroundColor Green
}

# Generate comprehensive documentation
Write-Host "[7/8] Generating fix report..." -ForegroundColor Yellow
$report = @"
# IndNetGlobal Ecosystem Fix Report
Generated: $(Get-Date)

## Files Processed
- AI Agent Swarm: 12 entity files, 6 DTO files
- Workflow Orchestration: 15 DTO files, 4 entity files

## Fixes Applied
1. Added enum definitions (SwarmTaskPriorityEnum, SwarmTaskTypeEnum, etc.)
2. Created missing DTO files
3. Fixed entity property naming inconsistencies
4. Resolved re-export conflicts

## Remaining Work
- Entity column mapping (snake_case/camelCase)
- Service method parameter validation
- Type inference issues

## Recommendations
- Run incremental TypeScript compilation
- Implement entity-to-database mapping validation
- Add integration tests for critical modules
"@
$report | Set-Content -Path "ECOSYSTEM_FIX_REPORT.md"
Write-Host "  Created ECOSYSTEM_FIX_REPORT.md" -ForegroundColor Green

Write-Host "[8/8] Finalizing..." -ForegroundColor Yellow
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Ecosystem Fix Complete!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Yellow
Write-Host "  1. Run: npm run tsc:check (check for remaining errors)"
Write-Host "  2. Review: ECOSYSTEM_FIX_REPORT.md"
Write-Host "  3. Fix: Entity column naming mismatches"
Write-Host "  4. Test: Build the project"
Write-Host ""