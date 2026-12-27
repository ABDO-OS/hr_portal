import { cn } from "@/shared/lib/cn";

const tones = {
  positive: "bg-success/10 text-success",
  neutral: "bg-muted text-muted-foreground",
  warning: "bg-warning/10 text-warning",
};

export function StatusBadge({ label, tone = "neutral" }: { label: string; tone?: keyof typeof tones }) {
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-sm font-medium", tones[tone])}>{label}</span>;
}
