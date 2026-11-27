import type { IngredientRecord } from "@/lib/inventory/types";
import type { RecipeItemRow, RecipePayload, RecipeRecord } from "./types";
import { round, toNumber, toText } from "./utils";

/** Recipes coming from Prisma use `items`; older responses used `ingredients`. */
export function recipeRows(recipe: RecipeRecord | null | undefined): RecipeItemRow[] {
  if (!recipe) return [];
  const rows = recipe.items ?? recipe.ingredients;
  return Array.isArray(rows) ? rows : [];
}

export function newRecipeRow(): RecipeItemRow {
  return { ingredientId: "", quantity: "1", unit: "" };
}

export function ingredientUnitCost(
  row: RecipeItemRow,
  ingredients: IngredientRecord[] = [],
): number {
  const match = ingredients.find((ingredient) => ingredient.id === row.ingredientId);
  const nested = row.ingredient?.costPerUnit;
  if (nested !== undefined && nested !== null && toNumber(nested) > 0) return toNumber(nested);
  if (match?.costPerUnit !== undefined && match.costPerUnit !== null) {
    return toNumber(match.costPerUnit);
  }
  return toNumber(nested ?? 0);
}

/** Food cost = Σ(quantity × ingredient unit cost). */
export function calculateRecipeCost(
  rows: RecipeItemRow[],
  ingredients: IngredientRecord[] = [],
): number {
  const total = rows.reduce(
    (sum, row) => sum + toNumber(row.quantity) * ingredientUnitCost(row, ingredients),
    0,
  );
  return round(total);
}

/** Margin as a percentage of the menu price. Zero when there is no price. */
export function calculateMargin(cost: number, price: unknown): number {
  const sellingPrice = toNumber(price);
  if (sellingPrice <= 0) return 0;
  return round(((sellingPrice - cost) / sellingPrice) * 100, 1);
}

export function recipeCost(
  recipe: RecipeRecord | null | undefined,
  ingredients: IngredientRecord[] = [],
): number {
  if (!recipe) return 0;
  const returned = toNumber(
    recipe.estimatedCost ?? recipe.cost ?? recipe.computedCost,
  );
  return returned > 0 ? round(returned) : calculateRecipeCost(recipeRows(recipe), ingredients);
}

/**
 * Margin is a percentage of the menu price. The recipes endpoint does not
 * include the menu item, so callers pass its price explicitly when available.
 */
export function recipeMargin(
  recipe: RecipeRecord | null | undefined,
  ingredients: IngredientRecord[] = [],
  price: unknown = recipe?.menuItem?.price,
): number {
  if (!recipe) return 0;
  const returned = toNumber(recipe.margin ?? recipe.computedMargin);
  if (returned !== 0) return round(returned, 1);
  return calculateMargin(recipeCost(recipe, ingredients), price);
}

/** Drops incomplete rows so a half-typed ingredient never reaches the API. */
export function buildRecipePayload(
  menuItemId: string,
  rows: RecipeItemRow[],
  extras: { name?: string } = {},
): RecipePayload {
  const items = rows
    .map((row) => ({
      ingredientId: toText(row.ingredientId).trim(),
      quantity: toNumber(row.quantity),
      unit: toText(row.unit).trim(),
    }))
    .filter((row) => row.ingredientId !== "" && row.quantity > 0 && row.unit !== "");

  const payload: RecipePayload = { menuItemId, items };
  const name = extras.name?.trim();
  if (name) payload.name = name;
  return payload;
}
