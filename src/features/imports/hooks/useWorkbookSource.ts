import { useEffect, useRef, useState } from "react";
import { readWorkbook } from "@/features/imports/file-reader";
import type { OpenWorkbook } from "@/features/imports/workbook";
import { WorkbookError } from "@/features/imports/workbook-limits";

export function useWorkbookSource() {
  const [file, setFile] = useState<File>();
  const [workbook, setWorkbook] = useState<OpenWorkbook>();
  const [sheet, setSheet] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController>(null);

  useEffect(() => () => request.current?.abort(), []);

  function remove() {
    request.current?.abort();
    request.current = null;
    setFile(undefined);
    setWorkbook(undefined);
    setSheet("");
    setError("");
    setLoading(false);
  }

  async function select(next: File) {
    remove();
    setFile(next);
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const opened = await readWorkbook(next, controller.signal);
      if (controller.signal.aborted) return;
      setWorkbook(opened);
      setSheet(opened.names.length === 1 ? opened.names[0] ?? "" : "");
    } catch (problem) {
      if (!controller.signal.aborted) setError(problem instanceof WorkbookError ? problem.message : "تعذّر قراءة الملف.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return { file, workbook, sheet, setSheet, loading, error, select, remove };
}
