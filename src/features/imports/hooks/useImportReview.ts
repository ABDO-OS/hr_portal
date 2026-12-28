import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { reconcileEmployees, sendImport } from "@/features/imports/api/import-api";
import { historyQuery, importRequestKey, initialHistory, refreshImportData, type ImportRequest } from "@/features/imports/hooks/import-cache";
import type { Identity, ImportPayload, ImportResult, Reconciliation } from "@/features/imports/types";
import { DataRequestError } from "@/shared/lib/data-request-error";

type Review = { payload: ImportPayload; result: ImportResult; sourceRows: readonly (readonly number[])[] };
type Phase = "match" | "preview" | "commit" | "refresh";

function errorMessage(error: unknown) {
  return error instanceof DataRequestError && error.kind === "denied" ? "غير مصرح لك بتنفيذ الاستيراد."
    : "تعذّر إتمام الطلب. راجع البيانات والاتصال ثم أعد المحاولة.";
}

export function useImportReview(actor: string) {
  const cache = useQueryClient();
  const key = importRequestKey(actor);
  const request = useQuery<ImportRequest | null>({ queryKey: key, queryFn: skipToken, gcTime: Infinity }).data;
  const [phase, setPhase] = useState<Phase>();
  const [review, setReview] = useState<Review>();
  const [match, setMatch] = useState<Reconciliation>();
  const [error, setError] = useState("");
  const work = useRef<AbortController>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      work.current?.abort();
      work.current = null;
    };
  }, []);

  function resetPreview() {
    work.current?.abort();
    work.current = null;
    setPhase(undefined);
    setReview(undefined);
    setError("");
  }

  function resetReview() {
    resetPreview();
    setMatch(undefined);
  }

  async function read<Output>(kind: "match" | "preview", run: (signal: AbortSignal) => Promise<Output>, apply: (value: Output) => void) {
    if (work.current || cache.getQueryData<ImportRequest>(key)) return;
    const controller = new AbortController();
    work.current = controller;
    setPhase(kind);
    setError("");
    try {
      const result = await run(controller.signal);
      if (!controller.signal.aborted) apply(result);
    } catch (problem) {
      if (!controller.signal.aborted) setError(errorMessage(problem));
    } finally {
      if (!controller.signal.aborted) {
        work.current = null;
        setPhase(undefined);
      }
    }
  }

  async function matchEmployees(leave: Identity[], overtime: Identity[]) {
    setReview(undefined);
    setMatch(undefined);
    await read("match", (signal) => reconcileEmployees(leave, overtime, signal), setMatch);
  }

  async function preview(payload: ImportPayload, sourceRows: Review["sourceRows"]) {
    setReview(undefined);
    await read("preview", (signal) => sendImport(payload, undefined, signal),
      (result) => setReview({ payload, result, sourceRows }));
  }

  async function refresh(requestToRefresh = request) {
    if (requestToRefresh?.phase !== "uncertain") return;
    if (mounted.current) {
      setPhase("refresh");
      setError("");
    }
    try {
      await refreshImportData(cache, actor, requestToRefresh.type, true);
      if (cache.getQueryData(key) !== requestToRefresh) return;
      await cache.fetchQuery(historyQuery(actor, initialHistory));
      if (cache.getQueryData(key) !== requestToRefresh) return;
      cache.setQueryData(key, null);
      if (mounted.current) setError("تم تحديث السجل والبيانات. راجع النتيجة وأنشئ معاينة جديدة قبل أي محاولة.");
    } catch {
      if (mounted.current) setError("تعذّر تحديث سجل الاستيراد والبيانات. أعد التحديث قبل بدء معاينة جديدة.");
    } finally {
      if (mounted.current) setPhase(undefined);
    }
  }

  async function commit() {
    if (work.current || cache.getQueryData<ImportRequest>(key) || !review || review.result.status !== "preview" ||
        review.result.blocked_rows !== 0 || !review.result.preview_token) return;
    setPhase("commit");
    setError("");
    const { payload, sourceRows } = review;
    const token = review.result.preview_token;
    const marker = cache.setQueryData<ImportRequest>(key, { type: payload.p_import_type, phase: "pending" });
    setReview(undefined);
    try {
      const confirmed = await sendImport(payload, token);
      if (cache.getQueryData(key) !== marker) return;
      if (confirmed.status === "committed") await refreshImportData(cache, actor, payload.p_import_type);
      if (cache.getQueryData(key) !== marker) return;
      cache.setQueryData(key, null);
      if (!mounted.current) return;
      if (confirmed.status === "blocked" || confirmed.status === "stale_preview") {
        setReview({ payload, result: confirmed, sourceRows });
      }
      return confirmed;
    } catch (problem) {
      if (cache.getQueryData(key) !== marker) return;
      if (problem instanceof DataRequestError && (problem.kind === "denied" || problem.code === "22023")) {
        cache.setQueryData(key, null);
        if (mounted.current) setError(errorMessage(problem));
      } else {
        const uncertain = cache.setQueryData<ImportRequest>(key, { type: payload.p_import_type, phase: "uncertain" });
        if (mounted.current) setError("تعذّر تأكيد نتيجة الكتابة. جارٍ تحديث سجل الاستيراد والبيانات.");
        await refresh(uncertain);
      }
    } finally {
      if (mounted.current) setPhase(undefined);
    }
  }

  return { phase, review, match, error, request, resetReview, resetPreview, matchEmployees, preview, commit, refresh };
}
