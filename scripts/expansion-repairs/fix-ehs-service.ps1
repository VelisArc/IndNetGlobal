<#
  The EHS service was written against an older AuditService (actor_id/entity_id)
  and an older WebhooksService#dispatchEvent(2 args). Both APIs changed shape:
  AuditService now takes actor_user_id/resource_id and dispatchEvent takes
  (orgId, eventType, data). Rewrite the call sites to the current contracts.
  Also drop the evidence_url key, which no longer exists on the finding DTO.
#>

$path = 'C:\Users\MANOJ\Downloads\IndNetGlobal\backend\src\ehs-management\ehs-management.service.ts'
$lines = [System.IO.File]::ReadAllLines($path)

$out = New-Object System.Collections.Generic.List[string]
for ($i = 0; $i -lt $lines.Count; $i++) {
  $l = $lines[$i]

  # evidence_url is not on the DTO any more
  if ($l -match "^\s+evidence_url: f\.evidence_url \?\? '',$") {
    $out.Add('        evidence_urls: [],')
    continue
  }

  # audit field renames
  if ($l -match "^\s+actor_id: (.*),$") {
    $out.Add("      actor_user_id: $($Matches[1]),")
    continue
  }
  if ($l -match "^\s+entity_type: (.*),$") {
    $out.Add("      resource_type: $($Matches[1]),")
    continue
  }
  if ($l -match "^\s+entity_id: (.*),$") {
    $out.Add("      resource_id: $($Matches[1]),")
    continue
  }
  if ($l -match "^\s+actor_name: (.*),$") {
    continue
  }

  # webhook dispatch: 2 args -> 3
  if ($l -match "^\s+await this\.webhooks\?\.dispatchEvent\?\.\((.*),$") {
    $out.Add('    await this.webhooks?.dispatchEvent?.(')
    $out.Add('      organizationId,')
    $out.Add("      $($Matches[1]),")
    # the following line is the payload object; keep it
    continue
  }

  $out.Add($l)
}

# The rewritten dispatchEvent now needs its payload object re-parented: the line
# after the new `organizationId,` entry is the event type (a string), and the
# object literal follows on the next line. Leave that shape as-is — it already
# matches (orgId, eventType, data).

[System.IO.File]::WriteAllLines($path, $out.ToArray())
"patched: $($out.Count) lines"