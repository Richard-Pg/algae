"use client";

import { useEffect } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const WORLD: [[number, number], [number, number]] = [
  [-85, -180],
  [85, 180],
];

/** Scales the map so one world exactly fills the panel's width. */
function FitWorld() {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      map.invalidateSize({ animate: false });
      const zoom = Math.log2(map.getSize().x / 256);
      const wasAtWorld = map.getZoom() <= map.getMinZoom() + 0.01;
      map.setMinZoom(zoom);
      if (wasAtWorld || map.getZoom() < zoom) map.setView([22, 0], zoom, { animate: false });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

/** OpenStreetMap base (no API key) with GBIF occurrence density on top. */
export default function DistributionMap({ taxonKey }: { taxonKey: number }) {
  return (
    // `isolate` keeps Leaflet's internal z-indexes from covering the sticky header.
    <div className="isolate aspect-[3/2] max-h-[540px] w-full overflow-hidden rounded-lg border border-line sm:aspect-[2/1]">
      <MapContainer
        center={[22, 0]}
        zoom={0}
        minZoom={0}
        zoomSnap={0}
        maxBounds={WORLD}
        maxBoundsViscosity={1}
        scrollWheelZoom={false}
        style={{ height: "100%", width: "100%" }}
      >
        <FitWorld />
        <TileLayer
          noWrap
          bounds={WORLD}
          className="basemap-muted"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <TileLayer
          noWrap
          bounds={WORLD}
          attribution='Occurrences &copy; <a href="https://www.gbif.org/citation-guidelines">GBIF</a>'
          url={`https://api.gbif.org/v2/map/occurrence/density/{z}/{x}/{y}@1x.png?srs=EPSG:3857&bin=hex&hexPerTile=40&style=classic-noborder.poly&taxonKey=${taxonKey}`}
          opacity={0.85}
        />
      </MapContainer>
    </div>
  );
}
