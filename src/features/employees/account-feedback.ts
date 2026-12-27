import { AccountRequestError } from "@/features/employees/api/account-api";
import type { AccountIntent } from "@/features/employees/types";

export const accountActions = {
  create: {
    label: "إنشاء حساب دخول",
    description: "سيتمكن الموظف من الدخول بكوده وكلمة المرور التي تحددها.",
    success: "تم إنشاء حساب الدخول.",
  },
  reset_password: {
    label: "إعادة تعيين كلمة المرور",
    description: "سيحتاج الموظف إلى كلمة المرور الجديدة للدخول، وستُنهى جلساته الحالية.",
    success: "تم تعيين كلمة المرور الجديدة وإنهاء جلسات الموظف.",
  },
  deactivate: {
    label: "تعطيل الموظف",
    description: "سيُمنع الموظف من الدخول إلى البوابة، وستظل بياناته وسجلاته محفوظة.",
    success: "تم تعطيل الموظف.",
  },
  reactivate: {
    label: "إعادة تنشيط الموظف",
    description: "سيُعاد تفعيل الموظف. إذا كان لديه حساب دخول مرتبط، فسيتمكن من تسجيل الدخول مجددًا.",
    success: "تمت إعادة تنشيط الموظف.",
  },
  finish_deactivation: {
    label: "استكمال تعطيل حساب الدخول",
    description: "سيُعاد طلب حظر تسجيل الدخول للحساب المرتبط بعد تعطيل وصول الموظف إلى البوابة.",
    success: "تم استكمال تعطيل حساب الدخول.",
  },
} as const satisfies Record<AccountIntent, { label: string; description: string; success: string }>;

export type AccountOutcome = {
  kind: "success" | "error";
  message: string;
  mayNeedBan?: boolean;
  cleanupRequired?: boolean;
};

export const cleanupRequiredMessage = "تعذّر ربط حساب الدخول. يلزم أن يراجع مسؤول النظام الحساب غير المرتبط قبل إعادة الإنشاء.";

export function accountFailure(intent: AccountIntent, error: unknown): AccountOutcome {
  const { code, status } = error instanceof AccountRequestError ? error : { status: 0, code: undefined };
  const mayNeedBan = (intent === "deactivate" || intent === "finish_deactivation") && (status === 0 || status >= 500);
  const outcome = (message: string, cleanupRequired?: boolean): AccountOutcome => ({
    kind: "error", message, mayNeedBan, cleanupRequired,
  });
  switch (code) {
    case "account_link_failed_admin_cleanup_required":
    case "auth_account_creation_unverified":
      return outcome(cleanupRequiredMessage, true);
    case "account_link_failed_and_creation_rolled_back":
      return outcome("تعذّر ربط الحساب وأُلغيت عملية إنشائه. راجع حالة الحساب قبل إعادة المحاولة.");
    case "auth_account_creation_failed":
      if (status === 409) {
        return outcome("رفض الخادم إنشاء الحساب. يرجى مراجعة مسؤول النظام إذا كانت الحالة تشير إلى عدم وجود حساب.");
      }
      break;
    case "portal_access_disabled_auth_ban_pending_retry":
      return outcome("توقف وصول الموظف إلى البوابة، وتعذّر إتمام حظر تسجيل الدخول. راجع الحالة ثم أكمل التعطيل.");
    case "password_reset_failed_sessions_invalidated":
      return outcome("أُنهِيت جلسات الموظف وتعذّر تأكيد تغيير كلمة المرور. راجع الحالة قبل إعادة التعيين.");
    case "hr_accounts_are_protected":
      return outcome("حسابات الموارد البشرية محمية ولا يمكن إدارتها من هذه الصفحة.");
    case "employee_account_already_exists":
      return outcome("يوجد حساب مرتبط بالفعل. راجع حالة الحساب المحدّثة.");
  }
  if (status === 401) return outcome("انتهت صلاحية الجلسة. سجّل الدخول من جديد.");
  if (status === 403) return outcome("لا تملك صلاحية تنفيذ هذا الإجراء.");
  return outcome("تعذّر تأكيد نتيجة الإجراء. راجع حالة الموظف وحسابه بعد تحديثها قبل المحاولة مجددًا.");
}
