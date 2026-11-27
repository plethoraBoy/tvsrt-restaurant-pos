"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Edit, Plus, Settings, Trash2 } from "lucide-react";
import { Badge, Button, Checkbox, Field, Input, TextArea, useToast } from "@restaurant-pos/ui";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { useMoney } from "@/lib/format";
import { useAuthStore } from "@/store/authStore";
import { BranchPriceEditor } from "@/components/menu/BranchPriceEditor";
import { CsvControls } from "@/components/menu/CsvControls";
import { ImageMetadataFields } from "@/components/menu/ImageMetadataFields";
import { ScheduleEditor } from "@/components/menu/ScheduleEditor";
import { VariantAddonEditor } from "@/components/menu/VariantAddonEditor";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import type { ApiCategory, ApiMenuItem, ImageMetadata, MenuItemForm } from "@/lib/menu/types";

const stations = ["MAIN", "GRILL", "BEVERAGES", "DESSERTS", "BAKERY"] as const;

const emptyItem: MenuItemForm = {
  name: "",
  price: 0,
  categoryId: "",
  isVeg: true,
  available: true,
  taxRate: 5,
  station: "MAIN",
  description: "",
  imageUrl: "",
  imageAlt: "",
  imageCredit: "",
};

interface EditingState {
  id?: string;
}

