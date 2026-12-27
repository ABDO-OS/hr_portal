import type { OvertimeCommand } from "@/features/overtime/types";
import { DataRequestError } from "@/shared/lib/data-request-error";

export function overtimeError(error: unknown, operation: OvertimeCommand["name"]) {
  if (error instanceof DataRequestError) {
    if (error.kind === "denied") return "غير مصرح لك بتنفيذ هذا الإجراء.";
    if (error.kind === "temporary") return "تعذّر تأكيد نتيجة الطلب. حدّث البيانات قبل المحاولة مجددًا.";
    if (error.kind === "duplicate") return operation === "overtime_policy_save" ? "اسم السياسة مستخدم بالفعل."
      : "يوجد سجل نشط يدوي أو مستورد لأحد الموظفين في التاريخ المحدد. راجع السجل قبل المحاولة.";
    if (error.code === "P0002") return "تغيّر السجل أو تعذّر العثور عليه. حدّث القائمة قبل المتابعة.";
    if (error.code === "22023" && (operation === "overtime_assign_policy" || operation === "overtime_create_records")) {
      return "تحقق من نشاط الموظفين والسياسات. يلزم توفر سياسة نشطة لكل موظف عند تسجيل العمل الإضافي.";
    }
  }
  return "تعذّر حفظ التغييرات. راجع البيانات وحاول مرة أخرى.";
}
