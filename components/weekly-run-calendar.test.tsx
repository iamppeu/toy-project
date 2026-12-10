import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { WeeklyRunCalendar } from "@/components/weekly-run-calendar";

const DATES = [
  "2026-12-10",
  "2026-12-11",
  "2026-12-12",
  "2026-12-13",
  "2026-12-14",
  "2026-12-15",
  "2026-12-16",
];
const STORAGE_KEY = "weekly-run-calendar:picks";

// 12-11 저녁에 비, 12-12 저녁에 미세먼지 나쁨, 12-15·16은 미세먼지 값 없음(Open-Meteo 5일 한계)
function rainBody() {
  const time: string[] = [];
  const precipitation_probability: number[] = [];
  const precipitation: number[] = [];
  for (const date of DATES) {
    for (let h = 0; h < 24; h++) {
      time.push(`${date}T${String(h).padStart(2, "0")}:00`);
      const rainy = date === "2026-12-11" && h === 19;
      precipitation_probability.push(rainy ? 80 : 20);
      precipitation.push(rainy ? 1.2 : 0);
    }
  }
  return { hourly: { time, precipitation_probability, precipitation } };
}

function airBody() {
  const time: string[] = [];
  const pm10: (number | null)[] = [];
  const pm2_5: (number | null)[] = [];
  for (const date of DATES) {
    for (let h = 0; h < 24; h++) {
      time.push(`${date}T${String(h).padStart(2, "0")}:00`);
      const missing = date === "2026-12-15" || date === "2026-12-16";
      const dusty = date === "2026-12-12";
      pm10.push(missing ? null : dusty ? 100 : 25);
      pm2_5.push(missing ? null : dusty ? 60 : 20);
    }
  }
  return { hourly: { time, pm10, pm2_5 } };
}

type Reply = "ok" | "fail" | "pending";

function mockFetch({ rain = "ok", air = "ok" }: { rain?: Reply; air?: Reply } = {}) {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    const isAir = url.includes("air-quality");
    const reply = isAir ? air : rain;
    if (reply === "pending") return new Promise<Response>(() => {});
    if (reply === "fail") return Promise.resolve(new Response("error", { status: 500 }));
    return Promise.resolve(Response.json(isAir ? airBody() : rainBody()));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function setNow(iso: string) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(iso));
}

async function dayCards() {
  const list = await screen.findByRole("list", { name: "7일 달리기 달력" });
  return within(list).getAllByRole("listitem");
}

function pickButton(card: HTMLElement) {
  return within(card).getByRole("button");
}

