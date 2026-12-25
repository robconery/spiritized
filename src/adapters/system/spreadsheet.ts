import { InvalidEntry } from "../../core/ledger/model";
import { parseDelimited } from "../../core/migration/model";
import type { SheetReader } from "../../core/migration/ports";

const MAX_UNPACKED = 40_000_000;

/** Unpacks the entries of a zip that `wanted` accepts. An Excel workbook is a zip of XML files. */
async function unzip(bytes: ArrayBuffer, wanted: (name: string) => boolean): Promise<Map<string, string>> {
  const view = new DataView(bytes);
  let end = bytes.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new InvalidEntry("That Excel file looks damaged. Save it again, or save it as CSV.");
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const out = new Map<string, string>();
  let unpacked = 0;
  for (let n = 0; n < count; n++) {
    if (view.getUint32(at, true) !== 0x02014b50) break;
    const method = view.getUint16(at + 10, true);
    const packed = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(bytes, at + 46, nameLength));
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (!wanted(name)) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const body = new Uint8Array(bytes, start, packed);
    if (method === 0) {
      out.set(name, new TextDecoder().decode(body));
      continue;
    }
    // Read in pieces and stop early, so a tiny file can't unpack into gigabytes.
    const reader = new Blob([body]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const decoder = new TextDecoder();
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      unpacked += value.byteLength;
      if (unpacked > MAX_UNPACKED) {
        await reader.cancel();
        throw new InvalidEntry("That workbook is too big. Save only the sheet with the records as CSV.");
      }
      text += decoder.decode(value, { stream: true });
    }
    out.set(name, text + decoder.decode());
  }
  return out;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plain = (xml: string) => xml.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e] ?? all)));
/** The text of every <t> in a shared or inline string, without phonetic hints. */
const textOf = (xml: string) => [...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => plain(m[1])).join("");

const columnOf = (ref: string) => [...ref.replace(/\d/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** The rows of the workbook's sheet with the most rows. Dates stay as Excel's day numbers; the import reads those. */
async function readWorkbook(bytes: ArrayBuffer): Promise<string[][]> {
  const files = await unzip(bytes, (n) => n === "xl/sharedStrings.xml" || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const shared = [...(files.get("xl/sharedStrings.xml") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));
  const sheets = [...files].filter(([n]) => n.startsWith("xl/worksheets/")).map(([, xml]) => {
    const rows: string[][] = [];
    for (const row of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const cells: string[] = [];
      for (const c of (row[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = /\br="([A-Z]+\d+)"/.exec(c[1])?.[1];
        const type = /\bt="(\w+)"/.exec(c[1])?.[1];
        const value = /<v>([\s\S]*?)<\/v>/.exec(c[2] ?? "")?.[1] ?? "";
        const n = ref ? columnOf(ref) : cells.length;
        if (n > 200) continue;
        while (cells.length < n) cells.push("");
        // 0.1 + 0.2 is kept by Excel as 0.30000000000000004; read it as people see it.
        const number = value && !type ? String(Number(Number(value).toPrecision(12))) : "";
        cells[n] = (type === "s" ? (shared[Number(value)] ?? "") : type === "inlineStr" ? textOf(c[2] ?? "") : type === "e" ? "" : number || plain(value)).trim();
      }
      rows.push(cells);
    }
    return rows;
  });
  const best = sheets.sort((a, b) => b.length - a.length)[0];
  if (!best?.length) throw new InvalidEntry("There are no rows in that workbook.");
  return best;
}

/** Reads CSV, tab-separated text and .xlsx workbooks into rows of text. */
export class SpreadsheetReader implements SheetReader {
  async rowsOf(file: { name: string; bytes: ArrayBuffer }) {
    const head = new Uint8Array(file.bytes, 0, Math.min(4, file.bytes.byteLength));
    if (head[0] === 0x50 && head[1] === 0x4b) {
      try {
        return await readWorkbook(file.bytes);
      } catch (err) {
        if (err instanceof InvalidEntry) throw err;
        throw new InvalidEntry("That Excel file couldn't be read. Save it as CSV and try again.");
      }
    }
    if (head[0] === 0xd0 && head[1] === 0xcf) throw new InvalidEntry("That is an old .xls file. In Excel, save it as .xlsx or CSV and try again.");
    if (head[0] === 0x25 && head[1] === 0x50) throw new InvalidEntry("That is a PDF. Export the records as CSV or Excel instead.");
    const utf16 = head[0] === 0xff && head[1] === 0xfe;
    return parseDelimited(new TextDecoder(utf16 ? "utf-16le" : "utf-8").decode(file.bytes));
  }
}
