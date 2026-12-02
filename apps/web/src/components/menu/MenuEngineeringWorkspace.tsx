"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { EnterpriseNavItem } from "@restaurant-pos/shared";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableContent,
  TableHeader,
  TableRow,
} from "@restaurant-pos/ui";
import { FileSpreadsheet, Filter, Plus, RotateCcw } from "lucide-react";
import * as XLSX from "xlsx";
import { EnterprisePageShell } from "@/components/enterprise/EnterprisePageShell";
import { usePermissions } from "@/hooks/usePermissions";
import api from "@/lib/api";

interface MenuCategory {
  id: string;
  name: string;
}

interface MenuItem {
  id: string;
  name: string;
  nameTa?: string | null;
  description?: string | null;
  categoryId: string;
  price: number | string;
  cost?: number | string | null;
  taxRate?: number | string | null;
  station?: string | null;
  available?: boolean;
  isVeg?: boolean;
  createdAt?: string;
}

interface MenuItemInput {
  name: string;
  categoryId: string;
  price: number;
  cost: number;
  taxRate: number;
  station: string;
  description: string;
  available: boolean;
  isVeg: boolean;
}

interface ImportResult {
  total: number;
  created: number;
  updated: number;
}

const EMPTY_FORM: MenuItemInput = {
  name: "",
  categoryId: "",
  price: 0,
  cost: 0,
  taxRate: 0,
  station: "MAIN",
  description: "",
  available: true,
  isVeg: true,
};

const CANONICAL_CSV_HEADERS = [
  "id", "category", "name", "description", "price", "cost", "taxRate", "station",
  "available", "veg", "imageUrl", "imageAlt", "imageCredit",
] as const;

