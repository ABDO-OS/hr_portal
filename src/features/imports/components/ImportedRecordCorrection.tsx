import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { useHRActor } from "@/features/employees/hooks/useHREmployeeQueries";
import { cancelImportedRecord } from "@/features/imports/api/import-api";
import { refreshImportData } from "@/features/imports/hooks/import-cache";
import type { RecordsImportType } from "@/features/imports/types";
import { ConfirmDialog } from "@/shared/components/actions/ConfirmDialog";
import { FormDialog } from "@/shared/components/actions/FormDialog";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { DataRequestError } from "@/shared/lib/data-request-error";

export function ImportedRecordCorrection({ type, id, onBack, onDone }: {
  type: RecordsImportType; id: string; onBack: () => void; onDone: () => void;
}) {
  const actor = useHRActor();
  const cache = useQueryClient();
  const lock = useRef(false);
  const [state, setState] = useState<"confirm" | "pending" | "done" | "review">("confirm");
  const [error, setError] = useState("");

  async function cancel() {
    if (!actor || lock.current) return;
    lock.current = true;
    setState("pending");
    try {
      await cancelImportedRecord(type, id);
      await refreshImportData(cache, actor, type);
      setState("done");
    } catch (problem) {
      await refreshImportData(cache, actor, type);
      setError(problem instanceof DataRequestError && problem.kind === "denied"
        ? "غير مصرح لك بإلغاء هذا السجل."
        : "لم يمكن تأكيد الإلغاء. راجع حالة السجل قبل إعادة المحاولة.");
      setState("review");
    }
  }

  if (state === "done" || state === "review") {
    return (
      <FormDialog title={state === "done" ? "أُلغي السجل المستورد" : "مراجعة حالة السجل"}
        description={state === "done" ? "يبقى السجل الملغى محفوظًا. يمكنك معاينة الملف المصحح واستيراده في عملية منفصلة."
          : error} dirty={false} busy={false} onClose={onDone}>{() => state === "done"
          ? <Link className="ui-button justify-self-start" data-variant="primary" to={`/hr/imports?type=${type}`}>معاينة الاستيراد البديل</Link>
          : <FeedbackState kind="error" title="أغلق هذه النافذة وافتح السجل المحدّث." />}
      </FormDialog>
    );
  }

  return (
    <ConfirmDialog title="إلغاء السجل المستورد" confirmLabel="تأكيد إلغاء السجل المستورد"
      description="سيُستبعد السجل من الحسابات النشطة ويظل محفوظًا في التاريخ. استيراد السجل المصحح عملية منفصلة تتطلب معاينة وتأكيدًا."
      busy={state === "pending"} onClose={onBack} onConfirm={() => void cancel()} />
  );
}