export default function MenuPage() {
  const t = useTranslations();
  const money = useMoney();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const apiError = useApiErrorMessage();
  const branchId = useAuthStore((state) => state.user?.branchId);
  const [pendingDelete, setPendingDelete] = useState<ApiMenuItem | null>(null);
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [form, setForm] = useState<MenuItemForm>(emptyItem);
  const [categoryName, setCategoryName] = useState("");
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  const refreshMenu = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.menu.all() });
  };

  const { data: categories } = useQuery<ApiCategory[]>({
    queryKey: queryKeys.menu.categories(),
    queryFn: async () => (await api.get<ApiCategory[]>("/categories")).data,
    ...queryOptionsFor("menu"),
  });
  const { data: items, isLoading, isError } = useQuery<ApiMenuItem[]>({
    queryKey: queryKeys.menu.items(),
    queryFn: async () => (await api.get<ApiMenuItem[]>("/menu-items")).data,
    ...queryOptionsFor("menu"),
  });

  const save = useMutation({
    mutationFn: async (): Promise<ApiMenuItem> => {
      if (editing?.id) return (await api.put<ApiMenuItem>(`/menu-items/${editing.id}`, form)).data;
      return (await api.post<ApiMenuItem>("/menu-items", form)).data;
    },
    onSuccess: (item) => {
      refreshMenu();
      toast({ title: t("common.states.success"), tone: "success" });
      setEditing(null);
      if (item?.id) setSelectedItemId(item.id);
    },
    onError: (error) => toast({ title: apiError(error), tone: "error" }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/menu-items/${id}`);
      return id;
    },
    onSuccess: (id) => {
      refreshMenu();
      toast({ title: t("common.states.success"), tone: "success" });
      setSelectedItemId((current) => (current === id ? null : current));
      setPendingDelete(null);
    },
    onError: (error) => toast({ title: apiError(error), tone: "error" }),
  });

  const saveCategory = useMutation({
    mutationFn: async () => (await api.post<ApiCategory>("/categories", { name: categoryName, branchId })).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.menu.categories() });
      setCategoryName("");
      toast({ title: t("common.states.success"), tone: "success" });
    },
    onError: (error) => toast({ title: apiError(error), tone: "error" }),
  });

  const openNew = () => {
    setForm({ ...emptyItem, categoryId: categories?.[0]?.id || "" });
    setEditing({});
  };

  const openEdit = (item: ApiMenuItem) => {
    setForm({
      name: item.name,
      price: Number(item.price || 0),
      categoryId: item.categoryId,
      isVeg: item.isVeg,
      available: item.available,
      taxRate: Number(item.taxRate || 0),
      station: item.station || "MAIN",
      description: item.description || "",
      imageUrl: item.imageUrl || "",
      imageAlt: item.imageAlt || "",
      imageCredit: item.imageCredit || "",
    });
    setEditing({ id: item.id });
  };

  const imageValue = (): ImageMetadata => ({
    imageUrl: form.imageUrl,
    imageAlt: form.imageAlt,
    imageCredit: form.imageCredit,
  });

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <div className="page-header">
        <h1 className="page-title">{t("menu.title")}</h1>
        <div className="toolbar">
          <Button type="button" onClick={openNew} className="text-xs sm:text-sm">
            <Plus size={16} aria-hidden="true" /> {t("menu.addItem")}
          </Button>
        </div>
      </div>

      <CsvControls onImported={refreshMenu} />

      <section className="panel">
        <div className="panel-body space-y-4">
          <div className="space-y-2">
            <span className="eyebrow">{t("menu.fields.category")}</span>
            <div className="toolbar">
              {(categories ?? []).map((category) => (
                <Badge key={category.id} variant="outline" className="h-8 text-xs">
                  {category.name}{" "}
                  <Badge tone="info" className="tabular-nums">{category.items?.length ?? 0}</Badge>
                </Badge>
              ))}
            </div>
          </div>
          <div className="divider" />
          <div className="space-y-2">
            <span className="field-label">{t("menu.addCategory")}</span>
            <div className="toolbar">
              <Input
                className="min-w-48 flex-1 text-sm lg:max-w-64"
                placeholder={t("menu.addCategory")}
                aria-label={t("menu.addCategory")}
                value={categoryName}
                onChange={(event) => setCategoryName(event.target.value)}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => saveCategory.mutate()}
                disabled={!categoryName}
                className="text-xs sm:text-sm"
              >
                <Plus size={14} aria-hidden="true" /> {t("common.actions.add")}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {isLoading ? <LoadingState label={t("common.states.loading")} /> : null}
      {isError ? <ErrorState label={t("common.states.error")} /> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {(items ?? []).map((item) => (
          <article key={item.id} className="card flex flex-col gap-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-1.5">
                <h2 className="truncate text-sm font-semibold text-foreground">{item.name}</h2>
                <div className="toolbar gap-1.5">
                  <Badge>{item.category?.name}</Badge>
                  <Badge tone={item.isVeg ? "success" : "warning"}>
                    {t(item.isVeg ? "menu.values.veg" : "menu.values.nonVeg")}
                  </Badge>
                  <Badge tone="info">{t(`menu.stations.${item.station || "MAIN"}`)}</Badge>
                </div>
              </div>
              <div className="toolbar shrink-0 gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={() => openEdit(item)}
                  aria-label={t("common.actions.edit")}
                >
                  <Edit size={14} aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={() => setSelectedItemId(item.id)}
                  aria-label={t("menu.actions.configure")}
                >
                  <Settings size={14} aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="danger-soft"
                  size="icon-sm"
                  onClick={() => setPendingDelete(item)}
                  aria-label={t("common.actions.delete")}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </Button>
              </div>
            </div>
            <div className="divider" />
            <div className="flex items-end justify-between gap-3">
              <div>
                <span className="eyebrow">{t("menu.fields.price")}</span>
                <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{money(Number(item.price || 0))}</p>
              </div>
              <Badge tone={item.available ? "success" : "danger"}>
                {t(item.available ? "menu.values.available" : "menu.values.unavailable")}
              </Badge>
            </div>
          </article>
        ))}
        {!isLoading && !isError && !(items ?? []).length ? (
          <EmptyState label={t("common.states.empty")} className="sm:col-span-2 xl:col-span-3" />
        ) : null}
      </div>

      {selectedItemId ? (
        <section className="space-y-3">
          <div className="flex items-center gap-3">
            <h2 className="section-title">{t("menu.sections.details")}</h2>
            <div className="divider flex-1" />
          </div>
          <VariantAddonEditor itemId={selectedItemId} />
          <ScheduleEditor itemId={selectedItemId} />
          <BranchPriceEditor itemId={selectedItemId} />
        </section>
      ) : null}

      {editing ? (
        <div className="modal-backdrop">
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="menu-item-title">
            <div className="border-b border-line pb-4">
              <h2 id="menu-item-title" className="text-base font-semibold text-foreground">
                {editing.id ? t("common.actions.edit") : t("common.actions.add")}
              </h2>
              <p className="field-help">{t("menu.title")}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("common.labels.name")} htmlFor="menu-item-name" className="sm:col-span-2">
                <Input
                  id="menu-item-name"
                  placeholder={t("common.labels.name")}
                  aria-label={t("common.labels.name")}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </Field>
              <Field label={t("menu.fields.category")} htmlFor="menu-item-category">
                <select
                  id="menu-item-category"
                  className="control-input w-full min-w-0 w-full min-w-0"
                  value={form.categoryId}
                  aria-label={t("menu.fields.category")}
                  onChange={(event) => setForm({ ...form, categoryId: event.target.value })}
                >
                  {(categories ?? []).map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("menu.fields.station")} htmlFor="menu-item-station">
                <select
                  id="menu-item-station"
                  className="control-input w-full min-w-0 w-full min-w-0"
                  value={form.station}
                  aria-label={t("menu.fields.station")}
                  onChange={(event) => setForm({ ...form, station: event.target.value })}
                >
                  {stations.map((station) => (
                    <option key={station} value={station}>
                      {t(`menu.stations.${station}`)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("menu.fields.price")} htmlFor="menu-item-price">
                <Input
                  id="menu-item-price"
                  className="tabular-nums"
                  type="number"
                  placeholder={t("menu.fields.price")}
                  aria-label={t("menu.fields.price")}
                  value={form.price}
                  onChange={(event) => setForm({ ...form, price: Number(event.target.value) })}
                />
              </Field>
              <Field label={t("common.labels.taxRate")} htmlFor="menu-item-tax">
                <Input
                  id="menu-item-tax"
                  className="tabular-nums"
                  type="number"
                  placeholder={t("common.labels.taxRate")}
                  aria-label={t("common.labels.taxRate")}
                  value={form.taxRate}
                  onChange={(event) => setForm({ ...form, taxRate: Number(event.target.value) })}
                />
              </Field>
              <Field label={t("menu.description")} htmlFor="menu-item-description" className="sm:col-span-2">
                <TextArea
                  id="menu-item-description"
                  className="min-h-20"
                  placeholder={t("menu.description")}
                  aria-label={t("menu.description")}
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                />
              </Field>
              <div className="sm:col-span-2">
                <ImageMetadataFields
                  value={imageValue()}
                  onChange={(metadata) => setForm({ ...form, ...metadata })}
                />
              </div>
              <div className="toolbar gap-4 rounded-[var(--radius-md)] border border-line bg-surface px-3 py-2.5 sm:col-span-2">
                <Checkbox
                  label={t("menu.fields.veg")}
                  checked={form.isVeg}
                  onCheckedChange={(checked) => setForm({ ...form, isVeg: checked })}
                />
                <Checkbox
                  label={t("menu.fields.available")}
                  checked={form.available}
                  onCheckedChange={(checked) => setForm({ ...form, available: checked })}
                />
              </div>
            </div>
            <div className="toolbar mt-5 border-t border-line pt-4">
              <Button type="button" variant="outline" onClick={() => setEditing(null)} className="flex-1">
                {t("common.actions.cancel")}
              </Button>
              <Button type="button" onClick={() => save.mutate()} disabled={!form.name} isPending={save.isPending} className="flex-1">
                {t("common.actions.save")}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmationDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => { if (!open) setPendingDelete(null); }}
        onConfirm={() => (pendingDelete ? remove.mutateAsync(pendingDelete.id) : undefined)}
        title={`${t("common.actions.delete")} ${pendingDelete?.name ?? ""}?`}
        recordName={pendingDelete?.name ?? "—"}
        recordId={pendingDelete?.id ?? "—"}
        module={t("menu.title")}
        level="warning"
        confirmLabel={t("common.actions.delete")}
        cancelLabel={t("common.actions.cancel")}
        closeLabel={t("common.actions.close")}
        loading={remove.isPending}
      />
    </div>
  );
}
