"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge, Button, Field, Input, useToast } from "@restaurant-pos/ui";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { localizedBusinessName } from "@/lib/localizedBusinessName";
import type { IngredientRecord } from "@/lib/inventory/types";
import type { ApiMenuItem } from "@/lib/menu/types";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { usePermissions } from "@/hooks/usePermissions";
import {
  buildRecipePayload,
  calculateMargin,
  calculateRecipeCost,
  ingredientUnitCost,
  newRecipeRow,
  recipeCost,
  recipeMargin,
  recipeRows,
} from "./recipeHelpers";
import type { RecipeItemRow, RecipeRecord } from "./types";
import { toNumber, toText } from "./utils";
import AccessDenied from "./AccessDenied";

const RECIPES_KEY = ["advanced", "recipes"] as const;

function menuItemName(item: ApiMenuItem | undefined, locale: string): string {
  if (!item) return "";
  return localizedBusinessName(item.nameTa, item.name, locale);
}

interface RecipeFormState {
  recipeId: string;
  rows: RecipeItemRow[];
  name: string;
  yield: string;
}

export default function RecipesPanel() {
  const t = useTranslations("business");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canView = can("recipes.view");
  const canManage = can("recipes.manage");

  const [menuOverride, setMenuOverride] = useState<string | null>(null);
  const [formOverride, setFormOverride] = useState<RecipeFormState | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const recipesQuery = useQuery({
    queryKey: RECIPES_KEY,
    queryFn: async () => (await api.get<RecipeRecord[]>("/recipes")).data,
    enabled: canView,
  });
  const menuQuery = useQuery({
    queryKey: queryKeys.menu.items(),
    queryFn: async () => (await api.get<ApiMenuItem[]>("/menu-items")).data,
    enabled: canView,
    ...queryOptionsFor("menu"),
  });
  const ingredientsQuery = useQuery({
    queryKey: queryKeys.inventory.ingredients(),
    queryFn: async () => (await api.get<IngredientRecord[]>("/ingredients")).data,
    enabled: canView,
    ...queryOptionsFor("inventory"),
  });

  const recipes = useMemo(() => recipesQuery.data ?? [], [recipesQuery.data]);
  const menuItems = useMemo(() => menuQuery.data ?? [], [menuQuery.data]);
  const ingredients = useMemo(() => ingredientsQuery.data ?? [], [ingredientsQuery.data]);

  const selectedMenuItemId =
    menuOverride ??
    recipes.find((recipe) => recipe.menuItemId)?.menuItemId ??
    menuItems[0]?.id ??
    "";
  const selectedRecipeId =
    recipes.find((recipe) => recipe.menuItemId === selectedMenuItemId)?.id ?? "";

  const detailQuery = useQuery({
    queryKey: [...RECIPES_KEY, selectedRecipeId],
    queryFn: async () =>
      (await api.get<RecipeRecord>(`/recipes/${encodeURIComponent(selectedRecipeId)}`)).data,
    enabled: canView && selectedRecipeId !== "",
  });

  const detail = detailQuery.data;
  const recipeForm = useMemo<RecipeFormState>(() => {
    if (formOverride && formOverride.recipeId === selectedRecipeId) return formOverride;
    const recipe = detail?.id === selectedRecipeId ? detail : undefined;
    return {
      recipeId: selectedRecipeId,
      rows: recipe ? recipeRows(recipe).map((row) => ({ ...row })) : [newRecipeRow()],
      name: recipe ? toText(recipe.name) : "",
      yield:
        recipe && recipe.yield !== undefined && recipe.yield !== null ? String(recipe.yield) : "1",
    };
  }, [formOverride, selectedRecipeId, detail]);

  const rows = recipeForm.rows;
  const name = recipeForm.name;
  const yieldValue = recipeForm.yield;
  const selectedMenuItem = menuItems.find((item) => item.id === selectedMenuItemId);
  const selectedRecipe = recipes.find((recipe) => recipe.id === selectedRecipeId) ?? detail;

  const handleMenuItemChange = (id: string) => {
    setMenuOverride(id);
    setFormOverride(null);
  };

  const updateForm = (patch: Partial<RecipeFormState>) => {
    setFormOverride({ ...recipeForm, ...patch });
  };

  const updateRow = (index: number, patch: Partial<RecipeItemRow>) => {
    updateForm({
      rows: recipeForm.rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    });
  };

  const selectIngredient = (index: number, ingredientId: string) => {
    const ingredient = ingredients.find((item) => item.id === ingredientId);
    updateRow(index, {
      ingredientId,
      unit: ingredient?.unit ?? "",
      ingredient: ingredient
        ? { id: ingredient.id, name: ingredient.name, unit: ingredient.unit, costPerUnit: ingredient.costPerUnit }
        : null,
    });
  };

  const draftCost = useMemo(() => calculateRecipeCost(rows, ingredients), [rows, ingredients]);
  const draftMargin = useMemo(
    () => calculateMargin(draftCost, selectedMenuItem?.price ?? 0),
    [draftCost, selectedMenuItem],
  );
  const payload = useMemo(
    () => buildRecipePayload(selectedMenuItemId, rows, { name }),
    [selectedMenuItemId, rows, name],
  );

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: RECIPES_KEY });
    if (selectedRecipeId) {
      void queryClient.invalidateQueries({ queryKey: [...RECIPES_KEY, selectedRecipeId] });
    }
  };

  const save = useMutation({
    mutationFn: async () =>
      selectedRecipeId
        ? (await api.put<RecipeRecord>(`/recipes/${encodeURIComponent(selectedRecipeId)}`, payload)).data
        : (await api.post<RecipeRecord>("/recipes", payload)).data,
    onSuccess: () => {
      setFormOverride(null);
      invalidate();
      toast({ title: tCommon("states.success"), tone: "success" });
    },
    onError: () => toast({ title: tCommon("states.error"), tone: "error" }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => api.delete(`/recipes/${encodeURIComponent(id)}`),
    onSuccess: async () => {
      setMenuOverride(null);
      setFormOverride(null);
      await invalidate();
      toast({ title: tCommon("states.success"), tone: "success" });
      setPendingDelete(null);
    },
    onError: () => toast({ title: tCommon("states.error"), tone: "error" }),
  });

  if (!canView) return <AccessDenied />;

  const loading = recipesQuery.isLoading || menuQuery.isLoading || ingredientsQuery.isLoading;
  const error = recipesQuery.isError || menuQuery.isError || ingredientsQuery.isError;

  return (
    <div className="space-y-4">
      {loading ? <LoadingState label={tCommon("states.loading")} /> : null}
      {error ? <ErrorState label={tCommon("states.error")} /> : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,var(--layout-table-detail-min-width))_minmax(0,1fr)]">
        <section className="h-fit overflow-hidden rounded-[var(--radius-lg)] border border-line bg-card">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
            <h2 className="text-sm font-semibold text-foreground">{t("common.menuItem")}</h2>
            <Badge tone="info" className="tabular-nums">{recipes.length}</Badge>
          </div>
          <div className="space-y-3 p-4 sm:p-5">
            <Field label={t("common.menuItem")} htmlFor="recipe-menu-item">
              <select id="recipe-menu-item" className="control-input w-full min-w-0" value={selectedMenuItemId} onChange={(event) => handleMenuItemChange(event.target.value)}>
                <option value="">{tCommon("actions.select")}</option>
                {menuItems.map((item) => (
                  <option key={item.id} value={item.id}>{menuItemName(item, locale)}</option>
                ))}
              </select>
            </Field>
            {!loading && !error && recipes.length === 0 ? <EmptyState label={tCommon("states.empty")} /> : null}
            <ul className="divide-y divide-line text-sm">
              {recipes.map((recipe) => (
                <li key={recipe.id}>
                  <button
                    type="button"
                    onClick={() => handleMenuItemChange(recipe.menuItemId)}
                    className={`flex w-full items-center justify-between gap-2 py-2.5 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/30 ${
                      recipe.id === selectedRecipeId ? "font-semibold text-primary" : "text-foreground hover:text-primary"
                    }`}
                  >
                    <span className="truncate">
                      {menuItemName(menuItems.find((item) => item.id === recipe.menuItemId), locale) || toText(recipe.menuItem?.name) || toText(recipe.name) || recipe.menuItemId}
                    </span>
                    <Badge tone="neutral" className="tabular-nums">{recipeRows(recipe).length}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="overflow-hidden rounded-[var(--radius-lg)] border border-line bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
            <h2 className="text-sm font-semibold text-foreground">
              {selectedRecipeId ? tCommon("actions.edit") : tCommon("actions.add")}
            </h2>
            {selectedRecipeId && canManage ? (
              <Button type="button" size="sm" variant="danger-soft" isPending={remove.isPending} onClick={() => setPendingDelete(selectedRecipeId)}>
                <Trash2 size={14} aria-hidden /> {tCommon("actions.delete")}
              </Button>
            ) : null}
          </div>
          <div className="space-y-4 p-4 sm:p-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={tCommon("labels.name")} htmlFor="recipe-name">
                <Input
                  id="recipe-name"
                  value={name}
                  disabled={!canManage}
                  onChange={(event) => updateForm({ name: event.target.value })}
                />
              </Field>
              <Field label={t("recipes.yield")} htmlFor="recipe-yield">
                <Input
                  id="recipe-yield"
                  type="number"
                  className="tabular-nums"
                  value={yieldValue}
                  disabled={!canManage}
                  onChange={(event) => updateForm({ yield: event.target.value })}
                />
              </Field>
              <div className="flex items-end">
                <div className="w-full rounded-[var(--radius-md)] border border-line bg-surface px-4 py-3">
                  <div className="text-xs font-medium uppercase tracking-[var(--tracking-label)] text-muted">{t("recipes.cost")}</div>
                  <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                    {selectedRecipe && selectedRecipeId ? recipeCost(selectedRecipe, ingredients).toFixed(2) : draftCost.toFixed(2)}
                  </div>
                  <div className="mt-1 text-xs tabular-nums text-muted">
                    {t("recipes.margin")}: {selectedRecipe && selectedRecipeId ? `${recipeMargin(selectedRecipe, ingredients, selectedMenuItem?.price ?? 0).toFixed(1)}%` : `${draftMargin.toFixed(1)}%`}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">{t("common.ingredient")}</h3>
                {canManage ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => updateForm({ rows: [...rows, newRecipeRow()] })}
                  >
                    <Plus size={14} aria-hidden /> {tCommon("actions.add")}
                  </Button>
                ) : null}
              </div>
              <div className="space-y-2">
                {rows.map((row, index) => {
                  const lineCost =
                    ingredientUnitCost(row, ingredients) * toNumber(row.quantity);
                  return (
                    <div
                      key={`${index}-${row.id ?? "new"}`}
                      className="grid gap-2 rounded-[var(--radius-md)] border border-line bg-surface p-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
                    >
                      <select
                        aria-label={`${t("common.ingredient")} ${index + 1}`}
                        className="control-input w-full min-w-0"
                        value={row.ingredientId}
                        disabled={!canManage}
                        onChange={(event) => selectIngredient(index, event.target.value)}
                      >
                        <option value="">{tCommon("actions.select")}</option>
                        {ingredients.map((ingredient) => (
                          <option key={ingredient.id} value={ingredient.id}>
                            {ingredient.name}
                          </option>
                        ))}
                      </select>
                      <Input
                        type="number"
                        className="tabular-nums"
                        aria-label={`${t("common.quantity")} ${index + 1}`}
                        placeholder={t("common.quantity")}
                        value={row.quantity === null || row.quantity === undefined ? "" : String(row.quantity)}
                        disabled={!canManage}
                        onChange={(event) => updateRow(index, { quantity: event.target.value })}
                      />
                      <Input
                        aria-label={`${t("common.unit")} ${index + 1}`}
                        placeholder={t("common.unit")}
                        value={row.unit}
                        disabled={!canManage}
                        onChange={(event) => updateRow(index, { unit: event.target.value })}
                      />
                      <div className="flex items-center gap-1">
                        <span className="min-w-12 text-right text-xs font-semibold tabular-nums text-muted">
                          {lineCost.toFixed(2)}
                        </span>
                        {canManage ? (
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label={tCommon("actions.delete")}
                            onClick={() =>
                              updateForm({ rows: rows.filter((_, i) => i !== index) })
                            }
                          >
                            <Trash2 size={14} aria-hidden />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                {rows.length === 0 ? <EmptyState label={tCommon("states.empty")} /> : null}
              </div>
            </div>

            {canManage ? (
              <div className="flex flex-col gap-2 border-t border-line pt-4 sm:flex-row">
                <Button
                  type="button"
                  className="flex-1"
                  isPending={save.isPending}
                  disabled={!selectedMenuItemId || payload.items.length === 0}
                  onClick={() => save.mutate()}
                >
                  {tCommon("actions.save")}
                </Button>
              </div>
            ) : null}
          </div>
        </section>
      </div>

      <ConfirmationDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => { if (!open) setPendingDelete(null); }}
        onConfirm={() => (pendingDelete ? remove.mutateAsync(pendingDelete) : undefined)}
        title={`${tCommon("actions.delete")} ${menuItemName(selectedMenuItem, locale) || t("common.menuItem")}?`}
        recordName={menuItemName(selectedMenuItem, locale) || t("common.menuItem")}
        recordId={pendingDelete ?? "—"}
        module={t("common.menuItem")}
        level="warning"
        confirmLabel={tCommon("actions.delete")}
        cancelLabel={tCommon("actions.cancel")}
        closeLabel={tCommon("actions.close")}
        loading={remove.isPending}
      />
    </div>
  );
}
