'use client';

import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  Building2, Compass, Crosshair, Factory, Globe2, Loader2, MapPin,
  Navigation, Route, Ruler, Search, Locate, ArrowRight, Radio, Satellite,
  ChevronDown, ChevronUp, X, Check, Send
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { OpenLayersMap, haversineKm } from '@/components/openlayers-map';
import type { OpenLayersLocation, MarkerKind } from '@/components/openlayers-map';
import { apiGet, apiPut, apiPost } from '@/lib/api';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { getAvatarGradient } from '@/lib/utils';
import { useSearchParams, useRouter } from 'next/navigation';
import { WorkspaceGeoListings } from '@/components/geo-listing-directory';
import { GeoRoutePlanner } from '@/components/geo-route-planner';
import { GeoLeadInbox } from '@/components/geo-lead-inbox';
import { GeoLocationExplorer } from '@/components/geo-location-explorer';

// ============================================================
// Types
// ============================================================

interface MapOrg {
  id: string;
  name: string;
  type: string;
  latitude: number | null;
  longitude: number | null;
  city: string | null;
  state: string | null;
  country: string | null;
  status: string;
  connection_status?: string;
  distance_km: number | null;
}

interface MapData {
  my_org: MapOrg;
  partners: MapOrg[];
}

interface NearbyOrg extends MapOrg {
  distance_km: number;
}


// ============================================================
// Page
// ============================================================