beforeEach(() => {
  localStorage.clear();
  setNow("2026-12-10T06:00:00Z"); // 12-10 15:00 KST
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("WeeklyRunCalendar", () => {
  test("오늘부터 6일 뒤까지 7개의 날짜를 보여주고 오늘을 구별한다", async () => {
    mockFetch();
    render(<WeeklyRunCalendar />);

    const cards = await dayCards();
    expect(cards).toHaveLength(7);
    expect(cards[0]).toHaveTextContent("12월 10일 (목)");
    expect(cards[0]).toHaveTextContent("오늘");
    expect(cards[6]).toHaveTextContent("12월 16일 (수)");
    expect(cards.slice(1).some((c) => c.textContent?.includes("오늘"))).toBe(false);
  });

  test("날마다 좋음·나쁨과 비·미세먼지 근거를 보여준다", async () => {
    mockFetch();
    render(<WeeklyRunCalendar />);

    const cards = await dayCards();
    // 비 기준에 걸리지 않고 미세먼지 보통
    expect(cards[0]).toHaveTextContent("좋음");
    expect(cards[0]).toHaveTextContent("강수확률 20%");
    expect(cards[0]).toHaveTextContent("미세먼지 보통");
    // 비 때문에 나쁨
    expect(cards[1]).toHaveTextContent("나쁨");
    expect(cards[1]).toHaveTextContent("강수확률 80%");
    // 미세먼지 때문에 나쁨
    expect(cards[2]).toHaveTextContent("나쁨");
    expect(cards[2]).toHaveTextContent("미세먼지 나쁨");
    expect(cards[2]).toHaveTextContent("강수확률 20%");
  });

  test("미세먼지 예보가 없는 날은 '미세먼지 예보 없음'을 보이고 비로만 판단한다", async () => {
    mockFetch();
    render(<WeeklyRunCalendar />);

    const cards = await dayCards();
    for (const card of cards.slice(5)) {
      expect(card).toHaveTextContent("미세먼지 예보 없음");
      expect(card).toHaveTextContent("좋음");
    }
  });

  test("날짜를 누르면 고르고 다시 누르면 취소하며 고른 수를 보여준다", async () => {
    mockFetch();
    render(<WeeklyRunCalendar />);

    const cards = await dayCards();
    expect(screen.getByText("고른 날 0/3")).toBeInTheDocument();

    fireEvent.click(pickButton(cards[1]));
    expect(pickButton(cards[1])).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("고른 날 1/3")).toBeInTheDocument();

    fireEvent.click(pickButton(cards[1]));
    expect(pickButton(cards[1])).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("고른 날 0/3")).toBeInTheDocument();
  });

  test("3일을 고른 뒤 다른 날을 누르면 늘지 않고 3일까지라는 안내가 보인다", async () => {
    mockFetch();
    render(<WeeklyRunCalendar />);

    const cards = await dayCards();
    for (const i of [0, 2, 4]) fireEvent.click(pickButton(cards[i]));
    expect(screen.getByText("고른 날 3/3")).toBeInTheDocument();

    fireEvent.click(pickButton(cards[5]));
    expect(pickButton(cards[5])).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("고른 날 3/3")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("3일까지만 고를 수 있습니다");
  });

  test("고른 날은 다시 열어도 그대로 보인다", async () => {
    mockFetch();
    const first = render(<WeeklyRunCalendar />);
    fireEvent.click(pickButton((await dayCards())[3]));
    first.unmount();

    render(<WeeklyRunCalendar />);
    const cards = await dayCards();
    expect(pickButton(cards[3])).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("고른 날 1/3")).toBeInTheDocument();
  });

  test("지난 날짜에 고른 기록은 보이지 않고 고른 수에 들어가지 않는다", async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(["2026-12-08", "2026-12-09", "2026-12-11"]));
    mockFetch();
    render(<WeeklyRunCalendar />);

    const cards = await dayCards();
    expect(pickButton(cards[1])).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("고른 날 1/3")).toBeInTheDocument();
    expect(screen.queryByText(/12월 9일/)).not.toBeInTheDocument();
  });

  test("오늘 오후 9시가 지나면 오늘은 지난 시간대로 보이고 고를 수 없다", async () => {
    setNow("2026-12-10T12:30:00Z"); // 21:30 KST
    mockFetch();
    render(<WeeklyRunCalendar />);

    const cards = await dayCards();
    expect(cards[0]).toHaveTextContent("지난 시간대");
    expect(pickButton(cards[0])).toBeDisabled();
    expect(pickButton(cards[1])).toBeEnabled();
  });

  test("예보를 불러오는 동안 진행 중임을 보여준다", async () => {
    mockFetch({ rain: "pending", air: "pending" });
    render(<WeeklyRunCalendar />);

    expect(await screen.findByText("예보를 불러오는 중입니다")).toBeInTheDocument();
  });

  test("비 예보를 불러오지 못하면 오류와 다시 시도 버튼을 보이고, 다시 시도로 회복한다", async () => {
    const fetchMock = mockFetch({ rain: "fail" });
    render(<WeeklyRunCalendar />);

    expect(await screen.findByText("비 예보를 불러오지 못했습니다")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "7일 달리기 달력" })).not.toBeInTheDocument();

    fetchMock.mockImplementation((input: RequestInfo | URL) =>
      Promise.resolve(
        Response.json(String(input).includes("air-quality") ? airBody() : rainBody()),
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));

    expect(await dayCards()).toHaveLength(7);
  });

  test("미세먼지 예보만 실패하면 비로 판단하고 확인하지 못했다고 알린다", async () => {
    mockFetch({ air: "fail" });
    render(<WeeklyRunCalendar />);

    const cards = await dayCards();
    expect(screen.getByText("미세먼지 예보를 확인하지 못했습니다")).toBeInTheDocument();
    expect(cards[2]).toHaveTextContent("좋음");
    expect(cards[1]).toHaveTextContent("나쁨");
  });
});
