import { cairoToday } from "@/shared/lib/formatters";

export function validYear(year: number) {
  return Number.isInteger(year) && year >= 1900 && year <= 9999;
}

export function validMonth(month: number) {
  return Number.isInteger(month) && month >= 1 && month <= 12;
}

export function monthStart(year: number, month: number) {
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

export function monthEnd(year: number, month: number) {
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return monthStart(year, month).slice(0, -2) + days;
}

export function reportingPeriod(params: URLSearchParams, today = cairoToday()) {
  const yearValue = params.get("year") ?? "";
  const monthValue = params.get("month") ?? "";
  const year = /^\d{4}$/u.test(yearValue) ? Number(yearValue) : 0;
  const month = /^\d{1,2}$/u.test(monthValue) ? Number(monthValue) : 0;
  return {
    year: validYear(year) ? year : Number(today.slice(0, 4)),
    month: validMonth(month) ? month : Number(today.slice(5, 7)),
  };
}
