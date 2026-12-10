// Open-Meteo hourly series, requested with timezone=Asia/Seoul so `time` is local "YYYY-MM-DDTHH:00".
export type HourlyRain = {
  time: string[];
  precipitation_probability: (number | null)[];
  precipitation: (number | null)[];
};

export type HourlyAir = {
  time: string[];
  pm10: (number | null)[];
  pm2_5: (number | null)[];
};

export type DustGrade = "좋음" | "보통" | "나쁨" | "매우나쁨";
export type Verdict = "좋음" | "나쁨";

export type RunDay = {
  date: string;
  isToday: boolean;
  /** Today after the 18–21 window has ended. */
  isPastSlot: boolean;
  rain: { maxProbability: number | null; maxPrecipitation: number | null; bad: boolean } | null;
  /** null when no dust forecast exists for the evening. */
  dust: DustGrade | null;
  verdict: Verdict;
};

export const SEOUL = { latitude: 37.5665, longitude: 126.978, timezone: "Asia/Seoul" };
const RUN_HOURS = ["18", "19", "20", "21"];
const SLOT_END_HOUR = 21;
const RAIN_PROBABILITY_LIMIT = 60;
const RAIN_AMOUNT_LIMIT = 0.1;

const GRADES: DustGrade[] = ["좋음", "보통", "나쁨", "매우나쁨"];
// Upper bounds (μg/m³) of 좋음, 보통, 나쁨 from the Korean Ministry of Environment forecast grades.
const PM10_BOUNDS = [30, 80, 150];
const PM25_BOUNDS = [15, 35, 75];

function gradeIndex(value: number, bounds: number[]): number {
  const i = bounds.findIndex((upper) => value <= upper);
  return i === -1 ? bounds.length : i;
}

export function seoulNow(now: Date): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SEOUL.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function eveningMax(time: string[], values: (number | null)[], date: string): number | null {
  let max: number | null = null;
  for (const hour of RUN_HOURS) {
    const v = values[time.indexOf(`${date}T${hour}:00`)];
    if (typeof v === "number" && (max === null || v > max)) max = v;
  }
  return max;
}

export function buildWeek(now: Date, rain: HourlyRain, air: HourlyAir | null): RunDay[] {
  const today = seoulNow(now);

  return Array.from({ length: 7 }, (_, offset) => {
    const date = addDays(today.date, offset);

    const maxProbability = eveningMax(rain.time, rain.precipitation_probability, date);
    const maxPrecipitation = eveningMax(rain.time, rain.precipitation, date);
    const rainDay =
      maxProbability === null && maxPrecipitation === null
        ? null
        : {
            maxProbability,
            maxPrecipitation,
            bad:
              (maxProbability ?? 0) >= RAIN_PROBABILITY_LIMIT ||
              (maxPrecipitation ?? 0) >= RAIN_AMOUNT_LIMIT,
          };

    let dust: DustGrade | null = null;
    if (air) {
      const pm10 = eveningMax(air.time, air.pm10, date);
      const pm25 = eveningMax(air.time, air.pm2_5, date);
      if (pm10 !== null || pm25 !== null) {
        dust =
          GRADES[
            Math.max(
              pm10 === null ? 0 : gradeIndex(pm10, PM10_BOUNDS),
              pm25 === null ? 0 : gradeIndex(pm25, PM25_BOUNDS),
            )
          ];
      }
    }

    const dustBad = dust === "나쁨" || dust === "매우나쁨";
    return {
      date,
      isToday: offset === 0,
      isPastSlot: offset === 0 && today.hour >= SLOT_END_HOUR,
      rain: rainDay,
      dust,
      verdict: rainDay?.bad || dustBad ? "나쁨" : "좋음",
    };
  });
}
