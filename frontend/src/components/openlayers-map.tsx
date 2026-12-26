'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Feature from 'ol/Feature';
import GeoJSON from 'ol/format/GeoJSON';
import LineString from 'ol/geom/LineString';
import Point from 'ol/geom/Point';
import { circular as circularPolygon } from 'ol/geom/Polygon';
import OlMap from 'ol/Map';
import View from 'ol/View';
import { defaults as defaultControls } from 'ol/control/defaults';
import { boundingExtent, isEmpty } from 'ol/extent';
import TileLayer from 'ol/layer/Tile';
import VectorLayer from 'ol/layer/Vector';
import { fromLonLat, toLonLat } from 'ol/proj';
import OSM from 'ol/source/OSM';
import XYZ from 'ol/source/XYZ';
import VectorSource from 'ol/source/Vector';
import Cluster from 'ol/source/Cluster';
import { Circle as CircleStyle, Fill, Stroke, Style, Text } from 'ol/style';
import type { FeatureLike } from 'ol/Feature';

import { Crosshair, LocateFixed, Maximize2, Minimize2, Navigation } from 'lucide-react';

// ============================================================
// Types
// ============================================================

export type MarkerKind = 'my-org' | 'connected' | 'searched' | 'gps' | 'nearby' | 'default';

export interface OpenLayersLocation {
  id: string;
  title: string;
  type: string;
  region: string;
  coordinates: [number, number]; // [lng, lat]
  status?: string;
  size?: string;
  leads?: number;
  markerKind?: MarkerKind;
  distance_km?: number | null;
}

interface OpenLayersMapProps {
  locations: OpenLayersLocation[];
  selectedId?: string | null;
  onSelect?: (location: OpenLayersLocation) => void;
  onMapClick?: (coordinates: [number, number]) => void; // [lng, lat]
  center?: [number, number];
  zoom?: number;
  showCorridor?: boolean;
  heightClassName?: string;
  className?: string;
  gpsPosition?: [number, number] | null; // [lng, lat]
  gpsAccuracy?: number; // meters
  setLocationMode?: boolean;
}

// ============================================================
// Marker Palettes
// ============================================================

const kindColors: Record<MarkerKind, string> = {
  'my-org': '#059669',     // emerald
  'connected': '#2563eb',  // blue
  'searched': '#f59e0b',   // amber
  'gps': '#3b82f6',        // blue (pulsing)
  'nearby': '#8b5cf6',     // violet
  'default': '#64748b',    // slate
};

const statusColors: Record<string, string> = {
  Hot: '#f59e0b',
  New: '#0d9488',
  Active: '#059669',
  Mapped: '#0e7490',
};

// Fallback view when nothing is mapped yet. The product is India-first, so an
// empty map must open over India — not over an arbitrary world coordinate.
const DEFAULT_CENTER: [number, number] = [79.0, 22.0];
const DEFAULT_ZOOM = 4.4;

// Zoom levels for the "Default view zoom scale" preference in Settings.
const PREFERRED_ZOOM: Record<string, number> = {
  focused: 8,
  balanced: 5.2,
  wide: 3.4,
};

// ============================================================
// Sovereign boundary
// ============================================================

// Raster basemaps (OSM, Esri, OpenTopoMap) render the de-facto line, which
// leaves Pakistan-occupied Kashmir and Aksai Chin outside India. Indian
// products are expected to show the official claim, so the national boundary
// is drawn over whichever theme is active. The geometry comes from Natural
// Earth's public-domain 1:10m "India" country variant, which follows India's
// official claim and includes both regions. It is hidden once the view is
// closer than city level, where the simplified coastline would visibly double
// the basemap shoreline.
const INDIA_BOUNDARY_URL = '/geo/india-claim.geojson';
const INDIA_BOUNDARY_MIN_RESOLUTION = 600;

let indiaBoundaryData: Promise<unknown> | null = null;

function loadIndiaBoundary() {
  if (!indiaBoundaryData) {
    indiaBoundaryData = fetch(INDIA_BOUNDARY_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`India boundary request failed: ${response.status}`);
        return response.json();
      })
      .catch((error) => {
        // Allow a later mount to retry after a transient failure.
        indiaBoundaryData = null;
        throw error;
      });
  }
  return indiaBoundaryData;
}

