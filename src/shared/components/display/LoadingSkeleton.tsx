import { messages } from "@/shared/config/messages";

export function LoadingSkeleton() {
  return (
    <div className="table-loading" role="status">
      <p className="text-sm text-muted-foreground">{messages.loading}</p>
      <div className="grid gap-2 motion-safe:animate-pulse" aria-hidden="true">
        <span className="h-8 w-full rounded-md bg-muted" />
        <span className="h-8 w-full rounded-md bg-muted" />
        <span className="h-8 w-full rounded-md bg-muted" />
      </div>
    </div>
  );
}
