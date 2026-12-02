$path = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\advanced-analytics-platform\entities\advanced-analytics.entity.ts'
$lines = [System.IO.File]::ReadAllLines($path)

$payload = @'
  @Column({ name: 'dashboard_id', type: 'uuid', nullable: true })
  dashboardId: string;

  @ManyToOne(() => AnalyticsDashboard, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: AnalyticsDashboard;

  @Column({ name: 'widget_id', type: 'uuid', nullable: true })
  widgetId: string;
'@ -split "`r?`n"

$out = New-Object System.Collections.Generic.List[string]
for ($i = 0; $i -lt $lines.Count; $i++) {
  $out.Add($lines[$i])
  if ($lines[$i] -match '^  dataset: AnalyticsDataset;$') {
    $out.Add('')
    foreach ($p in $payload) { $out.Add($p) }
  }
}
[System.IO.File]::WriteAllLines($path, $out.ToArray())
"inserted at dataset relation; file now $($out.Count) lines"