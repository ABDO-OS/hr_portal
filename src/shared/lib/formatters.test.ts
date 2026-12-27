import { describe, expect, it } from "vitest";
import { messages } from "@/shared/config/messages";
import { cairoToday, formatAmount, formatDateOnly, formatNumber } from "@/shared/lib/formatters";

describe("Arabic formatting", () => {
  it("distinguishes missing, zero and negative quantities", () => {
    expect(formatNumber(null)).toBe(messages.unavailable);
    expect(formatNumber(undefined)).toBe(messages.unavailable);
    expect(formatNumber(Number.NaN)).toBe(messages.unavailable);
    expect(formatNumber(0)).toBe("٠");
    expect(formatNumber(-2.5)).toMatch(/-٢٫٥/u);
  });

  it("only renders a currency when one is supplied", () => {
    expect(formatAmount(12.5)).toBe("١٢٫٥");
    expect(formatAmount(null, "EGP")).toBe(messages.unavailable);
    expect(formatAmount(0, "EGP")).toMatch(/ج\.م/u);
  });

  it("validates ISO calendar dates without rolling them over", () => {
    expect(formatDateOnly("2024-02-29")).toBe("٢٩ فبراير ٢٠٢٤");
    expect(formatDateOnly("2025-02-29")).toBe(messages.unavailable);
    expect(formatDateOnly("2026-01-01T00:00:00Z")).toBe(messages.unavailable);
    expect(formatDateOnly("0000-01-01")).toBe(messages.unavailable);
  });

  it("uses Cairo midnight in winter and summer", () => {
    expect(cairoToday(new Date("2026-01-01T21:59:00Z"))).toBe("2026-01-01");
    expect(cairoToday(new Date("2026-01-01T22:01:00Z"))).toBe("2026-01-02");
    expect(cairoToday(new Date("2026-07-01T21:01:00Z"))).toBe("2026-07-02");
  });
});
