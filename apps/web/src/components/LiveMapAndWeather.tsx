import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CloudRain, MapPin, Navigation, Sun } from 'lucide-react';
import { Button, SolidCard } from './ui/primitives';
import { useI18n } from '../lib/i18n-context';

interface WeatherDay {
  date: string;
  maxTemp: number;
  rainMm: number;
}

const VILLAGE_PINS: Array<{ name: string; lat: number; lng: number }> = [
  { name: 'Depalpur', lat: 22.851, lng: 75.541 },
  { name: 'Sanwer', lat: 22.971, lng: 75.826 },
  { name: 'Hatod', lat: 22.796, lng: 75.736 },
  { name: 'Mhow', lat: 22.552, lng: 75.756 },
];

export function LiveMapAndWeather() {
  const { lang } = useI18n();
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [sharingLoc, setSharingLoc] = useState(false);
  const [myCoords, setMyCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [currentTemp, setCurrentTemp] = useState<number | null>(null);
  const [forecast, setForecast] = useState<WeatherDay[]>([]);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current).setView([22.75, 75.78], 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    VILLAGE_PINS.forEach((v) => {
      L.circleMarker([v.lat, v.lng], {
        radius: 7,
        color: '#1B4D3E',
        fillColor: '#4BB08E',
        fillOpacity: 0.85,
      })
        .addTo(map)
        .bindPopup(`<b>${v.name}</b>`);
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!sharingLoc || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMyCoords(coords);
        if (mapRef.current) {
          L.circleMarker([coords.lat, coords.lng], {
            radius: 8,
            color: '#D97706',
            fillColor: '#F59E0B',
            fillOpacity: 0.9,
          })
            .addTo(mapRef.current)
            .bindPopup('Live Operator Location');
        }
      },
      () => setSharingLoc(false),
      { enableHighAccuracy: true, maximumAge: 10000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [sharingLoc]);

  useEffect(() => {
    fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=22.7196&longitude=75.8577&current_weather=true&daily=precipitation_sum,temperature_2m_max&forecast_days=5&timezone=Asia/Kolkata',
    )
      .then((r) => r.json())
      .then((d) => {
        if (d?.current_weather?.temperature !== undefined) {
          setCurrentTemp(d.current_weather.temperature);
        }
        if (d?.daily?.time && d?.daily?.temperature_2m_max && d?.daily?.precipitation_sum) {
          const days: WeatherDay[] = (d.daily.time as string[]).map((date, i) => ({
            date,
            maxTemp: d.daily.temperature_2m_max[i] ?? 0,
            rainMm: d.daily.precipitation_sum[i] ?? 0,
          }));
          setForecast(days);
        }
      })
      .catch(() => {});
  }, []);

  const rainAlertDay = forecast.find((d) => d.rainMm >= 5);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <SolidCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#1B4D3E]" />
            {lang === 'hi' ? 'लाइव मानचित्र (गाँव व ऑपरेटर)' : 'Live Map (Villages & Operators)'}
          </h2>
          <Button
            size="sm"
            variant={sharingLoc ? 'amber' : 'secondary'}
            onClick={() => setSharingLoc((s) => !s)}
          >
            <Navigation className="h-3.5 w-3.5" />
            {sharingLoc
              ? lang === 'hi'
                ? 'लोकेशन रोकें'
                : 'Stop Sharing'
              : lang === 'hi'
                ? 'लोकेशन साझा करें'
                : 'Share Location'}
          </Button>
        </div>
        {myCoords ? (
          <p className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
            Live GPS: {myCoords.lat.toFixed(4)}, {myCoords.lng.toFixed(4)}
          </p>
        ) : null}
        <div ref={mapElRef} className="h-64 w-full rounded-xl overflow-hidden border border-[var(--border-subtle)]" />
      </SolidCard>

      <SolidCard className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold flex items-center gap-2">
            <Sun className="h-4 w-4 text-[#D97706]" />
            {lang === 'hi' ? 'मौसम पूर्वानुमान (5 दिन)' : '5-Day Weather (Open-Meteo)'}
          </h2>
          {currentTemp !== null ? (
            <span className="text-sm font-black">{currentTemp}°C</span>
          ) : null}
        </div>

        {rainAlertDay ? (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 p-3 text-xs font-bold text-amber-900 dark:text-amber-100 flex items-center gap-2">
            <CloudRain className="h-4 w-4 flex-none" />
            {lang === 'hi'
              ? `बारिश चेतावनी (${rainAlertDay.date}): ${rainAlertDay.rainMm} मिमी — प्रभावित बुकिंग की समीक्षा करें।`
              : `Rain warning (${rainAlertDay.date}): ${rainAlertDay.rainMm} mm — review affected bookings manually.`}
          </div>
        ) : null}

        <div className="grid grid-cols-5 gap-2">
          {forecast.map((d) => (
            <div
              key={d.date}
              className="rounded-xl border border-[var(--border-subtle)] p-2.5 text-center text-xs"
            >
              <div className="font-bold">{d.date.slice(5)}</div>
              <div className="mt-1 text-sm font-black">{Math.round(d.maxTemp)}°</div>
              <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{d.rainMm} mm</div>
            </div>
          ))}
        </div>
      </SolidCard>
    </div>
  );
}
