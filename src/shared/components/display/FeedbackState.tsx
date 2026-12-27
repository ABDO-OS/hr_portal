import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Clock3, Inbox, LoaderCircle, ShieldAlert } from "lucide-react";
import { messages } from "@/shared/config/messages";
import { cn } from "@/shared/lib/cn";

const feedback = {
  loading: { Icon: LoaderCircle, label: messages.loading, role: "status" },
  empty: { Icon: Inbox, label: messages.empty, role: undefined },
  error: { Icon: CircleAlert, label: messages.error, role: "alert" },
  forbidden: { Icon: ShieldAlert, label: messages.forbidden, role: undefined },
  success: { Icon: CircleCheck, label: "تم حفظ التغييرات", role: "status" },
  pending: { Icon: Clock3, label: "هذه الصفحة قيد التجهيز", role: undefined },
} as const;

type FeedbackStateProps = {
  kind: keyof typeof feedback;
  title?: string;
  description?: string;
  action?: ReactNode;
};

export function FeedbackState({ kind, title, description, action }: FeedbackStateProps) {
  const { Icon, label, role } = feedback[kind];

  return (
    <div className="feedback-panel" data-kind={kind}>
      <div className="feedback-message" role={role}>
        <span className="feedback-icon">
          <Icon aria-hidden="true" className={cn("size-5", kind === "loading" && "motion-safe:animate-spin")} />
        </span>
        <div className="min-w-0">
          <p className="font-semibold leading-7 wrap-anywhere">{title ?? label}</p>
          {description && <p className="mt-1 text-sm leading-7 text-muted-foreground">{description}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
