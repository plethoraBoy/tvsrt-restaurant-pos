"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";
import { ConfirmDeleteButton } from "@/components/common/ConfirmDeleteButton";
import { ErrorState, LoadingState } from "@/components/common/PageStates";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import {
  attachAddonGroup,
  createAddon,
  createAddonGroup,
  createVariant,
  deleteAddon,
  deleteAddonGroup,
  deleteVariant,
  detachAddonGroup,
  fetchAddonGroups,
  fetchMenuItem,
  updateAddon,
  updateAddonGroup,
  updateVariant,
} from "@/lib/menu/api";
import { toNumber, type ApiAddonGroup } from "@/lib/menu/types";

interface VariantDraft {
  name: string;
  priceDelta: string;
  sku: string;
  available: boolean;
}

interface GroupDraft {
  name: string;
  required: boolean;
  minSelect: number;
  maxSelect: number;
}

interface AddonDraft {
  name: string;
  price: string;
  available: boolean;
}

const newVariant: VariantDraft = { name: "", priceDelta: "0", sku: "", available: true };
const newGroup: GroupDraft = { name: "", required: false, minSelect: 0, maxSelect: 1 };
const newAddon: AddonDraft = { name: "", price: "0", available: true };

export function VariantAddonEditor({ itemId }: { itemId: string }) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const [variantDrafts, setVariantDrafts] = useState<Record<string, VariantDraft>>({});
  const [groupDrafts, setGroupDrafts] = useState<Record<string, GroupDraft>>({});
  const [addonDrafts, setAddonDrafts] = useState<Record<string, AddonDraft>>({});
  const [variantNew, setVariantNew] = useState<VariantDraft>(newVariant);
  const [groupNew, setGroupNew] = useState<GroupDraft>(newGroup);
  const [addonNew, setAddonNew] = useState<Record<string, AddonDraft>>({});
  const [attachId, setAttachId] = useState("");

  const { data: item, isLoading: itemLoading, isError: itemError } = useQuery({
    queryKey: queryKeys.menu.item(itemId),
    queryFn: () => fetchMenuItem(itemId),
    ...queryOptionsFor("menu"),
  });
  const { data: allGroups, isLoading: groupsLoading, isError: groupsError } = useQuery({
    queryKey: queryKeys.menu.addonGroups(),
    queryFn: fetchAddonGroups,
    ...queryOptionsFor("menu"),
  });

  const refresh = () => {
    setVariantDrafts({});
    setGroupDrafts({});
    setAddonDrafts({});
    void queryClient.invalidateQueries({ queryKey: queryKeys.menu.all() });
  };

  const addVariant = useMutation({
    mutationFn: () =>
      createVariant(itemId, {
        name: variantNew.name,
        priceDelta: Number(variantNew.priceDelta) || 0,
        sku: variantNew.sku,
        available: variantNew.available,
      }),
    onSuccess: () => {
      setVariantNew(newVariant);
      refresh();
    },
  });
  const saveVariant = useMutation({
    mutationFn: ({ id, draft }: { id: string; draft: VariantDraft }) =>
      updateVariant(id, {
        name: draft.name,
        priceDelta: Number(draft.priceDelta) || 0,
        sku: draft.sku || null,
        available: draft.available,
      }),
    onSuccess: refresh,
  });
  const removeVariant = useMutation({ mutationFn: deleteVariant, onSuccess: refresh });

  const addGroup = useMutation({
    mutationFn: () => createAddonGroup(groupNew),
    onSuccess: () => {
      setGroupNew(newGroup);
      refresh();
    },
  });
  const saveGroup = useMutation({
    mutationFn: ({ id, draft }: { id: string; draft: GroupDraft }) => updateAddonGroup(id, draft),
    onSuccess: refresh,
  });
  const removeGroup = useMutation({ mutationFn: deleteAddonGroup, onSuccess: refresh });
  const attach = useMutation({
    mutationFn: () => attachAddonGroup(itemId, attachId),
    onSuccess: () => {
      setAttachId("");
      refresh();
    },
  });
  const detach = useMutation({
    mutationFn: (groupId: string) => detachAddonGroup(itemId, groupId),
    onSuccess: refresh,
  });

  const addAddon = useMutation({
    mutationFn: ({ groupId, draft }: { groupId: string; draft: AddonDraft }) =>
      createAddon(groupId, { name: draft.name, price: Number(draft.price) || 0, available: draft.available }),
    onSuccess: refresh,
  });
  const saveAddon = useMutation({
    mutationFn: ({ id, draft }: { id: string; draft: AddonDraft }) =>
      updateAddon(id, { name: draft.name, price: Number(draft.price) || 0, available: draft.available }),
    onSuccess: refresh,
  });
  const removeAddon = useMutation({ mutationFn: deleteAddon, onSuccess: refresh });

  const attachedGroups: ApiAddonGroup[] = (item?.addonGroups ?? []).map((link) => link.addonGroup);
  const attachable = (allGroups ?? []).filter((group) => !attachedGroups.some((attached) => attached.id === group.id));

  if (itemError || groupsError) return <ErrorState label={t("common.states.error")} />;
  if (itemLoading || groupsLoading) return <LoadingState label={t("common.states.loading")} />;

  return (
    <div className="space-y-4">
      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("menu.sections.variants")}</h2>
        </div>
        <div className="panel-body space-y-3">
          {(item?.variants ?? []).map((variant) => {
            const draft = variantDrafts[variant.id] ?? {
              name: variant.name,
              priceDelta: String(toNumber(variant.priceDelta)),
              sku: variant.sku ?? "",
              available: variant.available,
            };
            const patch = (next: Partial<VariantDraft>) =>
              setVariantDrafts((current) => ({ ...current, [variant.id]: { ...draft, ...next } }));
            return (
              <div key={variant.id} className="grid grid-cols-1 gap-2 sm:grid-cols-2 rounded-[var(--radius-md)] border border-line bg-surface p-3 md:grid-cols-5">
                <input className="control-input w-full min-w-0 text-sm" value={draft.name} onChange={(event) => patch({ name: event.target.value })} aria-label={t("common.labels.name")} />
                <input className="control-input w-full min-w-0 text-sm tabular-nums" type="number" step="0.01" value={draft.priceDelta} onChange={(event) => patch({ priceDelta: event.target.value })} aria-label={t("menu.fields.priceDelta")} />
                <input className="control-input w-full min-w-0 text-sm" value={draft.sku} onChange={(event) => patch({ sku: event.target.value })} aria-label={t("menu.fields.sku")} />
                <label className="inline-flex items-center gap-2 text-sm text-foreground">
                  <input type="checkbox" checked={draft.available} onChange={(event) => patch({ available: event.target.checked })} />
                  {t("menu.fields.available")}
                </label>
                <div className="toolbar justify-end">
                  <button type="button" className="btn-secondary h-9 px-3 text-xs" onClick={() => saveVariant.mutate({ id: variant.id, draft })}>
                    {t("common.actions.save")}
                  </button>
                  <ConfirmDeleteButton
                    onConfirm={() => removeVariant.mutateAsync(variant.id)}
                    recordName={draft.name || variant.name}
                    recordId={variant.id}
                    module={t("menu.sections.variants")}
                    aria-label={t("common.actions.delete")}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-line bg-card text-danger transition-colors hover:border-danger"
                    loading={removeVariant.isPending}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </ConfirmDeleteButton>
                </div>
              </div>
            );
          })}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 border-t border-line pt-4 md:grid-cols-5">
            <label className="block">
              <span className="field-label">{t("common.labels.name")}</span>
              <input className="control-input w-full min-w-0 text-sm" placeholder={t("common.labels.name")} value={variantNew.name} onChange={(event) => setVariantNew({ ...variantNew, name: event.target.value })} />
            </label>
            <label className="block">
              <span className="field-label">{t("menu.fields.priceDelta")}</span>
              <input className="control-input w-full min-w-0 text-sm tabular-nums" type="number" step="0.01" placeholder={t("menu.fields.priceDelta")} value={variantNew.priceDelta} onChange={(event) => setVariantNew({ ...variantNew, priceDelta: event.target.value })} />
            </label>
            <label className="block">
              <span className="field-label">{t("menu.fields.sku")}</span>
              <input className="control-input w-full min-w-0 text-sm" placeholder={t("menu.fields.sku")} value={variantNew.sku} onChange={(event) => setVariantNew({ ...variantNew, sku: event.target.value })} />
            </label>
            <label className="block">
              <span className="field-label">{t("menu.fields.available")}</span>
              <span className="flex h-10 items-center">
                <input type="checkbox" checked={variantNew.available} onChange={(event) => setVariantNew({ ...variantNew, available: event.target.checked })} />
              </span>
            </label>
            <div className="flex items-end">
              <button type="button" className="btn-primary h-10 w-full gap-1 text-xs" disabled={!variantNew.name} onClick={() => addVariant.mutate()}>
                <Plus size={14} aria-hidden="true" /> {t("common.actions.add")}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("menu.sections.addons")}</h2>
        </div>
        <div className="panel-body space-y-3">
          {attachedGroups.map((group) => {
            const draft = groupDrafts[group.id] ?? {
              name: group.name,
              required: group.required,
              minSelect: group.minSelect,
              maxSelect: group.maxSelect,
            };
            const patch = (next: Partial<GroupDraft>) =>
              setGroupDrafts((current) => ({ ...current, [group.id]: { ...draft, ...next } }));
            const pendingAddon = addonNew[group.id] ?? newAddon;

            return (
              <div key={group.id} className="space-y-3 rounded-[var(--radius-md)] border border-line bg-surface p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-5">
                  <input className="control-input w-full min-w-0 text-sm" value={draft.name} onChange={(event) => patch({ name: event.target.value })} aria-label={t("common.labels.name")} />
                  <label className="inline-flex items-center gap-2 text-sm text-foreground">
                    <input type="checkbox" checked={draft.required} onChange={(event) => patch({ required: event.target.checked })} />
                    {t("menu.fields.required")}
                  </label>
                  <input className="control-input w-full min-w-0 text-sm tabular-nums" type="number" min={0} value={draft.minSelect} onChange={(event) => patch({ minSelect: Number(event.target.value) })} aria-label={t("menu.fields.minSelect")} />
                  <input className="control-input w-full min-w-0 text-sm tabular-nums" type="number" min={0} value={draft.maxSelect} onChange={(event) => patch({ maxSelect: Number(event.target.value) })} aria-label={t("menu.fields.maxSelect")} />
                  <div className="toolbar justify-end">
                    <button type="button" className="btn-secondary h-9 px-3 text-xs" onClick={() => saveGroup.mutate({ id: group.id, draft })}>
                      {t("common.actions.save")}
                    </button>
                    <ConfirmDeleteButton
                      onConfirm={() => detach.mutateAsync(group.id)}
                      recordName={draft.name || group.name}
                      recordId={group.id}
                      module={t("menu.sections.addons")}
                      title={t("menu.actions.detachGroup")}
                      level="normal"
                      aria-label={t("menu.actions.detachGroup")}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-line bg-card text-muted transition-colors hover:border-primary hover:text-primary"
                      loading={detach.isPending}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </ConfirmDeleteButton>
                    <ConfirmDeleteButton
                      onConfirm={() => removeGroup.mutateAsync(group.id)}
                      recordName={draft.name || group.name}
                      recordId={group.id}
                      module={t("menu.sections.addons")}
                      aria-label={t("common.actions.delete")}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-line bg-card text-danger transition-colors hover:border-danger"
                      loading={removeGroup.isPending}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </ConfirmDeleteButton>
                  </div>
                </div>

                {group.addons.map((addon) => {
                  const addonDraft = addonDrafts[addon.id] ?? {
                    name: addon.name,
                    price: String(toNumber(addon.price)),
                    available: addon.available,
                  };
                  const patchAddon = (next: Partial<AddonDraft>) =>
                    setAddonDrafts((current) => ({ ...current, [addon.id]: { ...addonDraft, ...next } }));
                  return (
                    <div key={addon.id} className="grid grid-cols-1 gap-2 sm:grid-cols-2 rounded-[var(--radius-md)] border border-line bg-card p-2 md:grid-cols-4">
                      <input className="control-input w-full min-w-0 text-sm" value={addonDraft.name} onChange={(event) => patchAddon({ name: event.target.value })} aria-label={t("common.labels.name")} />
                      <input className="control-input w-full min-w-0 text-sm tabular-nums" type="number" step="0.01" value={addonDraft.price} onChange={(event) => patchAddon({ price: event.target.value })} aria-label={t("common.labels.price")} />
                      <label className="inline-flex items-center gap-2 text-sm text-foreground">
                        <input type="checkbox" checked={addonDraft.available} onChange={(event) => patchAddon({ available: event.target.checked })} />
                        {t("menu.fields.available")}
                      </label>
                      <div className="toolbar justify-end">
                        <button type="button" className="btn-secondary h-9 px-3 text-xs" onClick={() => saveAddon.mutate({ id: addon.id, draft: addonDraft })}>
                          {t("common.actions.save")}
                        </button>
                        <ConfirmDeleteButton
                          onConfirm={() => removeAddon.mutateAsync(addon.id)}
                          recordName={addonDraft.name || addon.name}
                          recordId={addon.id}
                          module={t("menu.sections.addons")}
                          aria-label={t("common.actions.delete")}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-line bg-surface text-danger transition-colors hover:border-danger"
                          loading={removeAddon.isPending}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </ConfirmDeleteButton>
                      </div>
                    </div>
                  );
                })}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 border-t border-line pt-3 md:grid-cols-4">
                  <label className="block">
                    <span className="field-label">{t("menu.actions.newAddon")}</span>
                    <input className="control-input w-full min-w-0 text-sm" placeholder={t("menu.actions.newAddon")} value={pendingAddon.name} onChange={(event) => setAddonNew((current) => ({ ...current, [group.id]: { ...pendingAddon, name: event.target.value } }))} />
                  </label>
                  <label className="block">
                    <span className="field-label">{t("common.labels.price")}</span>
                    <input className="control-input w-full min-w-0 text-sm tabular-nums" type="number" step="0.01" placeholder={t("common.labels.price")} value={pendingAddon.price} onChange={(event) => setAddonNew((current) => ({ ...current, [group.id]: { ...pendingAddon, price: event.target.value } }))} />
                  </label>
                  <span />
                  <div className="flex items-end">
                    <button type="button" className="btn-primary h-10 w-full gap-1 text-xs" disabled={!pendingAddon.name} onClick={() => addAddon.mutate({ groupId: group.id, draft: pendingAddon })}>
                      <Plus size={14} aria-hidden="true" /> {t("common.actions.add")}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          <div className="grid gap-2 border-t border-line pt-4 md:grid-cols-3">
            <label className="block">
              <span className="field-label">{t("menu.actions.attachGroup")}</span>
              <select className="control-input w-full min-w-0 text-sm" value={attachId} onChange={(event) => setAttachId(event.target.value)} aria-label={t("menu.actions.attachGroup")}>
                <option value="">{t("menu.actions.attachGroup")}</option>
                {attachable.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <button type="button" className="btn-secondary h-10 w-full text-xs" disabled={!attachId} onClick={() => attach.mutate()}>
                {t("menu.actions.attachGroup")}
              </button>
            </div>
            <div className="flex items-end">
              <button type="button" className="btn-primary h-10 w-full text-xs" disabled={!groupNew.name} onClick={() => addGroup.mutate()}>
                {t("menu.actions.newGroup")}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-4">
            <label className="block">
              <span className="field-label">{t("menu.actions.newGroup")}</span>
              <input className="control-input w-full min-w-0 text-sm" placeholder={t("menu.actions.newGroup")} value={groupNew.name} onChange={(event) => setGroupNew({ ...groupNew, name: event.target.value })} />
            </label>
            <label className="block">
              <span className="field-label">{t("menu.fields.required")}</span>
              <span className="flex h-10 items-center">
                <input type="checkbox" checked={groupNew.required} onChange={(event) => setGroupNew({ ...groupNew, required: event.target.checked })} />
              </span>
            </label>
            <label className="block">
              <span className="field-label">{t("menu.fields.minSelect")}</span>
              <input className="control-input w-full min-w-0 text-sm tabular-nums" type="number" min={0} value={groupNew.minSelect} onChange={(event) => setGroupNew({ ...groupNew, minSelect: Number(event.target.value) })} aria-label={t("menu.fields.minSelect")} />
            </label>
            <label className="block">
              <span className="field-label">{t("menu.fields.maxSelect")}</span>
              <input className="control-input w-full min-w-0 text-sm tabular-nums" type="number" min={0} value={groupNew.maxSelect} onChange={(event) => setGroupNew({ ...groupNew, maxSelect: Number(event.target.value) })} aria-label={t("menu.fields.maxSelect")} />
            </label>
          </div>
        </div>
      </section>
    </div>
  );
}
