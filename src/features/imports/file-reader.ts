import { validateFile, WorkbookError } from "./workbook-limits";

export async function readWorkbook(file: File, signal: AbortSignal) {
  validateFile(file);
  try {
    const { openWorkbook } = await import("./workbook");
    signal.throwIfAborted();
    return await openWorkbook(file, signal);
  } catch (error) {
    if (signal.aborted || error instanceof WorkbookError) throw error;
    throw new WorkbookError("تعذّرت قراءة المصنف. تحقّق من سلامة ملف Excel.");
  }
}
