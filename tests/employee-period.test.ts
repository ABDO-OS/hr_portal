import { describe, expect, it } from "vitest";
import { leaveLabel, isLeaveType, leaveLabels } from "@/features/employee/leave-types";
import { monthEnd, monthStart, reportingPeriod } from "@/features/employee/period";
import { formatReportingMonth, formatYear } from "@/shared/lib/formatters";

describe("employee reporting periods", () => {
  it("uses the Cairo date when URL parameters are missing or invalid", () => {
    const params = new URLSearchParams("year=0x7ea&month=13&employeeId=other");
    expect(reportingPeriod(params, "2026-12-01")).toEqual({ year: 2026, month: 12 });
    expect(reportingPeriod(new URLSearchParams("year=1900&month=01"), "2026-12-01")).toEqual({ year: 1900, month: 1 });
  });

  it("builds calendar month bounds without shifting a date or crossing the supported final year", () => {
    expect(monthStart(2024, 2)).toBe("2024-02-01");
    expect(monthEnd(2024, 2)).toBe("2024-02-29");
    expect(monthEnd(2025, 2)).toBe("2025-02-28");
    expect(monthEnd(9999, 12)).toBe("9999-12-31");
  });

  it("shows Gregorian months and years without an invented day", () => {
    expect(formatReportingMonth("2026-12-01")).toBe("ديسمبر ٢٠٢٦");
    expect(formatReportingMonth("2026-12-03")).toBe("غير محدد");
    expect(formatYear(2026)).toBe("٢٠٢٦");
  });

  it("maps all backend leave categories and uses a safe label for an unknown value", () => {
    expect(Object.keys(leaveLabels)).toHaveLength(8);
    expect(Object.keys(leaveLabels).every(isLeaveType)).toBe(true);
    expect(leaveLabel("work_injury")).toBe("إصابة عمل");
    expect(leaveLabel("fixture-unknown")).toBe("نوع غير محدد");
  });
});
