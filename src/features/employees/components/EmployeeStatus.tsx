import { StatusBadge } from "@/shared/components/display/StatusBadge";

export function EmployeeStatus({ active }: { active: boolean }) {
  return <StatusBadge label={active ? "نشط" : "غير نشط"} tone={active ? "positive" : "neutral"} />;
}

export function AccountStatus({ linked, active }: { linked: boolean; active: boolean | null }) {
  if (!linked) return <StatusBadge label="بلا حساب دخول" />;
  if (active === null) return <StatusBadge label="حالة الحساب غير متاحة" tone="warning" />;
  return <StatusBadge label={active ? "حساب نشط" : "حساب معطّل"} tone={active ? "positive" : "warning"} />;
}
