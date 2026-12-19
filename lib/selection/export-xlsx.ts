import type { Sheet } from "./export";

// Used only by the export and import routes on the server. The spreadsheet library is loaded when one of them runs,
// never with a page, so it adds nothing to what the browser downloads.

/** Writes shaped sheets to an Excel file. The spreadsheet library is loaded only when an export is asked for. */
export async function writeWorkbook(sheets: Sheet[], meta: { projectName: string; studioName: string }): Promise<Buffer> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = meta.studioName;
  workbook.created = new Date();
  workbook.title = `${meta.projectName} Schedule`;
  const moneyFormat = '"$"#,##0.00';

  for (const sheet of sheets) {
    const ws = workbook.addWorksheet(sheet.name, { views: [{ state: "frozen", ySplit: 3 }] });
    ws.columns = sheet.columns.map((c) => ({ width: c.width }));
    ws.addRow([`${meta.projectName}, ${sheet.title}`]).font = { bold: true, size: 14 };
    ws.addRow([`Prepared by ${meta.studioName}. Prices are in Australian dollars.`]).font = { color: { argb: "FF6B645B" } };
    const header = ws.addRow(sheet.columns.map((c) => c.header));
    header.font = { bold: true };
    header.eachCell((cell) => {
      cell.border = { bottom: { style: "thin" } };
      cell.alignment = { vertical: "bottom", wrapText: true };
    });
    for (const row of sheet.rows) ws.addRow(row);
    if (sheet.totals) {
      const total = ws.addRow(sheet.totals);
      total.font = { bold: true };
      total.eachCell((cell) => {
        cell.border = { top: { style: "thin" } };
      });
    }
    sheet.columns.forEach((c, i) => {
      if (!c.money) return;
      const column = ws.getColumn(i + 1);
      column.numFmt = moneyFormat;
      column.alignment = { horizontal: "right" };
    });
    // The two heading rows are text, whatever column they sit in.
    ws.getCell(1, 1).numFmt = "@";
    ws.getCell(2, 1).numFmt = "@";
    ws.getCell(1, 1).alignment = { horizontal: "left" };
    ws.getCell(2, 1).alignment = { horizontal: "left" };
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/** Reads the first sheet of an Excel file as rows of text. */
export async function readWorkbook(data: ArrayBuffer, maxRows: number): Promise<string[][]> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(data);
  const ws = workbook.worksheets[0];
  if (!ws) return [];
  const rows: string[][] = [];
  const width = Math.min(ws.columnCount, 60);
  ws.eachRow({ includeEmpty: false }, (row) => {
    if (rows.length >= maxRows) return;
    const cells: string[] = [];
    for (let c = 1; c <= width; c++) {
      const cell = row.getCell(c);
      const value = cell.value;
      // Numbers are read as numbers so a price of 5500 does not arrive as formatted text with a currency sign.
      cells.push(typeof value === "number" ? String(value) : value instanceof Date ? value.toISOString().slice(0, 10) : (cell.text ?? "").trim());
    }
    if (cells.some((c) => c !== "")) rows.push(cells);
  });
  return rows;
}
