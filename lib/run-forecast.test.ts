import { describe, expect, test } from "vitest";

import { buildWeek, type HourlyAir, type HourlyRain } from "@/lib/run-forecast";

// 2026-12-10 15:00 KST
const AFTERNOON = new Date("2026-12-10T06:00:00Z");
const DATES = [
  "2026-12-10",
  "2026-12-11",
  "2026-12-12",
  "2026-12-13",
  "2026-12-14",
  "2026-12-15",
  "2026-12-16",
];

type EveningRain = { prob: number[]; mm?: number[] };
type EveningAir = { pm10: number[]; pm25: number[] } | null;

// Open-Meteo hourly 응답 모양: 날짜마다 00–23시. 18–21시에만 의미 있는 값을 넣는다.
function rainSeries(byDate: Record<string, EveningRain> = {}): HourlyRain {
  const series: HourlyRain = { time: [], precipitation_probability: [], precipitation: [] };
  for (const date of DATES) {
    for (let h = 0; h < 24; h++) {
      series.time.push(`${date}T${String(h).padStart(2, "0")}:00`);
      const evening = byDate[date];
      const i = h - 18;
      if (evening && i >= 0 && i < 4) {
        series.precipitation_probability.push(evening.prob[i]);
        series.precipitation.push(evening.mm?.[i] ?? 0);
      } else {
        // 판단 시간대 밖의 큰 값은 판단에 쓰이면 안 된다.
        series.precipitation_probability.push(h === 17 || h === 22 ? 100 : 0);
        series.precipitation.push(h === 17 || h === 22 ? 5 : 0);
      }
    }
  }
  return series;
}

function airSeries(byDate: Record<string, EveningAir> = {}): HourlyAir {
  const series: HourlyAir = { time: [], pm10: [], pm2_5: [] };
  for (const date of DATES) {
    for (let h = 0; h < 24; h++) {
      series.time.push(`${date}T${String(h).padStart(2, "0")}:00`);
      const evening = date in byDate ? byDate[date] : { pm10: [10, 10, 10, 10], pm25: [5, 5, 5, 5] };
      const i = h - 18;
      if (evening === null) {
        series.pm10.push(null);
        series.pm2_5.push(null);
      } else if (i >= 0 && i < 4) {
        series.pm10.push(evening.pm10[i]);
        series.pm2_5.push(evening.pm25[i]);
      } else {
        series.pm10.push(500);
        series.pm2_5.push(500);
      }
    }
  }
  return series;
}

describe("buildWeek", () => {
  test("오늘부터 6일 뒤까지 7일을 만들고 오늘을 구별한다", () => {
    const week = buildWeek(AFTERNOON, rainSeries(), airSeries());

    expect(week.map((d) => d.date)).toEqual(DATES);
    expect(week.map((d) => d.isToday)).toEqual([true, false, false, false, false, false, false]);
  });

  test("날짜는 UTC가 아니라 서울 기준으로 정한다", () => {
    // 2026-12-09 23:30 UTC = 2026-12-10 08:30 KST
    const week = buildWeek(new Date("2026-12-09T23:30:00Z"), rainSeries(), airSeries());

    expect(week[0].date).toBe("2026-12-10");
  });

  test("18–21시 강수확률이 모두 60% 미만이고 강수량이 없으면 비 기준에 걸리지 않는다", () => {
    const week = buildWeek(
      AFTERNOON,
      rainSeries({ "2026-12-10": { prob: [10, 20, 59, 30] } }),
      airSeries(),
    );

    expect(week[0].rain).toEqual({ maxProbability: 59, maxPrecipitation: 0, bad: false });
    expect(week[0].verdict).toBe("좋음");
  });

  test("18–21시 중 한 시간이라도 강수확률 60% 이상이면 나쁨이다", () => {
    const week = buildWeek(
      AFTERNOON,
      rainSeries({ "2026-12-11": { prob: [10, 10, 10, 60] } }),
      airSeries(),
    );

    expect(week[1].rain).toMatchObject({ maxProbability: 60, bad: true });
    expect(week[1].verdict).toBe("나쁨");
  });

  test("강수확률이 낮아도 강수량이 0.1mm 이상이면 나쁨이다", () => {
    const week = buildWeek(
      AFTERNOON,
      rainSeries({ "2026-12-11": { prob: [20, 20, 20, 20], mm: [0, 0.1, 0, 0] } }),
      airSeries(),
    );

    expect(week[1].rain).toEqual({ maxProbability: 20, maxPrecipitation: 0.1, bad: true });
    expect(week[1].verdict).toBe("나쁨");
  });

  test.each([
    { pm10: 30, pm25: 15, grade: "좋음" },
    { pm10: 31, pm25: 15, grade: "보통" },
    { pm10: 30, pm25: 16, grade: "보통" },
    { pm10: 80, pm25: 35, grade: "보통" },
    { pm10: 81, pm25: 10, grade: "나쁨" },
    { pm10: 10, pm25: 36, grade: "나쁨" },
    { pm10: 150, pm25: 75, grade: "나쁨" },
    { pm10: 151, pm25: 10, grade: "매우나쁨" },
    { pm10: 10, pm25: 76, grade: "매우나쁨" },
  ])("18–21시 최고 PM10 $pm10, PM2.5 $pm25 이면 미세먼지 $grade", ({ pm10, pm25, grade }) => {
    const week = buildWeek(
      AFTERNOON,
      rainSeries(),
      airSeries({ "2026-12-12": { pm10: [1, pm10, 1, 1], pm25: [1, 1, 1, pm25] } }),
    );

    expect(week[2].dust).toBe(grade);
    expect(week[2].verdict).toBe(grade === "나쁨" || grade === "매우나쁨" ? "나쁨" : "좋음");
  });

  test("미세먼지 값이 없는 날은 등급 없이 비 기준으로만 판단한다", () => {
    const week = buildWeek(
      AFTERNOON,
      rainSeries({ "2026-12-16": { prob: [80, 0, 0, 0] } }),
      airSeries({ "2026-12-15": null, "2026-12-16": null }),
    );

    expect(week[5]).toMatchObject({ dust: null, verdict: "좋음" });
    expect(week[6]).toMatchObject({ dust: null, verdict: "나쁨" });
  });

  test("미세먼지 예보를 받지 못하면 모든 날을 비 기준으로만 판단한다", () => {
    const week = buildWeek(AFTERNOON, rainSeries(), null);

    expect(week.every((d) => d.dust === null && d.verdict === "좋음")).toBe(true);
  });

  test("오늘 오후 9시가 지나면 오늘만 지난 시간대가 된다", () => {
    const at2059 = buildWeek(new Date("2026-12-10T11:59:00Z"), rainSeries(), airSeries());
    const at2100 = buildWeek(new Date("2026-12-10T12:00:00Z"), rainSeries(), airSeries());

    expect(at2059[0].isPastSlot).toBe(false);
    expect(at2100[0].isPastSlot).toBe(true);
    expect(at2100.slice(1).some((d) => d.isPastSlot)).toBe(false);
  });
});
