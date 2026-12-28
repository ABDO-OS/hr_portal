export const workbookLimit = 6 * 1024 * 1024;
const expandedLimit = 32 * 1024 * 1024;

export class WorkbookError extends Error {}

export function validateFile(file: Pick<File, "name" | "size">) {
  if (!/\.xlsx$/iu.test(file.name)) throw new WorkbookError("اختر ملف Excel بصيغة ‎.xlsx.");
  if (!file.size || file.size > workbookLimit) throw new WorkbookError("حجم الملف يجب أن يكون أكبر من صفر وحتى ٦ ميبيبايت.");
  if ([...file.name.trim()].length > 255) throw new WorkbookError("الحد الأقصى لاسم الملف ٢٥٥ حرفًا.");
}

function invalidZip(): never {
  throw new WorkbookError("تعذّرت قراءة الملف. تحقّق من أنه مصنف Excel سليم وغير مشفر.");
}

function archiveLimit(): never {
  throw new WorkbookError("يتجاوز المصنف حدود المعالجة المحلية. استخدم مصنفًا أصغر.");
}

// Check archive bounds before SheetJS inflates and parses the workbook.
export async function verifyWorkbookArchive(buffer: ArrayBuffer, signal?: AbortSignal) {
  const zip = new DataView(buffer);
  let end = buffer.byteLength - 22;
  const minEnd = Math.max(0, end - 65535);
  while (end >= minEnd && (zip.getUint32(end, true) !== 0x06054b50 || end + 22 + zip.getUint16(end + 20, true) !== buffer.byteLength)) end--;
  if (end < minEnd || zip.getUint16(end + 4, true) || zip.getUint16(end + 6, true)) invalidZip();

  const count = zip.getUint16(end + 10, true);
  let offset = zip.getUint32(end + 16, true);
  const tableEnd = offset + zip.getUint32(end + 12, true);
  if (!count || count > 200 || tableEnd !== end || zip.getUint16(end + 8, true) !== count) archiveLimit();
  const decoder = new TextDecoder();
  const members = new Set<string>();
  let expanded = 0;

  for (let index = 0; index < count; index++) {
    signal?.throwIfAborted();
    if (offset + 46 > tableEnd || zip.getUint32(offset, true) !== 0x02014b50) invalidZip();
    const flags = zip.getUint16(offset + 8, true);
    const method = zip.getUint16(offset + 10, true);
    const compressed = zip.getUint32(offset + 20, true);
    const size = zip.getUint32(offset + 24, true);
    const nameSize = zip.getUint16(offset + 28, true);
    const local = zip.getUint32(offset + 42, true);
    const next = offset + 46 + nameSize + zip.getUint16(offset + 30, true) + zip.getUint16(offset + 32, true);
    if (next > tableEnd || local + 30 > offset || zip.getUint32(local, true) !== 0x04034b50 || (flags & 1)) invalidZip();
    const name = decoder.decode(new Uint8Array(buffer, offset + 46, nameSize));
    if (members.has(name) || /(?:^|\/)vbaProject\.bin$/iu.test(name)) invalidZip();
    members.add(name);
    const start = local + 30 + zip.getUint16(local + 26, true) + zip.getUint16(local + 28, true);
    if (start + compressed > zip.getUint32(end + 16, true) || (method !== 0 && method !== 8) || zip.getUint16(local + 8, true) !== method) invalidZip();
    expanded += size;
    if (expanded > expandedLimit) archiveLimit();
    if (method === 0) {
      if (compressed !== size) invalidZip();
    } else {
      const entry = new ReadableStream<BufferSource>({
        start(controller) {
          controller.enqueue(new Uint8Array(buffer, start, compressed));
          controller.close();
        },
      });
      const stream = entry.pipeThrough(new DecompressionStream("deflate-raw"));
      const reader = stream.getReader();
      let actual = 0;
      try {
        for (;;) {
          signal?.throwIfAborted();
          const part = await reader.read();
          if (part.done) break;
          actual += part.value.byteLength;
          if (actual > size) archiveLimit();
        }
        if (actual !== size) invalidZip();
      } finally {
        await reader.cancel().catch(() => undefined);
      }
    }
    offset = next;
  }
  if (offset !== tableEnd || !members.has("xl/workbook.xml") || !members.has("[Content_Types].xml")) invalidZip();
}
