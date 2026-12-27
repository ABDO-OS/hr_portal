import { LogOut } from "lucide-react";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { authMessages } from "@/features/auth/messages";
import { Button } from "@/shared/ui/Button";

export function SignOutButton({
  compact = false,
  onSignOut,
}: {
  compact?: boolean;
  onSignOut?: () => void;
}) {
  const { signOut } = useAuth();

  return (
    <Button
      variant="secondary"
      size={compact ? "icon" : "default"}
      aria-label={authMessages.signOut}
      title={authMessages.signOut}
      onClick={() => {
        void signOut();
        onSignOut?.();
      }}
    >
      <LogOut aria-hidden="true" className="rtl:-scale-x-100" />
      <span className={compact ? "hidden sm:inline" : undefined}>{authMessages.signOut}</span>
    </Button>
  );
}