export default function WorkspaceGeoPage() {
  const { user } = useAuthStore();
  const canManageListings = Boolean(user && ['owner', 'workspace_owner', 'org_admin', 'procurement_manager', 'platform_admin', 'super_admin'].includes(user.role));
  const searchParams = useSearchParams();
  const router = useRouter();

  const mode = searchParams.get('mode');
  const companyIndex = searchParams.get('companyIndex') || 'profile';
  const queryLat = searchParams.get('lat');
  const queryLng = searchParams.get('lng');
  const queryName = searchParams.get('name') || 'Profile Location';

  // Map data
  const [mapData, setMapData] = useState<MapData | null>(null);
  const [loading, setLoading] = useState(true);

  // GPS
  const [gpsPosition, setGpsPosition] = useState<[number, number] | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState(0);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // My saved coordinates
  const [myCoords, setMyCoords] = useState<{ latitude: number | null; longitude: number | null; name?: string | null } | null>(null);
  const [savingCoords, setSavingCoords] = useState(false);

  // Modes
  const [locationMode, setSetLocationMode] = useState(mode === 'pick-coordinate');

  // Manual Location Inputs
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');

  // Selection
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Search
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [searchedLocations, setSearchedLocations] = useState<OpenLayersLocation[]>([]);
  const [listingLocations, setListingLocations] = useState<OpenLayersLocation[]>([]);

  // Nearby discovery
  const [nearbyOrgs, setNearbyOrgs] = useState<NearbyOrg[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyRadius, setNearbyRadius] = useState(100);
  const [nearbyRadiusUsed, setNearbyRadiusUsed] = useState(100);
  const [showNearby, setShowNearby] = useState(false);

  // Map config
  const [config, setConfig] = useState({ geoTile: 'osm', geoThickness: 2 });

  const loadConfig = () => {
    if (typeof window !== 'undefined') {
      setConfig({
        geoTile: localStorage.getItem('indnet_geo_tile') || 'osm',
        geoThickness: Number(localStorage.getItem('indnet_geo_thickness') || 2),
      });
    }
  };

  useEffect(() => {
    loadConfig();
    const handler = (e: Event) => {
      const ce = e as CustomEvent;
      if (ce.detail?.reset || ['geoTile', 'geoThickness'].includes(ce.detail?.key)) loadConfig();
    };
    window.addEventListener('indnet-ecosystem-update', handler);
    return () => window.removeEventListener('indnet-ecosystem-update', handler);
  }, []);

  // ============================================================
  // Fetch map data from backend
  // ============================================================

  const fetchMapData = useCallback(async () => {
    try {
      setLoading(true);
      const [mapRes, coordsRes] = await Promise.all([
        apiGet<MapData>('/private/iam/connections/map').catch(() => null),
        apiGet<{ latitude: number | null; longitude: number | null; name: string | null }>('/private/iam/organizations/my/coordinates').catch(() => null),
      ]);
      if (mapRes) setMapData(mapRes);
      if (coordsRes) setMyCoords(coordsRes);
    } catch {
      // silently handle
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMapData();
  }, [fetchMapData]);

  useEffect(() => {
    if (queryLat && queryLng) {
      setSelectedId('profile-loc');
    }
  }, [queryLat, queryLng]);

  // ============================================================
  // GPS Detection
  // ============================================================

  const detectGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('GPS not supported in this browser');
      toast.error('GPS not supported in this browser');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const accuracy = pos.coords.accuracy;
        // Reject guessed / estimated location (cell tower / network IP based lookup)
        // If accuracy is poor (typically > 150 meters), it suggests no hardware GPS is available.
        if (accuracy > 150) {
          setGpsLoading(false);
          setGpsPosition(null);
          setGpsAccuracy(0);
          const errorMsg = `GPS hardware not found: The returned location is guessed via network/cell tower (accuracy: ${Math.round(accuracy)}m). Accurate hardware GPS is required. Please enter coordinates manually.`;
          setGpsError(errorMsg);
          toast.error(errorMsg, { duration: 6000 });
          setShowManualForm(true); // Automatically expand the manual coordinate inputs
          return;
        }

        const coords: [number, number] = [pos.coords.longitude, pos.coords.latitude];
        setGpsPosition(coords);
        setGpsAccuracy(accuracy);
        setGpsLoading(false);
        setGpsError(null);
        toast.success(`Accurate GPS detected: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`);
      },
      (err) => {
        setGpsLoading(false);
        const msg = err.code === 1 ? 'GPS permission denied' : err.code === 2 ? 'GPS unavailable' : 'GPS timed out';
        setGpsError(msg);
        toast.error(msg);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }, []);

  // ============================================================
  // Save Company Location
  // ============================================================

  const saveCompanyLocation = useCallback(async (lat: number, lng: number) => {
    try {
      setSavingCoords(true);
      await apiPut('/private/iam/organizations/my/coordinates', { latitude: lat, longitude: lng });
      setMyCoords({ latitude: lat, longitude: lng });
      setSetLocationMode(false);
      toast.success(`Company location saved: ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      fetchMapData(); // refresh map
    } catch {
      toast.error('Failed to save location');
    } finally {
      setSavingCoords(false);
    }
  }, [fetchMapData]);

  const saveGpsAsCompany = useCallback(() => {
    if (gpsPosition) saveCompanyLocation(gpsPosition[1], gpsPosition[0]);
  }, [gpsPosition, saveCompanyLocation]);

  const handleMapClick = useCallback((coords: [number, number]) => {
    if (locationMode) {
      if (mode === 'pick-coordinate') {
        const targetLat = coords[1].toFixed(7);
        const targetLng = coords[0].toFixed(7);
        toast.success(`Location selected: ${targetLat}, ${targetLng}. Redirecting...`);
        setTimeout(() => {
          const targetTab = companyIndex.startsWith('user-loc') ? 'profile' : 'business';
          router.push(`/workspace/account?tab=${targetTab}&lat=${targetLat}&lng=${targetLng}&companyIndex=${companyIndex}`);
        }, 1000);
      } else {
        saveCompanyLocation(coords[1], coords[0]); // [lng,lat] to [lat,lng]
      }
    }
  }, [locationMode, mode, companyIndex, saveCompanyLocation, router]);



  // ============================================================
  // Nominatim Search
  // ============================================================

  useEffect(() => {
    if (query.trim().length < 3) { setSuggestions([]); return; }
    const isAlreadySelected = searchedLocations.some(item => item.title === query);
    if (isAlreadySelected) return;

    const controller = new AbortController();
    let active = true;
    const t = setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const res = await apiGet<{
          lat: number;
          lng: number;
          formatted_address: string;
          components?: Record<string, string>;
        }>('/geo/geocode', { address: query.trim() }, { signal: controller.signal });
        if (!active) return;
        if (res && Number.isFinite(res.lat) && Number.isFinite(res.lng) && res.formatted_address) {
          setSuggestions([{
            place_id: `geo-${res.lat.toFixed(5)}-${res.lng.toFixed(5)}`,
            display_name: res.formatted_address,
            address: res.components || {},
            type: 'location',
            lat: String(res.lat),
            lon: String(res.lng),
          }]);
        } else {
          setSuggestions([]);
        }
      } catch {
        if (active) setSuggestions([]);
      } finally {
        if (active) setLoadingSuggestions(false);
      }
    }, 450);

    return () => {
      active = false;
      controller.abort();
      clearTimeout(t);
    };
  }, [query, searchedLocations]);

  const handleSelectSuggestion = (place: any) => {
    const shortTitle = place.display_name.split(',')[0];
    const stateName = place.address?.state || place.address?.country || 'Global';
    const placeId = `searched-${place.place_id}`;
    const newLoc: OpenLayersLocation = {
      id: placeId,
      title: shortTitle,
      type: place.type ? place.type.charAt(0).toUpperCase() + place.type.slice(1) : 'Location',
      region: stateName,
      size: 'Searched',
      leads: 0,
      status: 'New',
      coordinates: [parseFloat(place.lon), parseFloat(place.lat)],
      markerKind: 'searched',
    };
    setQuery(shortTitle);
    setSuggestions([]);
    setSearchedLocations(prev => [newLoc, ...prev.filter(l => l.id !== placeId)]);
    setSelectedId(placeId);
  };

  const handleProductSearch = async (productId: string) => {
    try {
      setLoading(true);
      const productData = await apiGet<any>(`/public/catalog/products/${productId}`);
      if (!productData) {
        toast.error('Product not found by this ID');
        return;
      }
      
      const orgId = productData.organization_id || productData.organization?.id;
      if (!orgId) {
        toast.error('Supplier not found for this product');
        return;
      }

      const profileData = await apiGet<any>(`/orgs/${orgId}`);
      if (!profileData) {
        toast.error('Supplier profile details not found');
        return;
      }

      const locationsList = productData.locations || [];
      const resolvedList: OpenLayersLocation[] = [];

      const displayAddresses = [...(profileData.addresses || [])];
      const hasHq = displayAddresses.some(
        (a: any) => a.is_primary || a.address_type?.toLowerCase() === 'headquarters' || a.type?.toLowerCase() === 'primary'
      );
      
      let hqVirtualItem: any = null;
      if (!hasHq && profileData.latitude != null && profileData.longitude != null) {
        hqVirtualItem = {
          id: `prod-loc-hq`,
          title: `${productData.name} - Headquarters`,
          type: 'Headquarters',
          region: profileData.city || 'Primary Location',
          coordinates: [parseFloat(profileData.longitude), parseFloat(profileData.latitude)],
          markerKind: 'searched' as MarkerKind,
          size: productData.name,
          leads: 1,
          status: 'In Stock',
        };
      }

      if (locationsList.length === 0 || locationsList.includes('hq-virtual')) {
        if (hqVirtualItem) resolvedList.push(hqVirtualItem);
        const primaryAddr = displayAddresses.find((a: any) => a.is_primary || a.address_type?.toLowerCase() === 'headquarters');
        if (primaryAddr && primaryAddr.latitude != null && primaryAddr.longitude != null) {
          resolvedList.push({
            id: `prod-loc-${primaryAddr.id}`,
            title: `${productData.name} - Headquarters`,
            type: primaryAddr.address_type || 'Headquarters',
            region: primaryAddr.city || '',
            coordinates: [parseFloat(primaryAddr.longitude), parseFloat(primaryAddr.latitude)],
            markerKind: 'searched' as MarkerKind,
            size: productData.name,
            leads: 1,
            status: 'In Stock',
          });
        }
      }

      locationsList.forEach((locId: string) => {
        if (locId === 'hq-virtual') {
          if (hqVirtualItem) resolvedList.push(hqVirtualItem);
          return;
        }

        const addr = displayAddresses.find((a: any) => a.id === locId);
        if (addr && addr.latitude != null && addr.longitude != null) {
          resolvedList.push({
            id: `prod-loc-${addr.id}`,
            title: `${productData.name} - ${addr.address_type || 'Branch'}`,
            type: addr.address_type || 'Branch',
            region: addr.city || '',
            coordinates: [parseFloat(addr.longitude), parseFloat(addr.latitude)],
            markerKind: 'searched' as MarkerKind,
            size: productData.name,
            leads: 1,
            status: 'In Stock',
          });
          return;
        }

        if (profileData.associated_companies) {
          const comp = profileData.associated_companies.find((c: any) => c.id === locId);
          if (comp && comp.latitude != null && comp.longitude != null) {
            resolvedList.push({
              id: `prod-loc-${comp.id}`,
              title: `${productData.name} - ${comp.name}`,
              type: 'Associated Branch Site',
              region: comp.location_name || '',
              coordinates: [parseFloat(comp.longitude), parseFloat(comp.latitude)],
              markerKind: 'searched' as MarkerKind,
              size: productData.name,
              leads: 1,
              status: 'In Stock',
            });
          }
        }
      });

      if (resolvedList.length === 0) {
        toast.info('This product has no branch coordinates mapped');
        return;
      }

      setSearchedLocations(resolvedList);
      setSelectedId(resolvedList[0].id);
      toast.success(`Found product "${productData.name}" at ${resolvedList.length} locations. Mapped successfully!`);
    } catch {
      toast.error('Failed to locate product locations');
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // Nearby Discovery
  // ============================================================

  const discoverNearby = useCallback(async () => {
    const lat = gpsPosition ? gpsPosition[1] : myCoords?.latitude;
    const lng = gpsPosition ? gpsPosition[0] : myCoords?.longitude;
    // 0 is a valid coordinate (equator / prime meridian); only null/undefined
    // means "location not set".
    if (lat == null || lng == null) { toast.error('Set your GPS or company location first'); return; }
    try {
      setNearbyLoading(true);
      const radius = nearbyRadius;
      const res = await apiGet<{ results: NearbyOrg[]; total: number }>(`/private/iam/organizations/nearby?lat=${lat}&lng=${lng}&radius=${radius}`);
      setNearbyOrgs(res.results || []);
      setNearbyRadiusUsed(radius);
      setShowNearby(true);
      if ((res.results || []).length === 0) toast.info('No organizations found nearby');
    } catch { toast.error('Failed to search nearby'); } finally { setNearbyLoading(false); }
  }, [gpsPosition, myCoords, nearbyRadius]);

  // ============================================================
  // Build map locations
  // ============================================================

  const mapLocations = useMemo<OpenLayersLocation[]>(() => {
    const locs: OpenLayersLocation[] = [];

    // My org
    if (mapData?.my_org?.latitude != null && mapData?.my_org?.longitude != null) {
      locs.push({
        id: mapData.my_org.id,
        title: mapData.my_org.name + ' (You)',
        type: mapData.my_org.type || 'Organization',
        region: [mapData.my_org.city, mapData.my_org.state].filter(Boolean).join(', ') || 'HQ',
        coordinates: [Number(mapData.my_org.longitude), Number(mapData.my_org.latitude)],
        markerKind: 'my-org',
        status: 'Active',
      });
    }

    // Fallback: the map payload can fail or omit coordinates while the saved
    // company coordinates are still available. Keep the HQ pin visible so the
    // map always opens on the organisation instead of an empty region.
    if (
      !locs.some((l) => l.markerKind === 'my-org') &&
      myCoords?.latitude != null &&
      myCoords?.longitude != null
    ) {
      locs.push({
        id: 'my-hq',
        title: (myCoords.name || 'My Organization') + ' (You)',
        type: 'Organization',
        region: 'HQ',
        coordinates: [Number(myCoords.longitude), Number(myCoords.latitude)],
        markerKind: 'my-org',
        status: 'Active',
      });
    }

    // Connected partners
    if (mapData?.partners) {
      mapData.partners.forEach((p) => {
        if (p.latitude != null && p.longitude != null) {
          locs.push({
            id: p.id,
            title: p.name,
            type: p.type || 'Partner',
            region: [p.city, p.state].filter(Boolean).join(', ') || 'Location',
            coordinates: [Number(p.longitude), Number(p.latitude)],
            markerKind: 'connected',
            status: 'Mapped',
            distance_km: p.distance_km,
          });
        }
      });
    }

    // Nearby (not connected)
    if (showNearby) {
      nearbyOrgs.forEach((n) => {
        if (n.latitude != null && n.longitude != null && !locs.some((l) => l.id === n.id)) {
          locs.push({
            id: n.id,
            title: n.name,
            type: n.type || 'Nearby',
            region: [n.city, n.state].filter(Boolean).join(', ') || '',
            coordinates: [Number(n.longitude), Number(n.latitude)],
            markerKind: 'nearby',
            status: 'New',
            distance_km: n.distance_km,
          });
        }
      });
    }

    // Searched
    locs.push(...searchedLocations, ...listingLocations);

    // Profile Location click-through
    if (queryLat && queryLng) {
      locs.push({
        id: 'profile-loc',
        title: queryName,
        type: 'Profile Location',
        region: 'Ecosystem',
        coordinates: [parseFloat(queryLng), parseFloat(queryLat)],
        markerKind: 'searched',
        status: 'Active',
      });
    }

    return locs;
  }, [mapData, myCoords, searchedLocations, listingLocations, nearbyOrgs, showNearby, queryLat, queryLng, queryName]);

  // Directory list (sidebar)
  const directoryList = useMemo(() => {
    const list = mapLocations.filter(l => l.markerKind !== 'searched');
    if (query.trim()) {
      return list.filter(l =>
        `${l.title} ${l.type} ${l.region}`.toLowerCase().includes(query.toLowerCase()),
      );
    }
    return list;
  }, [mapLocations, query]);

  // ============================================================
  // Render
  // ============================================================

  return (
    <div className="intelligence-workspace geo-workspace space-y-3 pb-4">
      <Toaster position="top-right" richColors />

      {/* Pick Coordinate Mode Banner */}
      {mode === 'pick-coordinate' && (
        <div className="bg-emerald-600 border border-emerald-500 text-white px-4 py-3 rounded-none shadow-lg flex items-center justify-between gap-4 animate-pulse relative z-20">
          <div className="flex items-center gap-2">
            <Crosshair className="w-5 h-5 shrink-0" />
            <div className="text-xs">
              <p className="font-bold text-white">Coordinate Selection Active</p>
              <p className="opacity-90">Click anywhere on the map to set coordinates and return to your profile.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const targetTab = companyIndex.startsWith('user-loc') ? 'profile' : 'business';
              const params = new URLSearchParams({
                tab: targetTab,
                companyIndex,
                restoreDraft: '1',
              });
              router.push(`/workspace/account?${params.toString()}`);
            }}
            className="rounded-none bg-white text-emerald-700 hover:bg-slate-50 font-extrabold text-[10px] h-7 px-3.5 shrink-0 transition-colors uppercase tracking-wider"
          >
            Cancel
          </button>
        </div>
      )}

      <header className="intelligence-heading flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-blue-700"><Globe2 className="h-3.5 w-3.5" /> Geo Commerce</div>
          <h1 className="text-xl font-bold text-slate-900">Location intelligence</h1>
          <p className="mt-0.5 text-sm text-slate-600">Explore company locations, nearby partners and location enquiries.</p>
        </div>
        {mode !== 'pick-coordinate' && <nav aria-label="Geo Commerce sections" className="intelligence-nav flex flex-wrap gap-2">
          <a href="#geo-map" className="border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Explore map</a>
          <a href="#location-explorer" className="border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Location listings</a>
          {canManageListings && <a href="#geo-operations" className="border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Listings & enquiries</a>}
        </nav>}
      </header>

      {/* Controls Bar */}
      <Card variant="premium" padding={false} className="intelligence-panel intelligence-search relative z-20 rounded-none border-slate-200 p-3">
        <div className="mb-2 flex items-center gap-2"><span className="rounded-md bg-blue-50 p-1.5 text-blue-700"><Search className="h-5 w-5" /></span><div><h2 className="text-base font-bold text-slate-900">Explore locations</h2><p className="text-sm text-slate-600">Search a place or use coordinates to set your company location.</p></div></div>
        <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
          {/* Search */}
          <div className="relative w-full">
            <Input
              className="rounded-md py-1.5 text-sm"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              leftIcon={<Search className="w-4 h-4" />}
              placeholder="Search place, city, company, or Product ID..."
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const val = query.trim();
                  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
                  if (isUuid) {
                    handleProductSearch(val);
                  }
                }
              }}
            />
            {suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-border rounded-lg shadow-lg z-30 max-h-60 overflow-y-auto">
                {suggestions.map((place) => (
                  <button
                    key={place.place_id}
                    onClick={() => handleSelectSuggestion(place)}
                    className="w-full text-left px-4 py-2.5 text-xs text-text hover:bg-primary-50 transition-colors border-b border-border last:border-b-0 block leading-tight"
                  >
                    <span className="font-semibold block">{place.display_name.split(',')[0]}</span>
                    <span className="text-[10px] text-text-muted">{place.display_name}</span>
                  </button>
                ))}
              </div>
            )}
            {loadingSuggestions && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-[10px] text-text-muted font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-primary-600" />
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={detectGps}
              disabled={gpsLoading}
              className={`px-3 py-2 text-xs font-semibold rounded-md border flex items-center gap-1.5 transition-colors ${gpsPosition ? 'bg-blue-50 text-blue-700 border-blue-300' : 'bg-white text-text-muted border-border hover:border-blue-300 hover:text-blue-600'}`}
            >
              {gpsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
              {gpsPosition ? 'GPS Active' : 'Detect GPS'}
            </button>

            <button
              onClick={() => { setSetLocationMode(!locationMode); }}
              className={`px-3 py-2 text-xs font-semibold rounded-md border flex items-center gap-1.5 transition-colors ${locationMode ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'bg-white text-text-muted border-border hover:border-emerald-300 hover:text-emerald-600'}`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              {locationMode ? 'Click Map...' : 'Set Location'}
            </button>

            <button
              onClick={() => { setShowManualForm(!showManualForm); }}
              className={`px-3 py-2 text-xs font-semibold rounded-md border flex items-center gap-1.5 transition-colors ${showManualForm ? 'bg-purple-50 text-purple-700 border-purple-300' : 'bg-white text-text-muted border-border hover:border-purple-300 hover:text-purple-600'}`}
            >
              <MapPin className="w-3.5 h-3.5" />
              {showManualForm ? 'Hide Manual Inputs' : 'Enter Lat/Lng'}
            </button>
          </div>
        </div>

        {/* Manual Coordinates Form */}
        {showManualForm && (
          <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-3 flex-wrap relative z-10">
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold text-text">Latitude:</label>
              <Input
                type="number"
                step="any"
                placeholder="e.g. 19.0760"
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
                className="w-32 h-8 text-xs"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold text-text">Longitude:</label>
              <Input
                type="number"
                step="any"
                placeholder="e.g. 72.8777"
                value={manualLng}
                onChange={(e) => setManualLng(e.target.value)}
                className="w-32 h-8 text-xs"
              />
            </div>
            <Button
              size="sm"
              disabled={savingCoords || !manualLat || !manualLng}
              onClick={async () => {
                const lat = parseFloat(manualLat);
                const lng = parseFloat(manualLng);
                if (isNaN(lat) || lat < -90 || lat > 90) {
                  toast.error('Invalid latitude (must be between -90 and 90)');
                  return;
                }
                if (isNaN(lng) || lng < -180 || lng > 180) {
                  toast.error('Invalid longitude (must be between -180 and 180)');
                  return;
                }
                await saveCompanyLocation(lat, lng);
                setShowManualForm(false);
              }}
              className="h-8 text-xs font-semibold px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {savingCoords ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Save Location'}
            </Button>
          </div>
        )}

        {/* GPS Info Bar */}
        {(gpsPosition || myCoords?.latitude) && (
          <div className="mt-3 flex items-center gap-4 flex-wrap text-[11px]">
            {gpsPosition && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-1 text-blue-700 font-medium">
                <Radio className="w-3 h-3" />
                GPS: {gpsPosition[1].toFixed(5)} N, {gpsPosition[0].toFixed(5)} E
                {gpsAccuracy > 0 && <span className="text-blue-400">(+/-{Math.round(gpsAccuracy)}m)</span>}
                <button onClick={saveGpsAsCompany} disabled={savingCoords} className="ml-1 underline hover:text-blue-900" title="Save as company HQ">
                  {savingCoords ? <Loader2 className="w-3 h-3 animate-spin inline" /> : 'Save as HQ'}
                </button>
              </span>
            )}
            {myCoords?.latitude != null && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-emerald-700 font-medium">
                <MapPin className="w-3 h-3" />
                HQ: {Number(myCoords.latitude).toFixed(5)} N, {Number(myCoords.longitude).toFixed(5)} E
              </span>
            )}
          </div>
        )}
      </Card>

      {/* Main Grid */}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1.8fr)_minmax(15rem,0.8fr)]">
        {/* Company directory */}
        <div className="order-2 space-y-2">
          <div><h2 className="text-base font-bold text-slate-900">Company directory</h2><p className="mt-1 text-sm text-slate-600">Select a company to locate it on the map.</p></div>
          {/* Quick Stats */}
          <div className="grid grid-cols-3 gap-2">
            <Card variant="premium" padding={false} className="rounded-none p-2 text-center">
              <p className="text-[10px] text-text-muted font-medium">Partners</p>
              <p className="text-lg font-bold text-primary-700">{mapData?.partners?.length ?? 0}</p>
            </Card>
            <Card variant="premium" padding={false} className="rounded-none p-2 text-center">
              <p className="text-[10px] text-text-muted font-medium">On Map</p>
              <p className="text-lg font-bold text-blue-700">{mapLocations.filter(l => l.markerKind !== 'searched').length}</p>
            </Card>
            <Card variant="premium" padding={false} className="rounded-none p-2 text-center">
              <p className="text-[10px] text-text-muted font-medium">Nearby</p>
              <p className="text-lg font-bold text-violet-700">{nearbyOrgs.length}</p>
            </Card>
          </div>

          {/* Company List */}
          <div className="max-h-[38rem] overflow-y-auto space-y-2 pr-1">
            {loading && (
              <Card variant="premium" className="flex items-center gap-3 p-4">
                <Loader2 className="w-5 h-5 animate-spin text-primary-600" />
                <span className="text-sm text-text-muted">Loading ecosystem...</span>
              </Card>
            )}

            {!loading && directoryList.length === 0 && (
              <Card variant="premium" className="p-4 text-center">
                <MapPin className="w-8 h-8 mx-auto text-text-muted/30 mb-2" />
                <p className="text-sm font-medium text-text-muted">No companies on map yet</p>
                <p className="text-xs text-text-muted/70 mt-1">Set your GPS or connect with partners to see pins</p>
              </Card>
            )}

            {directoryList.map((loc) => {
              const isSelected = selectedId === loc.id;
              const kindLabel = loc.markerKind === 'my-org' ? 'Your HQ' : loc.markerKind === 'connected' ? 'Partner' : loc.markerKind === 'nearby' ? 'Nearby' : loc.type;
              const kindColor = loc.markerKind === 'my-org' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : loc.markerKind === 'connected' ? 'bg-blue-50 text-blue-700 border-blue-200' : loc.markerKind === 'nearby' ? 'bg-violet-50 text-violet-700 border-violet-200' : 'bg-gray-50 text-gray-600 border-gray-200';

              return (
                <Card
                  key={loc.id}
                  hover
                  variant="premium"
                  padding={false}
                  className={`rounded-none p-2.5 cursor-pointer transition-all ${isSelected ? 'border-2 border-primary-500 shadow-md ring-1 ring-primary-500/20' : ''}`}
                  onClick={() => setSelectedId(loc.id)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-md flex items-center justify-center text-xs font-bold shrink-0 ${getAvatarGradient(loc.title)}`}
                      >
                        {loc.title.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-semibold text-text truncate">{loc.title}</h4>
                        <p className="text-[10px] text-text-muted truncate">{loc.region}</p>
                      </div>
                    </div>
                    <span className={`shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded border ${kindColor}`}>{kindLabel}</span>
                  </div>
                  {loc.distance_km != null && (
                    <div className="mt-2 flex items-center gap-1 text-[10px] text-text-muted">
                      <Route className="w-3 h-3" />
                      <span className="font-semibold text-primary-600">{loc.distance_km} km</span> from you
                    </div>
                  )}
                </Card>
              );
            })}
          </div>

          {/* Nearby Discovery */}
          <Card variant="premium" padding={false} className="rounded-none p-3">
            <button
              onClick={() => setShowNearby(!showNearby)}
              className="w-full flex items-center justify-between"
            >
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-violet-600" />
                <span className="text-sm font-semibold text-text">Discover Nearby</span>
              </div>
              {showNearby ? <ChevronUp className="w-4 h-4 text-text-muted" /> : <ChevronDown className="w-4 h-4 text-text-muted" />}
            </button>
            {showNearby && (
              <div className="mt-3 space-y-3">
                <div>
                  <label className="text-[10px] text-text-muted font-medium block mb-1">Radius: {nearbyRadius} km</label>
                  <input
                    type="range"
                    min={10}
                    max={500}
                    step={10}
                    value={nearbyRadius}
                    onChange={(e) => setNearbyRadius(Number(e.target.value))}
                    className="w-full accent-violet-600"
                  />
                  <div className="flex justify-between text-[9px] text-text-muted mt-0.5">
                    <span>10 km</span><span>250 km</span><span>500 km</span>
                  </div>
                </div>
                <button
                  onClick={discoverNearby}
                  disabled={nearbyLoading}
                  className="w-full px-3 py-2 text-xs font-semibold rounded-md bg-violet-600 text-white hover:bg-violet-700 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  {nearbyLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Locate className="w-3.5 h-3.5" />}
                  Find Nearby Companies
                </button>
                {nearbyOrgs.length > 0 && (
                  <p className="text-[10px] text-violet-600 font-medium">
                    Found {nearbyOrgs.length} organization{nearbyOrgs.length > 1 ? 's' : ''} within {nearbyRadiusUsed} km
                  </p>
                )}
              </div>
            )}
          </Card>
        </div>

        {/* Right: Map */}
        <div id="geo-map" className="order-1 scroll-mt-20">
        <Card variant="premium" padding={false} className="intelligence-panel intelligence-map-panel rounded-none border-slate-200 p-3">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Interactive map</p>
              <h2 className="mt-1 text-base font-bold text-slate-900">Ecosystem map</h2>
            </div>
            <div className="flex items-center gap-2">
              {gpsError && (
                <span className="text-[10px] text-red-500 font-medium">{gpsError}</span>
              )}
              <Globe2 className="w-4 h-4 text-primary-600" />
            </div>
          </div>
          <OpenLayersMap
            locations={mapLocations}
            selectedId={selectedId}
            onSelect={(loc) => {
              setSelectedId(loc.id);
              if (loc.id.startsWith('listing-')) {
                document.getElementById(loc.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
            }}
            onMapClick={handleMapClick}
            heightClassName="h-[22rem] sm:h-[28rem]"
            gpsPosition={gpsPosition}
            gpsAccuracy={gpsAccuracy}
            setLocationMode={locationMode}
            showCorridor={true}
          />

          {/* Legend */}
          <div className="mt-3 flex items-center gap-4 flex-wrap text-[10px]">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block ring-2 ring-emerald-200" /> Your HQ</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block ring-2 ring-blue-200" /> Connected Partners</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-violet-500 inline-block ring-2 ring-violet-200" /> Nearby Orgs</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block ring-2 ring-amber-200" /> Searched</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-400 inline-block ring-2 ring-blue-100 animate-pulse" /> GPS</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-slate-400 inline-block ring-2 ring-slate-200" /> Showcase</span>
          </div>
        </Card>
        </div>
      </div>
      {mode !== 'pick-coordinate' && <GeoLocationExplorer onLocationsChange={setListingLocations}
        selectedId={selectedId} onSelect={setSelectedId} />}
      {mode !== 'pick-coordinate' && canManageListings && <section id="geo-operations" className="scroll-mt-20 space-y-4">
        <div className="border-t border-slate-200 pt-5"><p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Workspace operations</p>
          <h2 className="mt-1 text-lg font-bold text-slate-900">Listings and enquiries</h2>
          <p className="mt-1 text-sm text-slate-600">Manage published locations and follow up with interested buyers.</p>
        </div>
        <GeoRoutePlanner />
        <WorkspaceGeoListings />
        <GeoLeadInbox />
      </section>}
    </div>
  );
}

