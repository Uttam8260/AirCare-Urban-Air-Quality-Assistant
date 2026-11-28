import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { Location } from '../types';

type Props = { location: Location; aqi: number | null; color: string };

export default function AirMap({ location, aqi, color }: Props) {
  const mapRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    const container = mapRef.current;
    if (!container || instanceRef.current) return;
    const map = L.map(container, { zoomControl: false }).setView([location.latitude, location.longitude], 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    instanceRef.current = map;
    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => map.invalidateSize())
      : null;
    resizeObserver?.observe(container);
    return () => {
      resizeObserver?.disconnect();
      map.remove();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = instanceRef.current;
    if (!map) return;
    map.setView([location.latitude, location.longitude], map.getZoom() < 7 ? 10 : map.getZoom());
    markerRef.current?.remove();
    markerRef.current = L.circleMarker([location.latitude, location.longitude], {
      radius: 11,
      color: '#ffffff',
      weight: 4,
      fillColor: color,
      fillOpacity: 1,
    }).addTo(map);
    markerRef.current.bindPopup(`<strong>${escapeHtml(location.name)}</strong><br/>Estimated model-based AQI: ${aqi ?? 'Unavailable'}<br/><small>Not an official station observation</small>`);
  }, [location, aqi, color]);

  return <div ref={mapRef} className="map-canvas" role="region" aria-label={`Interactive OpenStreetMap centered on the selected model-grid location in ${location.name}`} />;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}
