import api from "@/lib/api";
import type {
  ApiAddon,
  ApiAddonGroup,
  ApiBranchPrice,
  ApiMenuItem,
  ApiSchedule,
  ApiVariant,
  BranchOption,
  ImageMetadata,
} from "./types";

export async function fetchMenuItem(itemId: string): Promise<ApiMenuItem> {
  const response = await api.get<ApiMenuItem>(`/menu-items/${itemId}`);
  return response.data;
}

export async function fetchAddonGroups(): Promise<ApiAddonGroup[]> {
  const response = await api.get<ApiAddonGroup[]>("/menu-items/addon-groups");
  return response.data;
}

export async function fetchBranches(): Promise<BranchOption[]> {
  const response = await api.get<BranchOption[]>("/branches");
  return response.data;
}

export async function fetchSchedules(itemId: string): Promise<ApiSchedule[]> {
  const response = await api.get<ApiSchedule[]>(`/menu-items/${itemId}/schedules`);
  return response.data;
}

export async function fetchBranchPrices(itemId: string): Promise<ApiBranchPrice[]> {
  const response = await api.get<ApiBranchPrice[]>(`/menu-items/${itemId}/branch-prices`);
  return response.data;
}

export type SchedulePayload = {
  branchId?: string | null;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  enabled: boolean;
};

export async function createSchedule(itemId: string, payload: SchedulePayload): Promise<ApiSchedule> {
  return (await api.post<ApiSchedule>(`/menu-items/${itemId}/schedules`, payload)).data;
}

export async function updateSchedule(itemId: string, scheduleId: string, payload: Partial<SchedulePayload>): Promise<ApiSchedule> {
  return (await api.put<ApiSchedule>(`/menu-items/${itemId}/schedules/${scheduleId}`, payload)).data;
}

export async function deleteSchedule(itemId: string, scheduleId: string): Promise<void> {
  await api.delete(`/menu-items/${itemId}/schedules/${scheduleId}`);
}

export async function saveBranchPrice(itemId: string, branchId: string, price: number, active: boolean): Promise<ApiBranchPrice> {
  return (await api.put<ApiBranchPrice>(`/menu-items/${itemId}/branch-prices/${branchId}`, { price, active })).data;
}

export async function deleteBranchPrice(itemId: string, branchId: string): Promise<void> {
  await api.delete(`/menu-items/${itemId}/branch-prices/${branchId}`);
}

export async function saveImageMetadata(itemId: string, metadata: ImageMetadata): Promise<ImageMetadata> {
  return (await api.put<ImageMetadata>(`/menu-items/${itemId}/image`, metadata)).data;
}

export async function createVariant(itemId: string, payload: { name: string; priceDelta: number; sku: string; available: boolean }): Promise<ApiVariant> {
  return (await api.post<ApiVariant>(`/menu-items/${itemId}/variants`, payload)).data;
}

export async function updateVariant(variantId: string, payload: { name: string; priceDelta: number; sku: string | null; available: boolean }): Promise<ApiVariant> {
  return (await api.put<ApiVariant>(`/menu-items/variants/${variantId}`, payload)).data;
}

export async function deleteVariant(variantId: string): Promise<void> {
  await api.delete(`/menu-items/variants/${variantId}`);
}

export async function createAddonGroup(payload: { name: string; required: boolean; minSelect: number; maxSelect: number }): Promise<ApiAddonGroup> {
  return (await api.post<ApiAddonGroup>("/menu-items/addon-groups", payload)).data;
}

export async function updateAddonGroup(groupId: string, payload: { name: string; required: boolean; minSelect: number; maxSelect: number }): Promise<ApiAddonGroup> {
  return (await api.put<ApiAddonGroup>(`/menu-items/addon-groups/${groupId}`, payload)).data;
}

export async function deleteAddonGroup(groupId: string): Promise<void> {
  await api.delete(`/menu-items/addon-groups/${groupId}`);
}

export async function createAddon(groupId: string, payload: { name: string; price: number; available: boolean }): Promise<ApiAddon> {
  return (await api.post<ApiAddon>(`/menu-items/addon-groups/${groupId}/addons`, payload)).data;
}

export async function updateAddon(addonId: string, payload: { name: string; price: number; available: boolean }): Promise<ApiAddon> {
  return (await api.put<ApiAddon>(`/menu-items/addons/${addonId}`, payload)).data;
}

export async function deleteAddon(addonId: string): Promise<void> {
  await api.delete(`/menu-items/addons/${addonId}`);
}

export async function attachAddonGroup(itemId: string, groupId: string): Promise<void> {
  await api.post(`/menu-items/${itemId}/addon-groups/${groupId}`);
}

export async function detachAddonGroup(itemId: string, groupId: string): Promise<void> {
  await api.delete(`/menu-items/${itemId}/addon-groups/${groupId}`);
}