function buildIndiaBoundaryStyles(haloWidth: number, lineWidth: number): Style[] {
  return [
    new Style({
      fill: new Fill({ color: 'rgba(13, 148, 136, 0.08)' }),
      stroke: new Stroke({ color: 'rgba(255, 255, 255, 0.85)', width: haloWidth }),
    }),
    new Style({
      stroke: new Stroke({ color: '#0f766e', width: lineWidth }),
    }),
  ];
}

const INDIA_BOUNDARY_STYLES_WIDE = buildIndiaBoundaryStyles(7, 2.4);
const INDIA_BOUNDARY_STYLES_CLOSE = buildIndiaBoundaryStyles(5, 1.6);

function indiaBoundaryStyle(_feature: FeatureLike, resolution: number): Style[] {
  return resolution > 2500 ? INDIA_BOUNDARY_STYLES_WIDE : INDIA_BOUNDARY_STYLES_CLOSE;
}

// ============================================================
// Styles
// ============================================================

const corridorStyle = new Style({
  stroke: new Stroke({
    color: 'rgba(37, 99, 235, 0.45)',
    width: 3,
    lineDash: [8, 8],
  }),
});

const distanceLineStyle = new Style({
  stroke: new Stroke({
    color: 'rgba(239, 68, 68, 0.7)',
    width: 2.5,
    lineDash: [6, 6],
  }),
});

function getMarkerStyle(location: OpenLayersLocation, isActive: boolean) {
  const kind = location.markerKind || 'default';
  const color = kindColors[kind] || statusColors[location.status || ''] || '#2563eb';
  
  const cleanLabel = location.title
    .replace(/ Warehouse Cluster/g, '')
    .replace(/ Machine Tools Belt/g, '')
    .replace(/ Industrial Plot/g, '')
    .replace(/ Textile Corridor/g, '')
    .replace(/ Hub| Cluster| Belt| Corridor| Plot/g, '');

  const radius = isActive ? 10 : kind === 'my-org' ? 9 : 7;
  const outerRadius = isActive ? 17 : kind === 'my-org' ? 15 : 12;

  return [
    new Style({
      image: new CircleStyle({
        radius,
        fill: new Fill({ color }),
        stroke: new Stroke({ color: '#ffffff', width: kind === 'my-org' ? 4 : 3 }),
      }),
    }),
    new Style({
      image: new CircleStyle({
        radius: outerRadius,
        fill: new Fill({ color: 'rgba(255,255,255,0)' }),
        stroke: new Stroke({ color: `${color}44`, width: kind === 'my-org' ? 4 : 3 }),
      }),
      text: new Text({
        text: cleanLabel.length > 18 ? cleanLabel.slice(0, 17) + '…' : cleanLabel,
        offsetY: -24,
        font: `${kind === 'my-org' ? '800' : '700'} 11px Inter, sans-serif`,
        fill: new Fill({ color: kind === 'my-org' ? '#065f46' : '#102033' }),
        stroke: new Stroke({ color: '#ffffff', width: 4 }),
      }),
    }),
  ];
}

function getGpsMarkerStyle() {
  return [
    // Outer glow
    new Style({
      image: new CircleStyle({
        radius: 20,
        fill: new Fill({ color: 'rgba(59, 130, 246, 0.12)' }),
        stroke: new Stroke({ color: 'rgba(59, 130, 246, 0.3)', width: 1.5 }),
      }),
    }),
    // Inner dot
    new Style({
      image: new CircleStyle({
        radius: 8,
        fill: new Fill({ color: '#3b82f6' }),
        stroke: new Stroke({ color: '#ffffff', width: 3 }),
      }),
    }),
    // Label
    new Style({
      text: new Text({
        text: 'My GPS',
        offsetY: -28,
        font: '800 10px Inter, sans-serif',
        fill: new Fill({ color: '#1d4ed8' }),
        stroke: new Stroke({ color: '#ffffff', width: 4 }),
      }),
    }),
  ];
}

// ============================================================
// Haversine (client-side)
// ============================================================

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
}

// ============================================================
// Component
// ============================================================

