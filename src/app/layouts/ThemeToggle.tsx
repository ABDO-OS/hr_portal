import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/app/providers/theme-context";
import { Button } from "@/shared/ui/Button";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const Icon = isDark ? Sun : Moon;

  return (
    <Button
      size="icon"
      variant="secondary"
      aria-label="الوضع الداكن"
      aria-pressed={isDark}
      title={isDark ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن"}
      onClick={toggleTheme}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}
