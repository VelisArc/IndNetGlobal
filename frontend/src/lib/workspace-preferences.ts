// Browser-facing preferences are cached so the workspace shell and maps can
// apply them immediately. The signed-in user's server preferences are authoritative.
const preferences = {
  mapTheme: { storage: 'indnet_map_theme', values: ['standard', 'topographic', 'streets', 'satellite'], fallback: 'standard' },
  defaultZoom: { storage: 'indnet_default_zoom', values: ['focused', 'balanced', 'wide'], fallback: 'balanced' },
  markerClustering: { storage: 'indnet_marker_clustering', values: [true, false], fallback: true },
  layoutDensity: { storage: 'indnet_layout_density', values: ['cozy', 'compact'], fallback: 'cozy' },
  pageTransitions: { storage: 'indnet_page_transitions', values: ['fluid', 'instant'], fallback: 'fluid' },
  soundAlerts: { storage: 'indnet_sound_alerts', values: [true, false], fallback: true },
} as const;

export function snapshotWorkspacePreferences(): Record<string, string | null> {
  const snapshot: Record<string, string | null> = {};
  try {
    for (const entry of Object.values(preferences)) snapshot[entry.storage] = localStorage.getItem(entry.storage);
  } catch { /* Storage may be unavailable. */ }
  return snapshot;
}

export function applyWorkspacePreferences(server: Record<string, unknown>, before: Record<string, string | null>) {
  for (const [key, entry] of Object.entries(preferences)) {
    const candidate = server[key];
    const value = (entry.values as readonly unknown[]).includes(candidate) ? candidate : entry.fallback;
    try {
      const current = localStorage.getItem(entry.storage);
      // Preserve changes made in this tab while the initial request was pending.
      if (current !== before[entry.storage] || current === String(value)) continue;
      localStorage.setItem(entry.storage, String(value));
      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { key, value } }));
    } catch { /* The workspace remains usable without browser storage. */ }
  }
}
