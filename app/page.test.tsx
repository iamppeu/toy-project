import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import Home from "@/app/page";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("홈 화면은 달릴 날 고르기 제목과 예보 출처를 보여준다", () => {
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
  render(<Home />);

  expect(
    screen.getByRole("heading", { level: 1, name: "이번 주 달릴 날 고르기" })
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Open-Meteo.com" })).toHaveAttribute(
    "href",
    "https://open-meteo.com/"
  );
});
