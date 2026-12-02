$path = "C:\Users\MANOJ\Downloads\IndNetGlobal/backend/src/app.module.ts"
$lines = Get-Content $path

# directory -> module name mapping for broken modules
$brokenMap = @{
    "ai-agent-orchestration" = "AiAgentOrchestrationModule";
    "ai-content-generation" = "AiContentGenerationModule";
    "ai-procurement-intelligence" = "AiProcurementIntelligenceModule";
    "blockchain-provenance" = "BlockchainProvenanceModule";
    "business-intelligence" = "BiModule";
    "carbon-accounting" = "CarbonAccountingModule";
    "expenses" = "ExpensesModule";
    "feature-experiments" = "FeatureExperimentsModule";
    "field-service" = "FieldServiceModule";
    "financial-management" = "FinancialManagementModule";
    "freight" = "FreightModule";
    "fx-management" = "FxManagementModule";
    "geo-commerce" = "GeoCommerceModule";
    "integration-hub" = "IntegrationHubModule";
    "iot-edge" = "IotEdgeModule";
    "marketplace-network" = "MarketplaceNetworkModule";
    "mes" = "MesModule";
    "mobile-api" = "MobileApiModule";
    "public-marketplace" = "PublicMarketplaceModule";
    "revenue-recognition" = "RevenueRecognitionModule";
    "security-center" = "SecurityCenterModule";
    "sso-saml" = "SsoSamlModule";
    "warehouse-execution" = "WarehouseExecutionModule";
    "warehouse-management" = "WarehouseManagementModule";
    "workflow-engine" = "WorkflowEngineModule";
    "zero-trust-security" = "ZeroTrustSecurityModule";
    "oidc" = "OidcModule";
    "whitelabel" = "WhitelabelModule";
    "calendar" = "CalendarModule";
    "digital-assets" = "DigitalAssetsModule";
    "process-mining" = "ProcessMiningModule";
    "realtime-analytics" = "RealtimeAnalyticsModule";
    "stripe-connect" = "StripeConnectModule";
}

$out = @()
$removedImports = 0
$removedArray = 0
$seenAiProcurement = $false

foreach ($line in $lines) {
    $trim = $line.Trim()

    # Skip duplicate AiProcurementIntelligence import (keep first occurrence only)
    if ($trim -like "import { AiProcurementIntelligenceModule }*") {
        if ($seenAiProcurement) { $removedImports++; continue }
        $seenAiProcurement = $true
    }

    # Remove import lines that reference a broken module directory path
    $isBrokenImport = $false
    foreach ($dir in $brokenMap.Keys) {
        if ($trim -like "*from './$dir/*" -or $trim -like "*from '../$dir/*") {
            $isBrokenImport = $true
            break
        }
    }
    if ($isBrokenImport) { $removedImports++; continue }

    # Remove array entries for broken modules: "    XxxModule," (whitespace trimmed)
    $isBrokenArray = $false
    foreach ($modName in $brokenMap.Values) {
        if ($trim -eq "$modName,") { $isBrokenArray = $true; break }
        if ($trim -eq $modName) { $isBrokenArray = $true; break }
    }
    if ($isBrokenArray) { $removedArray++; continue }

    $out += $line
}

Set-Content $path $out
write-host "Removed imports: $removedImports, array entries: $removedArray"