export function OpenLayersMap({
  locations,
  selectedId,
  onSelect,
  onMapClick,
  center = DEFAULT_CENTER,
  zoom = DEFAULT_ZOOM,
  showCorridor = true,
  heightClassName = 'h-[24rem]',
  className = '',
  gpsPosition = null,
  gpsAccuracy = 0,
  setLocationMode = false,
}: OpenLayersMapProps) {
  const initialActiveId = selectedId ?? locations[0]?.id ?? null;
  const mapElementRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<OlMap | null>(null);
  const sourceRef = useRef<VectorSource | null>(null);
  const layerRef = useRef<VectorLayer<VectorSource> | null>(null);
  const clusterLayerRef = useRef<VectorLayer<Cluster> | null>(null);
  const clusteringRef = useRef(true);
  const clusterClickRef = useRef<{ key: string; index: number } | null>(null);
  const gpsSourceRef = useRef<VectorSource | null>(null);
  const activeIdRef = useRef<string | null>(initialActiveId);
  
  const [activeId, setActiveId] = useState<string | null>(initialActiveId);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [map, setMap] = useState<OlMap | null>(null);

  const setLocationModeRef = useRef(setLocationMode);
  const onMapClickRef = useRef(onMapClick);

  useEffect(() => {
    setLocationModeRef.current = setLocationMode;
  }, [setLocationMode]);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  // Distance measurement state
  const distancePointsRef = useRef<[number, number][]>([]);

  // Map customization
  const [mapTileSetting, setMapTileSetting] = useState('osm');
  const [zoomSetting, setZoomSetting] = useState(zoom);

  // Locations present on the very first render. Used only to choose the starting
  // view, so later data changes never re-create the map.
  const initialLocationsRef = useRef(locations);

  const loadMapConfig = () => {
    if (typeof window !== 'undefined') {
      try {
        const theme = localStorage.getItem('indnet_map_theme') || localStorage.getItem('indnet_geo_tile') || 'standard';
        setMapTileSetting(theme);
        // Honour every stored preference; "balanced" used to be ignored, which
        // left the view at whatever zoom the host page passed in.
        const storedZoom = localStorage.getItem('indnet_default_zoom');
        setZoomSetting(PREFERRED_ZOOM[storedZoom || ''] ?? zoom);
        clusteringRef.current = localStorage.getItem('indnet_marker_clustering') !== 'false';
        clusterLayerRef.current?.setVisible(clusteringRef.current);
        layerRef.current?.changed();
      clusterLayerRef.current?.changed();
      } catch {
        // localStorage not available
      }
    }
  };

  useEffect(() => {
    loadMapConfig();
    setPortalReady(true);
    const handleUpdate = (e: Event) => {
      const ce = e as CustomEvent;
      if (ce.detail?.reset || ['geoTile', 'mapTheme', 'geoThickness', 'defaultZoom', 'markerClustering'].includes(ce.detail?.key)) loadMapConfig();
    };
    window.addEventListener('indnet-ecosystem-update', handleUpdate);
    return () => window.removeEventListener('indnet-ecosystem-update', handleUpdate);
  }, []);

  // Sync selectedId
  useEffect(() => {
    if (selectedId !== undefined && selectedId !== null) {
      activeIdRef.current = selectedId;
      setActiveId(selectedId);
      layerRef.current?.changed();
      clusterLayerRef.current?.changed();
      const loc = locations.find((l) => l.id === selectedId);
      if (loc && mapRef.current) {
        mapRef.current.getView().animate({ center: fromLonLat(loc.coordinates), zoom: 7.5, duration: 500 });
      }
    }
  }, [selectedId, locations]);

  useEffect(() => {
    activeIdRef.current = activeId;
    layerRef.current?.changed();
      clusterLayerRef.current?.changed();
  }, [activeId]);

  // Full-screen
  useEffect(() => {
    const map = mapRef.current;
    const el = mapElementRef.current;
    if (!map || !el) return;
    map.setTarget(el);
    const prev = document.body.style.overflow;
    if (isFullScreen) document.body.style.overflow = 'hidden';
    const upd = () => map.updateSize();
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    window.addEventListener('resize', upd);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsFullScreen(false); };
    window.addEventListener('keydown', esc);
    requestAnimationFrame(upd);
    const t = window.setTimeout(upd, 180);
    return () => { clearTimeout(t); ro.disconnect(); window.removeEventListener('resize', upd); window.removeEventListener('keydown', esc); document.body.style.overflow = prev; };
  }, [isFullScreen]);

  // Marker click events
  useEffect(() => {
    const handler = (e: Event) => {
      const ce = e as CustomEvent<OpenLayersLocation>;
      if (ce.detail) { setActiveId(ce.detail.id); onSelect?.(ce.detail); }
    };
    window.addEventListener('ol-map-click-marker', handler);
    return () => window.removeEventListener('ol-map-click-marker', handler);
  }, [onSelect]);

  // GPS marker
  const prevGpsRef = useRef<[number, number] | null>(null);
  useEffect(() => {
    const src = gpsSourceRef.current;
    if (!src || !map) return;
    if (!gpsPosition) { prevGpsRef.current = null; return; }
    src.clear();
    if (gpsPosition) {
      const gpsFeature = new Feature({
        geometry: new Point(fromLonLat(gpsPosition)),
        kind: 'gps-marker',
      });
      gpsFeature.setStyle(getGpsMarkerStyle());
      src.addFeature(gpsFeature);

      if (gpsAccuracy > 0) {
        const accCircle = new Feature({
          geometry: circularPolygon(gpsPosition, gpsAccuracy).transform('EPSG:4326', 'EPSG:3857'),
          kind: 'gps-accuracy',
        });
        accCircle.setStyle(new Style({
          fill: new Fill({ color: 'rgba(59, 130, 246, 0.06)' }),
          stroke: new Stroke({ color: 'rgba(59, 130, 246, 0.2)', width: 1 }),
        }));
        src.addFeature(accCircle);
      }

      // Auto-fly to GPS when first detected
      if (!prevGpsRef.current) {
        map.getView().animate({ center: fromLonLat(gpsPosition), zoom: 14, duration: 800 });
      }
      prevGpsRef.current = gpsPosition;
    }
  }, [map, gpsPosition, gpsAccuracy]);

  // Initialize map
  useEffect(() => {
    if (!mapElementRef.current || mapRef.current) return;

    const source = new VectorSource();
    const layer = new VectorLayer({
      source,
      style: (feature: FeatureLike) => {
        if (feature.get('kind') === 'corridor') return corridorStyle;
        if (clusteringRef.current) return undefined;
        const loc = feature.get('location') as OpenLayersLocation | undefined;
        if (!loc) return undefined;
        return getMarkerStyle(loc, loc.id === activeIdRef.current);
      },
    });

    // Corridors stay in the original layer. Only point markers are clustered.
    const clusterSource = new Cluster({
      distance: 36, minDistance: 12, source,
      geometryFunction: feature => {
        const geometry = feature.getGeometry();
        return feature.get('kind') === 'marker' && geometry instanceof Point ? geometry : null;
      },
    });
    const clusterLayer = new VectorLayer({
      source: clusterSource,
      visible: clusteringRef.current,
      style: feature => {
        const members = feature.get('features') as Feature[] | undefined;
        if (!members?.length) return undefined;
        if (members.length === 1) {
          const loc = members[0].get('location') as OpenLayersLocation;
          return getMarkerStyle(loc, loc.id === activeIdRef.current);
        }
        const selected = members.some(member => member.get('location')?.id === activeIdRef.current);
        return new Style({
          image: new CircleStyle({ radius: 15, fill: new Fill({ color: selected ? '#047857' : '#1d4ed8' }), stroke: new Stroke({ color: '#fff', width: 2 }) }),
          text: new Text({ text: String(members.length), fill: new Fill({ color: '#fff' }), font: 'bold 12px sans-serif' }),
        });
      },
    });

    const gpsSource = new VectorSource();
    const gpsLayer = new VectorLayer({ source: gpsSource });

    const boundarySource = new VectorSource({
      attributions: 'India boundary: Natural Earth',
    });
    const boundaryLayer = new VectorLayer({
      source: boundarySource,
      style: indiaBoundaryStyle,
    });

    let tileSource;
    if (mapTileSetting === 'satellite') {
      tileSource = new XYZ({
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attributions: 'Tiles &copy; Esri',
        crossOrigin: 'anonymous',
      });
    } else if (mapTileSetting === 'streets') {
      tileSource = new XYZ({
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        attributions: 'Tiles &copy; Esri &mdash; Sources: Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN, METI, Esri China (Hong Kong), Esri (Thailand), TomTom',
        crossOrigin: 'anonymous',
      });
    } else if (mapTileSetting === 'topographic') {
      tileSource = new XYZ({
        url: 'https://a.tile.opentopomap.org/{z}/{x}/{y}.png',
        attributions: 'Kartendaten: &copy; <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende, SRTM | Kartendarstellung: &copy; <a href="http://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)',
        crossOrigin: 'anonymous',
      });
    } else {
      tileSource = new OSM({ crossOrigin: 'anonymous' });
    }

    // Start on the organisation's own pin when it is already known, so the map
    // never flashes a far-away region before the markers arrive.
    const initialLocations = initialLocationsRef.current;
    const startLocation =
      initialLocations.find((loc) => loc.markerKind === 'my-org') ?? initialLocations[0];
    const startCenter = startLocation?.coordinates ?? center;
    const startZoom = startLocation ? Math.max(zoomSetting, 9) : zoomSetting;

    const mapInstance = new OlMap({
      target: mapElementRef.current,
      layers: [new TileLayer({ source: tileSource }), boundaryLayer, layer, clusterLayer, gpsLayer],
      view: new View({ center: fromLonLat(startCenter), zoom: startZoom, minZoom: 2, maxZoom: 18 }),
      controls: defaultControls({ rotate: false }),
    });

    // The detail boundary is only meaningful at country/regional zoom.
    const syncBoundaryVisibility = () => {
      const resolution = mapInstance.getView().getResolution() ?? Infinity;
      boundaryLayer.setVisible(resolution >= INDIA_BOUNDARY_MIN_RESOLUTION);
    };
    mapInstance.getView().on('change:resolution', syncBoundaryVisibility);
    syncBoundaryVisibility();

    let boundaryDisposed = false;
    loadIndiaBoundary()
      .then((data) => {
        if (boundaryDisposed) return;
        boundarySource.addFeatures(
          new GeoJSON().readFeatures(data, { featureProjection: 'EPSG:3857' }),
        );
      })
      .catch(() => {
        // The basemap stays fully usable if the boundary asset is unavailable.
      });

    // Click handler
    mapInstance.on('click', (event) => {
      const feature = mapInstance.forEachFeatureAtPixel(
        event.pixel,
        (c) => c,
        { layerFilter: (candidate) => candidate === layer || candidate === clusterLayer },
      );
      const members = feature?.get('features') as Feature[] | undefined;
      let loc = feature?.get('location') as OpenLayersLocation | undefined;

      if (setLocationModeRef.current) {
        const coords = toLonLat(event.coordinate) as [number, number];
        onMapClickRef.current?.(coords);
        return;
      }

      if (members?.length) {
        if (members.length > 1) {
          const extent = boundingExtent(members.map(member => (member.getGeometry() as Point).getCoordinates()));
          const view = mapInstance.getView();
          const zoom = view.getZoom() ?? 0;
          if ((extent[0] !== extent[2] || extent[1] !== extent[3]) && zoom < 17) {
            view.fit(extent, { padding: [48, 48, 48, 48], maxZoom: Math.min(zoom + 3, 18), duration: 300 });
            return;
          }
          // Coincident markers cannot be separated by zooming. Cycle through them.
          const key = members.map(member => member.get('location').id).sort().join('|');
          const index = clusterClickRef.current?.key === key ? (clusterClickRef.current.index + 1) % members.length : 0;
          clusterClickRef.current = { key, index };
          loc = members[index].get('location') as OpenLayersLocation;
        } else {
          loc = members[0].get('location') as OpenLayersLocation;
        }
      }
      if (!loc) {
        window.dispatchEvent(new CustomEvent('ol-map-click-empty'));
        return;
      }

      window.dispatchEvent(new CustomEvent('ol-map-click-marker', { detail: loc }));
    });

    sourceRef.current = source;
    layerRef.current = layer;
    clusterLayerRef.current = clusterLayer;
    gpsSourceRef.current = gpsSource;
    mapRef.current = mapInstance;
    setMap(mapInstance);

    return () => { 
      boundaryDisposed = true;
      mapInstance.getView().un('change:resolution', syncBoundaryVisibility);
      mapInstance.setTarget(undefined); 
      clusterSource.setSource(null);
      mapRef.current = null; 
      sourceRef.current = null; 
      layerRef.current = null; 
      clusterLayerRef.current = null;
      gpsSourceRef.current = null; 
      setMap(null); 
    };
  }, [center, zoomSetting, mapTileSetting]);

  // Update features
  useEffect(() => {
    const source = sourceRef.current;
    if (!source || !map) return;
    source.clear();

    if (showCorridor && locations.length > 1) {
      // Draw real links from the user's own organisation to each plotted
      // partner. The previous implementation joined every pin in latitude
      // order, which invented trade corridors that do not exist.
      const hub = locations.find((loc) => loc.markerKind === 'my-org');
      if (hub) {
        locations
          .filter((loc) => loc.id !== hub.id)
          .forEach((loc) => {
            source.addFeature(new Feature({
              geometry: new LineString([
                fromLonLat(hub.coordinates),
                fromLonLat(loc.coordinates),
              ]),
              kind: 'corridor',
            }));
          });
      }
    }

    locations.forEach((loc) => {
      source.addFeature(new Feature({
        geometry: new Point(fromLonLat(loc.coordinates)),
        location: loc,
        kind: 'marker',
      }));
    });

    if (locations.length > 0) {
      const next = activeIdRef.current && locations.some((l) => l.id === activeIdRef.current) ? activeIdRef.current : locations[0].id;
      activeIdRef.current = next;
      setActiveId(next);
      const ext = source.getExtent();
      if (ext && !isEmpty(ext)) {
        map.getView().fit(ext, {
          padding: [52, 42, 58, 42],
          duration: 350,
          // A single pin is the org's own HQ: land at city level so the pin and
          // its surroundings are actually recognisable.
          maxZoom: locations.length === 1 ? 12 : 8,
        });
      }
    } else {
      activeIdRef.current = null;
      setActiveId(null);
      map.getView().animate({ center: fromLonLat(center), zoom: zoomSetting, duration: 300 });
    }

    layerRef.current?.changed();
      clusterLayerRef.current?.changed();
  }, [map, center, locations, showCorridor, zoomSetting]);

  // Fly-to GPS
  const flyToGps = useCallback(() => {
    if (gpsPosition && mapRef.current) {
      mapRef.current.getView().animate({ center: fromLonLat(gpsPosition), zoom: 14, duration: 600 });
    }
  }, [gpsPosition]);

  // Bring every mapped pin back into view after the user has panned or zoomed
  // away. Falls back to the product's default view when nothing is mapped.
  const recenter = useCallback(() => {
    const mapInstance = mapRef.current;
    if (!mapInstance) return;
    const ext = sourceRef.current?.getExtent();
    if (locations.length > 0 && ext && !isEmpty(ext)) {
      mapInstance.getView().fit(ext, {
        padding: [52, 42, 58, 42],
        duration: 400,
        maxZoom: locations.length === 1 ? 12 : 8,
      });
      return;
    }
    mapInstance.getView().animate({ center: fromLonLat(center), zoom: zoomSetting, duration: 400 });
  }, [locations, center, zoomSetting]);

  // ============================================================
  // Render
  // ============================================================

  const cursorClass = setLocationMode ? 'cursor-crosshair' : '';

  const mapPanel = (
    <div className={
      isFullScreen
        ? 'fixed inset-0 z-[9999] flex h-[100dvh] w-screen flex-col bg-white'
        : `relative overflow-hidden rounded-lg border border-border bg-white shadow-card ${className}`
    }>
      <div 
        ref={mapElementRef} 
        className={`openlayers-map w-full ${isFullScreen ? 'min-h-0 flex-1' : heightClassName} ${cursorClass}`}
        aria-label="OpenLayers geo commerce map" 
      />

      {/* Mode indicator badges */}
      {setLocationMode && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-lg animate-pulse">
            <Crosshair className="w-3.5 h-3.5" /> Click map to set location
          </span>
        </div>
      )}

      {/* Controls */}
      <div className="absolute bottom-4 right-4 z-10 flex items-center gap-2">
        {locations.length > 0 && (
          <button
            onClick={recenter}
            className="pointer-events-auto flex items-center gap-1.5 rounded-md border border-border bg-white px-3 py-2 text-xs font-bold text-text shadow-dropdown transition-colors hover:border-primary-300 hover:text-primary-700"
            title="Recenter on mapped locations"
          >
            <LocateFixed className="w-4 h-4" />
          </button>
        )}
        {gpsPosition && (
          <button
            onClick={flyToGps}
            className="pointer-events-auto flex items-center gap-1.5 rounded-md border border-border bg-white px-3 py-2 text-xs font-bold text-blue-600 shadow-dropdown transition-colors hover:bg-blue-50 hover:border-blue-300"
            title="Fly to my GPS location"
          >
            <Navigation className="w-4 h-4" />
          </button>
        )}
        <button
          onClick={() => setIsFullScreen(prev => !prev)}
          className="pointer-events-auto flex items-center gap-1.5 rounded-md border border-border bg-white px-3 py-2 text-xs font-bold text-text shadow-dropdown transition-colors hover:border-primary-300 hover:text-primary-700"
          title={isFullScreen ? "Exit Full Screen" : "Full Screen"}
        >
          {isFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>


    </div>
  );

  if (isFullScreen && portalReady) return createPortal(mapPanel, document.body);
  return mapPanel;
}
