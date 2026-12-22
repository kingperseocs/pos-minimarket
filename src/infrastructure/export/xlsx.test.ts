import assert from "node:assert/strict";
import { describe, it } from "node:test";
import ExcelJS from "exceljs";
import { buildXlsx, buildXlsxBook, editedAt, exportDateTime, recordDates } from "./xlsx";

describe("buildXlsx", () => {
  it("writes a sheet with a styled header, the rows and filters", async () => {
    const buffer = await buildXlsx(
      "Proveedores",
      [{ header: "ID", width: 6 }, { header: "Proveedor" }, { header: "Crédito (días)" }],
      [
        [5, "AJEPER S.A.", 15],
        [6, "Lácteos; \"Gloria\"", null],
      ],
    );
    const book = new ExcelJS.Workbook();
    // exceljs declares its own Buffer type; the bytes are the same.
    await book.xlsx.load(buffer as unknown as ExcelJS.Buffer);
    const sheet = book.getWorksheet("Proveedores")!;
    assert.equal(sheet.rowCount, 3);
    assert.equal(sheet.getCell("B1").value, "Proveedor");
    assert.equal(sheet.getCell("B1").font?.bold, true);
    assert.equal(sheet.getCell("A2").value, 5);
    assert.equal(sheet.getCell("B3").value, 'Lácteos; "Gloria"');
    assert.equal(sheet.getCell("C3").value, "");
    assert.ok(sheet.autoFilter);
  });
});

describe("record dates", () => {
  const created = new Date("2026-12-01T15:30:00Z");

  it("formats in store time (Lima, UTC-5)", () => {
    assert.equal(exportDateTime(created), "01/12/2026 10:30");
    assert.equal(exportDateTime(null), "");
  });

  it("leaves the edit date empty when the record was never edited", () => {
    assert.equal(editedAt(created, created), "");
    assert.equal(editedAt(created, new Date(created.getTime() + 5_000)), "");
  });

  it("shows the edit date when it changed later", () => {
    assert.equal(editedAt(created, new Date("2026-12-03T20:05:00Z")), "03/12/2026 15:05");
  });

  it("gives both closing columns", () => {
    assert.deepEqual(recordDates({ createdAt: created, updatedAt: created }), ["01/12/2026 10:30", ""]);
    assert.deepEqual(recordDates({}), ["", ""]);
  });
});

describe("buildXlsxBook", () => {
  it("writes several sheets, each with its header, and bolds section rows", async () => {
    const buffer = await buildXlsxBook([
      {
        name: "Resumen",
        columns: [{ header: "Concepto" }, { header: "Importe" }],
        rows: [["EN LA CAJA", null], ["Ventas", 25.5]],
        sectionRows: [0],
      },
      { name: "Comprobantes", columns: [{ header: "N° de comprobante" }], rows: [["B001-1"]] },
      { name: "Productos vendidos", columns: [{ header: "Producto" }], rows: [] },
    ]);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(buffer as unknown as ExcelJS.Buffer);
    assert.deepEqual(book.worksheets.map((s) => s.name), ["Resumen", "Comprobantes", "Productos vendidos"]);
    const summary = book.getWorksheet("Resumen")!;
    assert.equal(summary.getCell("A2").font?.bold, true);
    assert.equal(summary.getCell("B3").value, 25.5);
    assert.equal(book.getWorksheet("Comprobantes")!.getCell("A1").value, "N° de comprobante");
  });
});
