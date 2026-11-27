import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { MESSAGES, POS_TIME_ZONE } from "@restaurant-pos/shared";
import type { DataTableColumn } from "@restaurant-pos/ui";
import { afterEach, describe, expect, it } from "vitest";
import {
  LocalizedDataTable,
  tablePaginationLabel,
} from "@/components/common/LocalizedDataTable";

type Row = { id: string; name: string };

const columns: readonly DataTableColumn<Row>[] = [
  { id: "name", header: "Name", cell: (row) => row.name, value: (row) => row.name },
];

function renderTable(locale: "en" | "ta") {
  return render(
    <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone={POS_TIME_ZONE}>
      <LocalizedDataTable
        data={[{ id: "1", name: "Main Branch" }]}
        columns={columns}
        getRowId={(row) => row.id}
        ariaLabel={locale === "ta" ? "அட்டவணை" : "Table"}
        search={false}
      />
    </NextIntlClientProvider>,
  );
}

describe("LocalizedDataTable", () => {
  afterEach(cleanup);

  it("uses the English pagination landmark in the English locale", () => {
    renderTable("en");
    expect(screen.getByRole("navigation", { name: "Table pagination" })).toBeInTheDocument();
  });

  it("does not leak the English pagination landmark in Tamil", () => {
    renderTable("ta");
    expect(tablePaginationLabel("ta")).toBe("அட்டவணை பக்கமாற்றம்");
    expect(screen.getByRole("navigation", { name: "அட்டவணை பக்கமாற்றம்" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Table pagination" })).not.toBeInTheDocument();
  });

  it("keeps an explicitly supplied pagination label", () => {
    render(
      <NextIntlClientProvider locale="ta" messages={MESSAGES.ta} timeZone={POS_TIME_ZONE}>
        <LocalizedDataTable
          data={[]}
          columns={columns}
          getRowId={(row) => row.id}
          ariaLabel="அட்டவணை"
          search={false}
          labels={{ pagination: "Custom pagination" }}
        />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("navigation", { name: "Custom pagination" })).toBeInTheDocument();
  });

  it("falls back to English for unknown locales", () => {
    expect(tablePaginationLabel("fr")).toBe("Table pagination");
  });
});
