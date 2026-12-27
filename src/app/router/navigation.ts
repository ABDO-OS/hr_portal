import {
  BadgeCheck, CalendarDays, ChartNoAxesCombined, Clock,
  Files, House, LayoutDashboard, Settings2, Users, type LucideIcon,
} from "lucide-react";

type Section = {
  path: string;
  label: string;
  icon: LucideIcon;
};

export const employeeSections = [
  { path: "", label: "الرئيسية", icon: House },
  { path: "leave", label: "إجازاتي", icon: CalendarDays },
  { path: "overtime", label: "العمل الإضافي", icon: Clock },
  { path: "profile", label: "بياناتي", icon: BadgeCheck },
] as const satisfies readonly Section[];

export const hrSections = [
  { path: "", label: "لوحة التحكم", icon: LayoutDashboard },
  { path: "employees", label: "الموظفون", icon: Users },
  { path: "leave", label: "إدارة الإجازات", icon: CalendarDays },
  { path: "overtime", label: "إدارة العمل الإضافي", icon: Clock },
  { path: "policies", label: "السياسات", icon: Settings2 },
  { path: "imports", label: "استيراد الملفات", icon: Files },
  { path: "reports", label: "التقارير", icon: ChartNoAxesCombined },
] satisfies readonly Section[];

export const areaTitles = {
  employee: "بوابة الموظف",
  hr: "الموارد البشرية",
} as const;

export type Area = keyof typeof areaTitles;
export type { Section };
