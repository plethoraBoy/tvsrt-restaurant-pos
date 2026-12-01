import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { workbookToMenuCsv } from "@/components/menu/MenuEngineeringWorkspace";

function workbookBuffer(rows: unknown[][]): ArrayBuffer {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), "Menu");
  return XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

describe("Menu Engineering Excel import", () => {
  it("normalises friendly Excel headers into the menu CSV contract", () => {
    const csv = workbookToMenuCsv(
      workbookBuffer([
        ["Item Name", "Group", "Rate", "Cost", "Veg", "Available"],
        ["Filter Coffee", "Beverages", 120, 40, "Yes", "Yes"],
      ]),
    );
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("name,category,price,cost,veg,available");
    expect(lines[1]).toBe("Filter Coffee,Beverages,120,40,Yes,Yes");
  });

  it("quotes cells that contain commas", () => {
    const csv = workbookToMenuCsv(
      workbookBuffer([
        ["name", "category", "price", "description"],
        ["Biriyani, Special", "Mains", 480, "With raita"],
      ]),
    );
    expect(csv).toContain('"Biriyani, Special",Mains,480,With raita');
  });

  it("returns an empty string for an empty workbook", () => {
    expect(workbookToMenuCsv(workbookBuffer([]))).toBe("");
  });
});
