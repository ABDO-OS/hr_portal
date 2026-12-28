import { read, SSF, utils, type CellObject } from "xlsx";
import { verifyWorkbookArchive, validateFile, WorkbookError } from "./workbook-limits";

export type Cell = { value: unknown; text?: string; format?: string; date?: string; uncached?: boolean };
export type Grid = readonly (readonly (Cell | undefined)[])[];

function mapCell(cell: CellObject, date1904: boolean): Cell {
  if ((cell.f || cell.F) && (cell.v === undefined || cell.v === null || cell.t === "z" || cell.t === "e")) {
    return { value: undefined, uncached: true };
  }
  if (cell.t === "e") return { value: undefined, uncached: true };
  const result: Cell = { value: cell.v, text: cell.w, format: typeof cell.z === "string" ? cell.z : undefined };
  if (typeof cell.v === "number" && cell.z && SSF.is_date(cell.z)) {
    const date = SSF.parse_date_code(cell.v, { date1904 });
    if (date && !date.H && !date.M && !date.S && !date.u) {
      result.date = [String(date.y).padStart(4, "0"), String(date.m).padStart(2, "0"), String(date.d).padStart(2, "0")].join("-");
    }
  }
  return result;
}

export async function openWorkbook(file: File, signal?: AbortSignal) {
  validateFile(file);
  const buffer = await file.arrayBuffer();
  await verifyWorkbookArchive(buffer, signal);
  signal?.throwIfAborted();
  const book = read(buffer, { type: "array", cellFormula: true, cellNF: true, cellText: true, cellHTML: false,
    bookVBA: false, sheetStubs: true, sheetRows: 10002, WTF: true });
  const names = book.SheetNames.filter((_, index) => !book.Workbook?.Sheets?.[index]?.Hidden);
  if (!names.length || names.length > 48) throw new WorkbookError("اختر مصنفًا يحتوي على ورقة ظاهرة واحدة على الأقل وحتى ٤٨ ورقة.");
  const date1904 = Boolean(book.Workbook?.WBProps?.date1904);

  return {
    names,
    sheet(name: string): Grid {
      const sheet = names.includes(name) && book.Sheets[name];
      if (!sheet || !sheet["!ref"]) throw new WorkbookError("ورقة العمل المحددة فارغة.");
      const end = utils.decode_range(sheet["!fullref"] ?? sheet["!ref"]).e;
      if (end.r > 10000 || end.c >= 32 || (end.r + 1) * (end.c + 1) > 200000) {
        throw new WorkbookError("تتجاوز الورقة الحدود المحلية للصفوف أو الأعمدة أو الخلايا.");
      }
      return Array.from({ length: end.r + 1 }, (_, r) => Array.from({ length: end.c + 1 }, (_, c) => {
        const cell = sheet[utils.encode_cell({ r, c })];
        return cell ? mapCell(cell, date1904) : undefined;
      }));
    },
  };
}

export type OpenWorkbook = Awaited<ReturnType<typeof openWorkbook>>;
