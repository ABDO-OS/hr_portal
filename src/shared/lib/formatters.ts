import { locale, timeZone } from "@/shared/config/locale";
import { messages } from "@/shared/config/messages";

const numberFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
const yearFormat = new Intl.NumberFormat(locale, { useGrouping: false });
const monthFormat = new Intl.DateTimeFormat(locale, { calendar: "gregory", timeZone: "UTC", month: "long" });
const periodFormat = new Intl.DateTimeFormat(locale, {
  calendar: "gregory", timeZone: "UTC", month: "long", year: "numeric",
});
const dateOnlyFormat = new Intl.DateTimeFormat(locale, {
  calendar: "gregory",
  timeZone: "UTC",
  year: "numeric",
  month: "long",
  day: "numeric",
});
const cairoCalendar = new Intl.DateTimeFormat("en-CA", {
  calendar: "gregory",
  numberingSystem: "latn",
  timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatNumber(value: number | null | undefined) {
  return value == null || !Number.isFinite(value) ? messages.unavailable : numberFormat.format(value);
}

export function formatAmount(value: number | null | undefined, currency?: string) {
  if (!currency || value == null || !Number.isFinite(value)) return formatNumber(value);

  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(value);
}

export function formatYear(year: number) {
  return yearFormat.format(year);
}

export function formatMonth(month: number) {
  return monthFormat.format(new Date(Date.UTC(2024, month - 1, 1)));
}

export function formatReportingMonth(value: string | null) {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])-01$/u.test(value)) return messages.unavailable;
  return periodFormat.format(new Date(`${value}T00:00:00Z`));
}

export function formatDateOnly(value: string | null | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/u.test(value) || value.startsWith("0000")) {
    return messages.unavailable;
  }

  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    return messages.unavailable;
  }

  return dateOnlyFormat.format(date);
}

export function cairoToday(now = new Date()) {
  const { year, month, day } = Object.fromEntries(
    cairoCalendar.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  if (!year || !month || !day) throw new RangeError("Incomplete Gregorian calendar date");
  return `${year.padStart(4, "0")}-${month}-${day}`;
}
