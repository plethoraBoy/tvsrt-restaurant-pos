"use client";

import { useState, type ChangeEvent } from "react";
import { useTranslations } from "next-intl";
import { Download, Upload } from "lucide-react";
import api from "@/lib/api";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import { parseMenuCsv } from "@/lib/menu/csv";

interface ImportResult {
  dryRun: boolean;
  total: number;
  created: number;
  updated: number;
}

export function CsvControls({ onImported }: { onImported: () => void }) {
  const t = useTranslations();
  const apiError = useApiErrorMessage();
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const exportCsv = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await api.get<Blob>("/menu-csv/export", { responseType: "blob" });
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "menu-items.csv";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setMessage(t("menu.csv.exportFailed"));
    } finally {
      setBusy(false);
    }
  };

  const importCsv = async () => {
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      const text = await file.text();
      parseMenuCsv(text);
      const response = await api.post<ImportResult>("/menu-csv/import", { csv: text });
      setMessage(t("menu.csv.imported", { total: response.data.total, created: response.data.created, updated: response.data.updated }));
      setFile(null);
      onImported();
    } catch (error) {
      setMessage(t("menu.csv.invalid", { detail: apiError(error) }));
    } finally {
      setBusy(false);
    }
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setFile(event.target.files?.[0] ?? null);
    setMessage(null);
  };

  return (
    <section className="panel">
      <div className="panel-header">
        <h2 className="section-title">{t("menu.csv.file")}</h2>
      </div>
      <div className="panel-body space-y-3">
        <div className="toolbar">
          <input
            className="control-input w-full min-w-0 max-w-80 text-xs"
            type="file"
            accept=".csv,text/csv"
            onChange={onFileChange}
            aria-label={t("menu.csv.file")}
          />
          <button type="button" className="btn-secondary text-xs" disabled={!file || busy} onClick={() => void importCsv()}>
            <Upload size={14} aria-hidden="true" /> {t("common.actions.import")}
          </button>
          <button type="button" className="btn-secondary text-xs" disabled={busy} onClick={() => void exportCsv()}>
            <Download size={14} aria-hidden="true" /> {t("common.actions.export")}
          </button>
        </div>
        {message ? <p className="field-help">{message}</p> : null}
      </div>
    </section>
  );
}
