import { WeeklyRunCalendar } from "@/components/weekly-run-calendar";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">이번 주 달릴 날 고르기</h1>
        <p className="text-muted-foreground">
          서울, 오후 6–9시의 비와 미세먼지 예보로 오늘부터 7일 동안 달리기 좋은 날을 보여줍니다. 달릴 날 3일을 골라 두세요.
        </p>
      </header>
      <WeeklyRunCalendar />
      <footer className="text-xs text-muted-foreground">
        예보 데이터:{" "}
        <a href="https://open-meteo.com/" className="underline underline-offset-4">
          Open-Meteo.com
        </a>{" "}
        (CC BY 4.0)
      </footer>
    </main>
  );
}
