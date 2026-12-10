import { SEOUL, type HourlyAir, type HourlyRain } from "@/lib/run-forecast";

const LOCATION = `latitude=${SEOUL.latitude}&longitude=${SEOUL.longitude}&timezone=${encodeURIComponent(SEOUL.timezone)}&forecast_days=7`;

async function fetchHourly<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Open-Meteo responded ${response.status}`);
  const body = (await response.json()) as { hourly?: T };
  if (!body.hourly) throw new Error("Open-Meteo response has no hourly data");
  return body.hourly;
}

export function fetchRain(): Promise<HourlyRain> {
  return fetchHourly(
    `https://api.open-meteo.com/v1/forecast?${LOCATION}&hourly=precipitation_probability,precipitation`,
  );
}

// The air-quality forecast covers about 5 days; later hours come back as null.
export function fetchAir(): Promise<HourlyAir> {
  return fetchHourly(
    `https://air-quality-api.open-meteo.com/v1/air-quality?${LOCATION}&hourly=pm10,pm2_5`,
  );
}
