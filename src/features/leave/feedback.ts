import type { LeaveCommand } from "@/features/leave/types";
import { DataRequestError } from "@/shared/lib/data-request-error";

export function leaveError(error: unknown, operation: LeaveCommand["name"]) {
  if (!(error instanceof DataRequestError)) return "تعذّر حفظ التغييرات. راجع البيانات وحاول مرة أخرى.";
  if (error.kind === "denied") return "غير مصرح لك بتنفيذ هذا الإجراء.";
  if (error.kind === "temporary") return "تعذّر تأكيد نتيجة الطلب. حدّث البيانات وراجعها قبل المحاولة مجددًا.";
  if (error.kind === "duplicate") {
    if (operation === "leave_policy_save") return "اسم السياسة مستخدم بالفعل.";
    if (operation === "leave_assign_policy") return "لدى أحد الموظفين استحقاق لهذه السنة بالفعل. راجع الأرصدة قبل المحاولة.";
    return "يوجد سجل مطابق بالفعل. راجع سجل الإجازات.";
  }
  switch (error.code) {
    case "23503": return "استحقاق الإجازات غير محدد لأحد الموظفين في سنة ضمن الفترة المحددة.";
    case "23P01": return "تتداخل الفترة مع إجازة نشطة موجودة. راجع سجل الإجازات.";
    case "import_conflict": return "تتعارض الإجازة مع إجمالي مستورد من النوع نفسه. راجع السجل المستورد.";
    case "P0002": return "تغيّر السجل أو تعذّر العثور عليه. حدّث القائمة قبل المتابعة.";
    case "22023":
      if (operation === "leave_assign_policy") return "اختر سياسة نشطة وتحقق من أن جميع الموظفين المحددين لا يزالون نشطين.";
      if (operation === "leave_create_records") return "راجع التواريخ والأيام وتحقق من أن جميع الموظفين المحددين لا يزالون نشطين.";
      return "بعض القيم غير صالحة. راجع الحقول وحالة السياسة.";
    default: return "تعذّر حفظ التغييرات. راجع البيانات وحاول مرة أخرى.";
  }
}
