import ExcelJS from "exceljs";
import { STORE_TIME_ZONE } from "@/domain/value-objects/store-time";

// A real Excel workbook (.xlsx): navy header with the app's colour, frozen
// header row, filters on every column and sensible widths, on every sheet.

export interface XlsxColumn {
  header: string;
  // Width in characters.
  width?: number;
}

export type XlsxCell = string | number | null | undefined;

export interface XlsxSheet {
  name: string;
  columns: XlsxColumn[];
  rows: XlsxCell[][];
  // Indexes (in rows) of section titles, shown bold on a light band.
  sectionRows?: number[];
}

const NAVY = "FF13274F";
const BAND = "FFE8ECF4";

export async function buildXlsxBook(sheets: XlsxSheet[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "NavExpress";
  workbook.created = new Date();

  for (const { name, columns, rows, sectionRows = [] } of sheets) {
    const sheet = workbook.addWorksheet(name, {
      views: [{ state: "frozen", ySplit: 1 }],
    });

    sheet.columns = columns.map((c) => ({ header: c.header, width: c.width ?? Math.max(12, c.header.length + 2) }));
    for (const row of rows) sheet.addRow(row.map((v) => v ?? ""));

    const header = sheet.getRow(1);
    header.height = 22;
    header.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
    });
    sheet.eachRow((row, index) => {
      if (index === 1) return;
      row.alignment = { vertical: "top", wrapText: true };
    });
    for (const index of sectionRows) {
      const row = sheet.getRow(index + 2);
      row.font = { bold: true };
      for (let column = 1; column <= columns.length; column++) {
        row.getCell(column).fill = { type: "pattern", pattern: "solid", fgColor: { argb: BAND } };
      }
    }
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export function buildXlsx(sheetName: string, columns: XlsxColumn[], rows: XlsxCell[][]): Promise<Buffer> {
  return buildXlsxBook([{ name: sheetName, columns, rows }]);
}

export function xlsxResponse(body: Buffer, filename: string): Response {
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}

// Every report's dates: dd/mm/aaaa hh:mm in the store's time zone.
const dateTimeFormat = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: STORE_TIME_ZONE,
});

export function exportDateTime(date: Date | null | undefined): string {
  return date ? dateTimeFormat.format(date).replace(",", "") : "";
}

// "Fecha de edición": only when the record changed after it was created
// (the row's updated_at starts equal to created_at).
const EDIT_GRACE_MS = 60_000;
export function editedAt(createdAt: Date | null | undefined, updatedAt: Date | null | undefined): string {
  if (!createdAt || !updatedAt) return "";
  return updatedAt.getTime() - createdAt.getTime() > EDIT_GRACE_MS ? exportDateTime(updatedAt) : "";
}

// The two closing columns of every list exported to Excel.
export const RECORD_DATE_COLUMNS: XlsxColumn[] = [
  { header: "Fecha de creación", width: 18 },
  { header: "Fecha de edición", width: 18 },
];

export const recordDates = (record: { createdAt?: Date; updatedAt?: Date }) => [
  exportDateTime(record.createdAt),
  editedAt(record.createdAt, record.updatedAt),
];
