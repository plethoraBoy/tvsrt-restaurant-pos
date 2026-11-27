import { describe, expect, it } from "vitest";
import {
  buildCsv,
  buildCsvWithBom,
  CSV_UTF8_BOM,
  escapeCsvCell,
} from "../../../backend/src/nest/reports/csv";

describe("report CSV builder", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(escapeCsvCell("தோசை, இட்லி")).toBe('"தோசை, இட்லி"');
    expect(escapeCsvCell('he said "நன்றி"\nnext line')).toBe('"he said ""நன்றி""\nnext line"');
    expect(escapeCsvCell(12.5)).toBe("12.5");
    expect(escapeCsvCell(null)).toBe("");
  });

  it("builds CRLF rows and preserves Tamil text", () => {
    expect(buildCsv([["name", "price"], ["இட்லி", "12.00"]])).toBe("name,price\r\nஇட்லி,12.00");
  });

  it("prefixes a UTF-8 BOM for spreadsheet imports", () => {
    expect(buildCsvWithBom([["பொருள்", "விற்பனை"]])).toBe(`${CSV_UTF8_BOM}பொருள்,விற்பனை`);
    expect(buildCsvWithBom([["a"]]).charCodeAt(0)).toBe(0xfeff);
  });
});
