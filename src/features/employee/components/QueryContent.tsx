import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { EmployeeReadError } from "@/features/employee/api/employee-api";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { LoadingSkeleton } from "@/shared/components/display/LoadingSkeleton";
import { messages } from "@/shared/config/messages";
import { Button } from "@/shared/ui/Button";

export function QueryContent<T>({ result, children }: {
  result: UseQueryResult<T, Error>;
  children: (data: T) => ReactNode;
}) {
  if (result.isError) {
    if (result.error instanceof EmployeeReadError && result.error.kind === "denied") {
      return <FeedbackState kind="forbidden" />;
    }

    return (
      <FeedbackState kind="error"
        action={<Button variant="secondary" isLoading={result.isFetching} onClick={() => void result.refetch()}>{messages.retry}</Button>}
      />
    );
  }
  if (!result.isSuccess) return <LoadingSkeleton />;
  return children(result.data);
}
