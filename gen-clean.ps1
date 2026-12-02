$src = "C:\Users\MANOJ\Downloads\IndNetGlobal/backend/src"
$broken = @("advanced-analytics-platform","advanced-reporting","ai-agent-orchestration","ai-content-generation","auction","bank-reconciliation","blockchain-provenance","business-intelligence","calendar","carbon-accounting","cash-flow-optimization","compliance","crm","developer-platform","digital-assets","document-intelligence","escrow","esg","expenses","field-service","financial-management","forecasting","freight","gdpr","generative-ai","geo-commerce","integration-connectors","integration-hub","iot-edge","iot-monitoring","knowledge-graph","marketplace-advanced","mes","mobile-api","oidc","planning","predictive-maintenance","regulatory","requisition","reviews","security-center","spend-analytics","sso-saml","storage","supply-chain-digital-twin","sustainability","trace-errors","vector-search","vendor-portal","wallet","warranty","whitelabel","workflow-engine","zero-trust-security")
$all = Get-ChildItem -Path $src -Directory | Where-Object { $_.Name -notlike "*spec*" } | Select-Object -ExpandProperty Name
$clean = $all | Where-Object { $broken -notcontains $_ }
$clean = $clean | Sort-Object
write-host "TOTAL MODULES: $($all.Count)"
write-host "BROKEN (excluded): $($broken.Count)"
write-host "CLEAN (wired): $($clean.Count)"
write-host "--- CLEAN LIST ---"
$clean | ForEach-Object { write-host $_ }
