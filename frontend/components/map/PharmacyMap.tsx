'use client'

import { useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

// Fix Leaflet default icon
delete (L.Icon.Default.prototype as any)._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
})

const selectedIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
})

function RecenterMap({ center }: { center: [number, number] }) {
  const map = useMap()
  useEffect(() => { map.setView(center, 13) }, [center])
  return null
}

interface Props {
  pharmacies: Array<{
    id: string
    name: string
    address?: string
    latitude?: number
    longitude?: number
    is_open?: boolean
    distance_km?: number
  }>
  selectedId?: string
  onSelect?: (pharmacy: any) => void
  center?: [number, number]
}

export default function PharmacyMap({ pharmacies, selectedId, onSelect, center = [9.0192, 38.7525] }: Props) {
  return (
    <MapContainer center={center} zoom={13} style={{ height: '100%', width: '100%' }}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <RecenterMap center={center} />
      {pharmacies
        .filter((p) => p.latitude && p.longitude)
        .map((pharmacy) => (
          <Marker
            key={pharmacy.id}
            position={[pharmacy.latitude!, pharmacy.longitude!]}
            icon={selectedId === pharmacy.id ? selectedIcon : new L.Icon.Default()}
            eventHandlers={{ click: () => onSelect?.(pharmacy) }}
          >
            <Popup>
              <div className="min-w-[160px]">
                <p className="font-semibold">{pharmacy.name}</p>
                {pharmacy.address && <p className="text-xs text-gray-500">{pharmacy.address}</p>}
                <div className="flex items-center gap-1 mt-1">
                  <span className={`text-xs px-1.5 py-0.5 rounded-full ${pharmacy.is_open ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {pharmacy.is_open ? 'Open' : 'Closed'}
                  </span>
                  {pharmacy.distance_km && (
                    <span className="text-xs text-gray-500">{pharmacy.distance_km.toFixed(1)} km</span>
                  )}
                </div>
                <a href={`/pharmacies/${pharmacy.id}`} className="text-xs text-blue-600 hover:underline mt-1 block">
                  View details →
                </a>
              </div>
            </Popup>
          </Marker>
        ))}
    </MapContainer>
  )
}