const HEADER_ALIASES: Record<string, string> = {
  "item": "name",
  "item name": "name",
  "product": "name",
  "product name": "name",
  "menu item": "name",
  "rate": "price",
  "amount": "price",
  "selling price": "price",
  "group": "category",
  "category name": "category",
  "gst": "taxRate",
  "tax": "taxRate",
  "veg": "veg",
  "vegetarian": "veg",
  "available": "available",
  "active": "available",
  "image": "imageUrl",
};

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Excel → the existing menu CSV contract, with friendly headers normalised. */
export function workbookToMenuCsv(buffer: ArrayBuffer): string {
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return "";
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
  if (rows.length === 0) return "";
  rows[0] = rows[0].map((header) => {
    const key = String(header).trim();
    const alias = HEADER_ALIASES[key.toLowerCase()];
    if (alias) return alias;
    return CANONICAL_CSV_HEADERS.find((canonical) => canonical.toLowerCase() === key.toLowerCase()) ?? key;
  });
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

function money(value: number | string | null | undefined): string {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? `₹${amount.toFixed(2)}` : "—";
}

export function MenuEngineeringWorkspace({ descriptor }: { descriptor: EnterpriseNavItem }) {
  // Labels are explicit here: this workspace is new and its strings are not
  // yet in the shared catalog, so never leak raw translation keys into the UI.
  const label = (_key: string, fallback: string) => fallback;
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const canView = can(descriptor.permission);

  const [draft, setDraft] = useState({ search: "", category: "", from: "", to: "", available: "" });
  const [filters, setFilters] = useState(draft);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<MenuItemInput>(EMPTY_FORM);
  const [importCsv, setImportCsv] = useState("");
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const itemsQuery = useQuery<MenuItem[]>({
    queryKey: ["menu-engineering", "items"],
    queryFn: async () => (await api.get<MenuItem[]>("/menu-items")).data,
    enabled: canView,
    retry: false,
  });
  const categoriesQuery = useQuery<MenuCategory[]>({
    queryKey: ["menu-engineering", "categories"],
    queryFn: async () => (await api.get<MenuCategory[]>("/categories")).data,
    enabled: canView,
    retry: false,
  });

  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const categoryName = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories],
  );

  const rows = useMemo(() => {
    const needle = filters.search.trim().toLowerCase();
    return (itemsQuery.data ?? []).filter((item) => {
      if (needle && !`${item.name} ${item.nameTa ?? ""} ${item.description ?? ""}`.toLowerCase().includes(needle)) {
        return false;
      }
      if (filters.category && item.categoryId !== filters.category) return false;
      if (filters.available === "true" && !item.available) return false;
      if (filters.available === "false" && item.available) return false;
      if (filters.from && (!item.createdAt || item.createdAt.slice(0, 10) < filters.from)) return false;
      if (filters.to && (!item.createdAt || item.createdAt.slice(0, 10) > filters.to)) return false;
      return true;
    });
  }, [itemsQuery.data, filters]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["menu-engineering", "items"] });
    void queryClient.invalidateQueries({ queryKey: ["menu-engineering", "categories"] });
  };

  const saveMutation = useMutation({
    mutationFn: async (input: MenuItemInput & { id?: string }) => {
      if (input.id) {
        await api.put(`/menu-items/${input.id}`, input);
      } else {
        await api.post("/menu-items", input);
      }
    },
    onSuccess: () => {
      setFormOpen(false);
      setFormError(null);
      invalidate();
    },
    onError: () => setFormError(label("saveFailed", "Could not save the menu item.")),
  });

  const importMutation = useMutation({
    mutationFn: async (csv: string) => api.post<ImportResult>("/menu-csv/import", { csv }),
    onSuccess: (response) => {
      const result = response.data;
      setImportMessage(`Imported ${result.total} rows: ${result.created} created, ${result.updated} updated.`);
      setImportCsv("");
      invalidate();
    },
    onError: (error: unknown) => setImportMessage(`${label("importFailed", "Import failed.")} ${String(error)}`),
  });

  const openForm = (item?: MenuItem) => {
    setEditing(item ?? null);
    setFormError(null);
    setForm(
      item
        ? {
            name: item.name,
            categoryId: item.categoryId,
            price: Number(item.price ?? 0),
            cost: Number(item.cost ?? 0),
            taxRate: Number(item.taxRate ?? 0),
            station: item.station ?? "MAIN",
            description: item.description ?? "",
            available: item.available !== false,
            isVeg: item.isVeg !== false,
          }
        : { ...EMPTY_FORM, categoryId: categories[0]?.id ?? "" },
    );
    setFormOpen(true);
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImportMessage(null);
    try {
      const csv = workbookToMenuCsv(await file.arrayBuffer());
      if (!csv) {
        setImportMessage(label("emptySheet", "The workbook has no rows."));
        return;
      }
      setImportCsv(csv);
      setImportMessage(label("fileReady", "File ready. Review the first rows, then import."));
    } catch {
      setImportMessage(label("fileFailed", "Could not read this Excel file."));
    }
  };

  const preview = useMemo(() => importCsv.split(/\r?\n/).slice(0, 6), [importCsv]);
  const applyFilters = () => setFilters(draft);
  const resetFilters = () => {
    const empty = { search: "", category: "", from: "", to: "", available: "" };
    setDraft(empty);
    setFilters(empty);
  };

  return (
    <EnterprisePageShell
      descriptor={descriptor}
      canView={canView}
      loading={itemsQuery.isLoading || categoriesQuery.isLoading}
      error={itemsQuery.isError || categoriesQuery.isError}
      empty={!itemsQuery.isLoading && rows.length === 0}
      actions={
        <>
          <input ref={fileRef} className="hidden" type="file" accept=".xlsx,.xls" onChange={(event) => void onFile(event)} />
          <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
            <FileSpreadsheet size={15} aria-hidden /> {label("importExcel", "Import Excel")}
          </Button>
          <Button type="button" size="sm" onClick={() => openForm()}>
            <Plus size={15} aria-hidden /> {label("addItem", "Add item")}
          </Button>
        </>
      }
    >
      {canView ? (
        <div className="space-y-4" data-testid="menu-engineering-workspace">
          <section className="panel" aria-label={label("filters", "Filters")}>
            <div className="panel-body">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
                <label className="field">
                  <span className="field-label">{label("search", "Search")}</span>
                  <Input
                    value={draft.search}
                    onChange={(event) => setDraft({ ...draft, search: event.target.value })}
                    placeholder={label("searchPlaceholder", "Name or description")}
                  />
                </label>
                <label className="field">
                  <span className="field-label">{label("category", "Category")}</span>
                  <select
                    className="control-input"
                    value={draft.category}
                    onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                  >
                    <option value="">{label("allCategories", "All categories")}</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">{label("from", "From")}</span>
                  <Input type="date" value={draft.from} onChange={(event) => setDraft({ ...draft, from: event.target.value })} />
                </label>
                <label className="field">
                  <span className="field-label">{label("to", "To")}</span>
                  <Input type="date" value={draft.to} onChange={(event) => setDraft({ ...draft, to: event.target.value })} />
                </label>
                <label className="field">
                  <span className="field-label">{label("availability", "Availability")}</span>
                  <select
                    className="control-input"
                    value={draft.available}
                    onChange={(event) => setDraft({ ...draft, available: event.target.value })}
                  >
                    <option value="">{label("any", "Any")}</option>
                    <option value="true">{label("available", "Available")}</option>
                    <option value="false">{label("unavailable", "Unavailable")}</option>
                  </select>
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <Button type="button" size="sm" onClick={applyFilters}>
                  <Filter size={14} aria-hidden /> {label("apply", "Apply")}
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={resetFilters}>
                  <RotateCcw size={14} aria-hidden /> {label("reset", "Reset")}
                </Button>
                <span className="text-xs text-muted">
                  {rows.length} {label("items", "items")}
                </span>
              </div>
            </div>
          </section>

          {importCsv ? (
            <section className="panel" aria-label={label("importPreview", "Import preview")}>
              <div className="panel-body space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">{label("importPreview", "Import preview")}</p>
                  <div className="flex items-center gap-2">
                    <Button type="button" size="sm" onClick={() => importMutation.mutate(importCsv)} disabled={importMutation.isPending}>
                      {label("importSelected", "Import rows")}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => { setImportCsv(""); setImportMessage(null); }}>
                      {label("cancel", "Cancel")}
                    </Button>
                  </div>
                </div>
                <pre className="max-h-40 overflow-auto rounded-md bg-muted p-3 text-xs">{preview.join("\n")}</pre>
                {importMessage ? <p className="field-help" role="status">{importMessage}</p> : null}
              </div>
            </section>
          ) : null}

          {importCsv === "" && importMessage ? <p className="field-help" role="status">{importMessage}</p> : null}

          {rows.length ? (
            <Table data-testid="menu-engineering-table">
              <TableContent>
                <TableHeader>
                  <TableRow>
                    <TableColumn>{label("name", "Item")}</TableColumn>
                    <TableColumn>{label("category", "Category")}</TableColumn>
                    <TableColumn>{label("price", "Price")}</TableColumn>
                    <TableColumn>{label("cost", "Cost")}</TableColumn>
                    <TableColumn>{label("margin", "Margin")}</TableColumn>
                    <TableColumn>{label("station", "Station")}</TableColumn>
                    <TableColumn>{label("status", "Status")}</TableColumn>
                    <TableColumn>{label("actions", "Actions")}</TableColumn>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((item) => {
                    const price = Number(item.price ?? 0);
                    const cost = Number(item.cost ?? 0);
                    const margin = price > 0 ? ((price - cost) / price) * 100 : 0;
                    return (
                      <TableRow key={item.id} data-testid="menu-engineering-row">
                        <TableCell className="font-medium">{item.name}</TableCell>
                        <TableCell>{categoryName.get(item.categoryId) ?? item.categoryId}</TableCell>
                        <TableCell className="tabular-nums">{money(item.price)}</TableCell>
                        <TableCell className="tabular-nums">{money(item.cost)}</TableCell>
                        <TableCell className="tabular-nums">{margin.toFixed(1)}%</TableCell>
                        <TableCell>{item.station ?? "MAIN"}</TableCell>
                        <TableCell>
                          <Badge tone={item.available === false ? "danger" : "success"}>
                            {item.available === false ? label("unavailable", "Unavailable") : label("available", "Available")}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Button type="button" size="sm" variant="outline" onClick={() => openForm(item)}>
                            {label("edit", "Edit")}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </TableContent>
            </Table>
          ) : null}
        </div>
      ) : null}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent closeLabel={label("close", "Close")}>
          <DialogHeader>
            <DialogTitle>{editing ? label("editItem", "Edit menu item") : label("addItem", "Add menu item")}</DialogTitle>
            <DialogDescription>{label("formHint", "Prices are in INR. Category is required.")}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="field sm:col-span-2">
              <span className="field-label">{label("name", "Item name")}</span>
              <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </label>
            <label className="field sm:col-span-2">
              <span className="field-label">{label("category", "Category")}</span>
              <select className="control-input" value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })}>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">{label("price", "Price")}</span>
              <Input type="number" min="0" step="0.01" value={form.price} onChange={(event) => setForm({ ...form, price: Number(event.target.value) })} />
            </label>
            <label className="field">
              <span className="field-label">{label("cost", "Cost")}</span>
              <Input type="number" min="0" step="0.01" value={form.cost} onChange={(event) => setForm({ ...form, cost: Number(event.target.value) })} />
            </label>
            <label className="field">
              <span className="field-label">{label("taxRate", "Tax %")}</span>
              <Input type="number" min="0" step="0.01" value={form.taxRate} onChange={(event) => setForm({ ...form, taxRate: Number(event.target.value) })} />
            </label>
            <label className="field">
              <span className="field-label">{label("station", "Station")}</span>
              <Input value={form.station} onChange={(event) => setForm({ ...form, station: event.target.value })} />
            </label>
            <label className="field sm:col-span-2">
              <span className="field-label">{label("description", "Description")}</span>
              <Input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
            </label>
            <label className="field flex items-center gap-2">
              <Input type="checkbox" checked={form.available} onChange={(event) => setForm({ ...form, available: event.target.checked })} />
              <span className="field-label mb-0">{label("available", "Available")}</span>
            </label>
            <label className="field flex items-center gap-2">
              <Input type="checkbox" checked={form.isVeg} onChange={(event) => setForm({ ...form, isVeg: event.target.checked })} />
              <span className="field-label mb-0">{label("veg", "Vegetarian")}</span>
            </label>
          </div>
          {formError ? <p className="field-help text-danger" role="alert">{formError}</p> : null}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>{label("cancel", "Cancel")}</Button>
            <Button
              type="button"
              disabled={!form.name.trim() || !form.categoryId || saveMutation.isPending}
              onClick={() => saveMutation.mutate(editing ? { ...form, id: editing.id } : form)}
            >
              {label("save", "Save item")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </EnterprisePageShell>
  );
}
