import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { LocationData } from '../types';

interface MapViewProps {
    location: LocationData | null;
}

const MapView: React.FC<MapViewProps> = ({ location }) => {
    const mapRef = useRef<L.Map | null>(null);
    const markerRef = useRef<L.Marker | null>(null);
    const circleRef = useRef<L.Circle | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    // Initialize Map
    useEffect(() => {
        if (!containerRef.current) return;
        if (mapRef.current) return; // Already initialized

        // Default center (Turkey center zoom level)
        const defaultLat = 39.0;
        const defaultLng = 35.0;

        mapRef.current = L.map(containerRef.current, {
            zoomControl: false, // We'll add it if needed or rely on pinch
            attributionControl: false // Clean look
        }).setView([defaultLat, defaultLng], 6);

        L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
            maxZoom: 20
        }).addTo(mapRef.current);
        
        return () => {
            mapRef.current?.remove();
            mapRef.current = null;
        };
    }, []);

    // Update Location
    useEffect(() => {
        if (!mapRef.current || !location) return;

        const { lat, lng, accuracy } = location;
        const newLatLng = new L.LatLng(lat, lng);

        // Custom Pulse Icon using Tailwind classes inside HTML
        // We use 'animate-ping' class from Tailwind
        const pulseIcon = L.divIcon({
            className: 'custom-map-marker',
            html: `
                <div class="relative flex items-center justify-center w-6 h-6">
                    <div class="absolute w-full h-full bg-red-500 rounded-full opacity-75 animate-ping"></div>
                    <div class="relative w-3 h-3 bg-red-600 rounded-full border-2 border-white shadow-sm"></div>
                </div>
            `,
            iconSize: [24, 24],
            iconAnchor: [12, 12]
        });

        // Update Marker
        if (markerRef.current) {
            markerRef.current.setLatLng(newLatLng);
        } else {
            markerRef.current = L.marker(newLatLng, { icon: pulseIcon }).addTo(mapRef.current);
        }

        // Update Accuracy Circle
        if (circleRef.current) {
            circleRef.current.setLatLng(newLatLng);
            circleRef.current.setRadius(accuracy);
        } else {
            circleRef.current = L.circle(newLatLng, {
                radius: accuracy,
                color: '#ef4444',
                fillColor: '#ef4444',
                fillOpacity: 0.1,
                weight: 0
            }).addTo(mapRef.current);
        }

        // Fly to location
        mapRef.current.flyTo(newLatLng, 16, {
            animate: true,
            duration: 1.5
        });

    }, [location]);

    return <div ref={containerRef} className="w-full h-full z-0 bg-slate-200" />;
};

export default MapView;