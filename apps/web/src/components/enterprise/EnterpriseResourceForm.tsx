"use client";

import { useState, type FormEvent } from "react";
import type { EnterpriseField, EnterpriseNavItem } from "@restaurant-pos/shared";
import { Button, Checkbox, Field, Input, Select, TextArea } from "@restaurant-pos/ui";
import { useTranslations } from "next-intl";
import {
  buildFieldPayload,
  displayValue,
  humanizeColumn,
  validateEnterpriseFields,
  type EnterpriseFieldErrorCode,
  type EnterpriseFieldValues,
  type EnterpriseRecord,
} from "@/lib/enterprise/contract";
import { translatedLabel, type EnterpriseTranslator } from "@/lib/enterprise/i18n";

interface EnterpriseResourceFormProps {
  descriptor: EnterpriseNavItem;
  mode: "create" | "edit";
  initialValues?: EnterpriseRecord | null;
  submitting?: boolean;
  onSubmit: (payload: Record<string, unknown>) => void | Promise<void>;
  onCancel: () => void;
}

function initialFieldValues(
  fields: readonly EnterpriseField[],
  record: EnterpriseRecord | null | undefined,
): EnterpriseFieldValues {
  const values: EnterpriseFieldValues = {};
  for (const field of fields) {
    const source = record?.[field.name];
    if (field.type === "boolean") {
      values[field.name] = source === true || source === "true";
      continue;
    }
    if (source === null || source === undefined) {
      values[field.name] = "";
      continue;
    }
    values[field.name] =
      typeof source === "object"
        ? JSON.stringify(source, null, 2)
        : typeof source === "boolean" || typeof source === "number"
          ? String(source)
          : String(source);
  }
  return values;
}

/** Create/edit form generated entirely from the shared descriptor fields. */
export function EnterpriseResourceForm({
  descriptor,
  mode,
  initialValues,
  submitting = false,
  onSubmit,
  onCancel,
}: EnterpriseResourceFormProps) {
  const common = useTranslations("enterprise.common") as EnterpriseTranslator;
  const validation = useTranslations("validation") as EnterpriseTranslator;
  const [values, setValues] = useState<EnterpriseFieldValues>(() =>
    initialFieldValues(descriptor.fields, initialValues),
  );
  const [errors, setErrors] = useState<Record<string, EnterpriseFieldErrorCode>>({});

  const update = (name: string, value: string | boolean) => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  };

  const messageFor = (code: EnterpriseFieldErrorCode): string => {
    if (code === "required") return validation("json.required");
    if (code === "invalidJson") return validation("json.invalid");
    return validation("quantity.integer");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const nextErrors = validateEnterpriseFields(descriptor.fields, values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    onSubmit(buildFieldPayload(descriptor.fields, values));
  };

  return (
    <form className="space-y-4" data-testid="enterprise-resource-form" onSubmit={submit} noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        {descriptor.fields.map((field) => {
          const error = errors[field.name] ? messageFor(errors[field.name]) : undefined;
          const testId = `enterprise-field-${field.name}`;
          const control = (() => {
            switch (field.type) {
              case "boolean":
                return (
                  <Checkbox
                    data-testid={testId}
                    checked={values[field.name] === true}
                    onCheckedChange={(checked) => update(field.name, checked)}
                    label={field.label}
                  />
                );
              case "select":
                return (
                  <Select
                    data-testid={testId}
                    value={String(values[field.name] ?? "")}
                    placeholder={translatedLabel(common, "all", "All")}
                    options={(field.options ?? []).map((option) => ({ id: option, label: option }))}
                    onChange={(next) => update(field.name, next)}
                  />
                );
              case "textarea":
              case "json":
                return (
                  <TextArea
                    data-testid={testId}
                    value={String(values[field.name] ?? "")}
                    placeholder={field.type === "json" ? "{}" : field.label}
                    onChange={(event) => update(field.name, event.target.value)}
                  />
                );
              case "date":
              case "datetime":
                return (
                  <Input
                    data-testid={testId}
                    type={field.type === "date" ? "date" : "datetime-local"}
                    value={String(values[field.name] ?? "")}
                    onChange={(event) => update(field.name, event.target.value)}
                  />
                );
              case "number":
              case "currency":
                return (
                  <Input
                    data-testid={testId}
                    type="number"
                    step={field.type === "currency" ? "0.01" : "1"}
                    value={String(values[field.name] ?? "")}
                    onChange={(event) => update(field.name, event.target.value)}
                  />
                );
              default:
                return (
                  <Input
                    data-testid={testId}
                    value={String(values[field.name] ?? "")}
                    placeholder={displayValue(field.label)}
                    onChange={(event) => update(field.name, event.target.value)}
                  />
                );
            }
          })();

          return (
            <Field
              key={field.name}
              label={field.label ?? humanizeColumn(field.name)}
              htmlFor={testId}
              required={field.required}
              error={error}
              data-testid={`enterprise-field-${field.name}-field`}
              className={field.type === "textarea" || field.type === "json" ? "sm:col-span-2" : undefined}
            >
              {control}
            </Field>
          );
        })}
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="secondary"
          data-testid="enterprise-form-cancel"
          onClick={onCancel}
          disabled={submitting}
        >
          {common("cancel")}
        </Button>
        <Button type="submit" data-testid="enterprise-form-submit" disabled={submitting}>
          {mode === "create" ? common("add") : common("save")}
        </Button>
      </div>
    </form>
  );
}
