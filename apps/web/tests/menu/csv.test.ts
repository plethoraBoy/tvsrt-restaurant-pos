import { describe, expect, it } from "vitest";
import { CsvParseError, MENU_CSV_HEADER, parseCsv, parseMenuCsv, serializeMenuCsv } from "../../src/lib/menu/csv";

describe("menu CSV parser/serializer", () => {
  it("handles quoted commas, escaped quotes, BOM and CRLF", () => {
    expect(parseCsv(`\ufeffid,name\r\n1,"Idli, plain"\r\n2,"Say ""Hi"""\r\n`)).toEqual([
      ["id", "name"],
      ["1", "Idli, plain"],
      ["2", 'Say "Hi"'],
    ]);
  });

  it("defaults optional flags and rejects invalid numbers", () => {
    const rows = parseMenuCsv(`${MENU_CSV_HEADER.join(",")}\n,category,Dosa,Crisp,80,20,5,GRILL,,,https://img/a.png,Alt,Chef\n`);
    expect(rows[0]).toMatchObject({ available: true, veg: true, price: 80, cost: 20, station: "GRILL" });
    expect(() => parseMenuCsv("category,name,price\nMain,Idli,Nope\n")).toThrow(CsvParseError);
  });

  it("round-trips rows containing commas, quotes and newlines", () => {
    const row = {
      id: "m-1",
      category: "Breakfast",
      name: 'Masala "Dosa", crisp',
      description: "Line one\nLine two",
      price: 120.25,
      cost: 40,
      taxRate: 5,
      station: "GRILL",
      available: false,
      veg: true,
      imageUrl: "https://img/dosa.png",
      imageAlt: "Crisp dosa",
      imageCredit: "Studio",
    };
    expect(parseMenuCsv(serializeMenuCsv([row]))[0]).toEqual(row);
  });

  it("requires category, name and price columns", () => {
    expect(() => parseMenuCsv("name\nIdli\n")).toThrow(/Missing required column: category/);
  });
});
