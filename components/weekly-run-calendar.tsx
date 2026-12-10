"use client";

import { useEffect, useState } from "react";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchAir, fetchRain } from "@/lib/open-meteo";
import { buildWeek, type RunDay } from "@/lib/run-forecast";
import { loadPicks, MAX_PICKS, savePicks } from "@/lib/run-picks";
import { cn } from "@/lib/utils";

type LoadState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; week: RunDay[]; airFailed: boolean };

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function dateLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WEEKDAYS[d.getUTCDay()]})`;
}

function rainEvidence(rain: RunDay["rain"]): string {
  if (!rain) return "비 예보 없음";
  const parts = [`강수확률 ${rain.maxProbability ?? 0}%`];
  if ((rain.maxPrecipitation ?? 0) >= 0.1) parts.push(`강수량 ${rain.maxPrecipitation}mm`);
  return parts.join(" · ");
}

function dustEvidence(day: RunDay, airFailed: boolean): string {
  if (day.dust) return `미세먼지 ${day.dust}`;
  return airFailed ? "미세먼지 확인 못 함" : "미세먼지 예보 없음";
}

export function WeeklyRunCalendar() {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [storedPicks, setStoredPicks] = useState<string[]>([]);
  const [limitNotice, setLimitNotice] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [rain, air] = await Promise.allSettled([fetchRain(), fetchAir()]);
      if (cancelled) return;
      setStoredPicks(loadPicks());
      if (rain.status === "rejected") {
        setState({ status: "error" });
        return;
      }
      const airData = air.status === "fulfilled" ? air.value : null;
      setState({
        status: "ready",
        week: buildWeek(new Date(), rain.value, airData),
        airFailed: airData === null,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (state.status === "loading") {
    return (
      <section aria-busy="true" className="flex flex-col gap-4">
        <p aria-live="polite" className="text-sm text-muted-foreground">
          예보를 불러오는 중입니다
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      </section>
    );
  }

  if (state.status === "error") {
    return (
      <Alert variant="destructive">
        <AlertTitle>비 예보를 불러오지 못했습니다</AlertTitle>
        <AlertDescription>
          달리기 좋은 날을 판단하려면 비 예보가 필요합니다. 잠시 뒤 다시 시도해 주세요.
        </AlertDescription>
        <AlertAction>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setState({ status: "loading" });
              setAttempt((n) => n + 1);
            }}
          >
            다시 시도
          </Button>
        </AlertAction>
      </Alert>
    );
  }

  const { week, airFailed } = state;
  const selectable = new Set(week.filter((d) => !d.isPastSlot).map((d) => d.date));
  const picks = storedPicks.filter((date) => selectable.has(date));

  function toggle(date: string) {
    if (picks.includes(date)) {
      const next = picks.filter((d) => d !== date);
      setStoredPicks(next);
      savePicks(next);
      setLimitNotice(false);
    } else if (picks.length >= MAX_PICKS) {
      setLimitNotice(true);
    } else {
      const next = [...picks, date].sort();
      setStoredPicks(next);
      savePicks(next);
      setLimitNotice(false);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p aria-live="polite" className="text-base font-semibold">
          고른 날 {picks.length}/{MAX_PICKS}
        </p>
        <p role="status" className="text-sm text-muted-foreground">
          {limitNotice ? `달릴 날은 ${MAX_PICKS}일까지만 고를 수 있습니다. 다른 날을 고르려면 먼저 하나를 취소하세요.` : ""}
        </p>
      </div>

      {airFailed && (
        <Alert>
          <AlertTitle>미세먼지 예보를 확인하지 못했습니다</AlertTitle>
          <AlertDescription>지금은 비 예보로만 좋음과 나쁨을 판단했습니다.</AlertDescription>
        </Alert>
      )}

      <ul aria-label="7일 달리기 달력" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-7">
        {week.map((day) => {
          const picked = picks.includes(day.date);
          const label = dateLabel(day.date);
          return (
            <li key={day.date} className="flex">
              <Card
                size="sm"
                className={cn(
                  "w-full",
                  day.isToday && "bg-muted",
                  picked && "ring-2 ring-primary",
                  day.isPastSlot && "opacity-60",
                )}
              >
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center gap-2">
                    {label}
                    {day.isToday && <Badge>오늘</Badge>}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-2">
                  {day.isPastSlot && <Badge variant="secondary">지난 시간대</Badge>}
                  <p
                    className={cn(
                      "text-xl font-semibold",
                      day.verdict === "나쁨" ? "text-destructive" : "text-primary",
                    )}
                  >
                    {day.verdict}
                  </p>
                  <div className="flex flex-col gap-1 text-muted-foreground">
                    <p>{rainEvidence(day.rain)}</p>
                    <p>{dustEvidence(day, airFailed)}</p>
                  </div>
                </CardContent>
                <CardFooter>
                  <Button
                    className="w-full"
                    variant={picked ? "default" : "outline"}
                    aria-pressed={picked}
                    aria-label={`${label} 달릴 날로 고르기`}
                    disabled={day.isPastSlot}
                    onClick={() => toggle(day.date)}
                  >
                    {picked ? "뛰자!" : "뛸까?"}
                  </Button>
                </CardFooter>
              </Card>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
