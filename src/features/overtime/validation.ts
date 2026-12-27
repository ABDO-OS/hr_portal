import { decimalValue, isDateOnly } from "@/shared/lib/input-validation";

export const maxHourlyRate = 9_999_999_999.99;

export function validateOvertimeRecord(date: string, inputHours: string, notes: string) {
  const hours = decimalValue(inputHours, 0.01, 24);
  return {
    hours,
    dateError: isDateOnly(date) ? undefined : "أدخل تاريخ عمل صالحًا.",
    hoursError: hours === null ? "أدخل عدد ساعات أكبر من صفر وحتى ٢٤ بمنزلتين عشريتين كحد أقصى." : undefined,
    notesError: [...notes].length > 2000 ? "الحد الأقصى للملاحظات ٢٠٠٠ حرف." : undefined,
  };
}
