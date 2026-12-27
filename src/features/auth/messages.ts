import type { Denial, FailureKind } from "@/features/auth/types";

export const authMessages = {
  signIn: "تسجيل الدخول",
  signOut: "تسجيل الخروج",
  expired: "انتهت الجلسة. سجّل الدخول مجدداً.",
  configuration: "خدمة تسجيل الدخول غير مهيأة. تواصل مع إدارة النظام.",
  verification: "جارٍ التحقق من الجلسة…",
} as const;

const invalidCredentials = "تعذر تسجيل الدخول. تحقق من بيانات الحساب وكلمة المرور.";

export const signInErrors: Record<FailureKind, string> = {
  credentials: invalidCredentials,
  expired: invalidCredentials,
  forbidden: invalidCredentials,
  temporary: "تعذر الاتصال بخدمة تسجيل الدخول. حاول مرة أخرى.",
  limited: "محاولات كثيرة. انتظر قليلاً ثم حاول مرة أخرى.",
  unexpected: "تعذر تسجيل الدخول. حاول مرة أخرى.",
};

export const denialMessages: Record<Denial, string> = {
  missing: "لم يُربط حسابك بملف في البوابة. تواصل مع الموارد البشرية.",
  inactive: "حسابك غير نشط. تواصل مع الموارد البشرية.",
  unlinked: "حسابك غير مرتبط بموظف. تواصل مع الموارد البشرية.",
  forbidden: "حسابك لا يملك صلاحية دخول البوابة. تواصل مع الموارد البشرية.",
};
