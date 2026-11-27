"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Star } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  ErrorMessage,
  Field,
  TextArea,
} from "@restaurant-pos/ui";
import { DialogActions } from "@/components/common/DialogActions";
import api from "@/lib/api";
import { queryKeys } from "@/lib/query/keys";
import { MAX_FEEDBACK_COMMENT_LENGTH, validateFeedback, type FeedbackError } from "@/lib/customers/feedback";
import type { CustomerFeedbackPayload, CustomerSummary } from "@/lib/customers/types";

const errorKeys: Record<FeedbackError, string> = {
  selectCustomer: "customers.feedback.errorSelect",
  invalidRating: "customers.feedback.errorRating",
  commentTooLong: "customers.feedback.errorComment",
};

const ratings = [1, 2, 3, 4, 5] as const;

interface Props {
  customers: CustomerSummary[];
  initialCustomerId?: string;
  onClose: () => void;
  onSuccess: () => void;
}

export default function FeedbackDialog({
  customers,
  initialCustomerId,
  onClose,
  onSuccess,
}: Props) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const [customerId, setCustomerId] = useState(initialCustomerId ?? "");
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [validationError, setValidationError] = useState<FeedbackError | null>(null);

  const selected = customers.find((customer) => customer.id === customerId) ?? null;

  const saveFeedback = useMutation({
    mutationFn: async (payload: CustomerFeedbackPayload) =>
      (await api.post<{ id: string }>("/customers/feedback", payload)).data,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.customers.all() });
      onSuccess();
      onClose();
    },
  });

  const submit = () => {
    const result = validateFeedback(selected, rating, comment);
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    setValidationError(null);
    saveFeedback.mutate(result.payload);
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent closeLabel={t("common.actions.close")}>
        <DialogHeader>
          <DialogTitle>{t("customers.feedback.title")}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-4">
          <Field label={t("customers.fields.selectCustomer")} htmlFor="feedback-customer">
            <select
              id="feedback-customer"
              className="control-input w-full min-w-0 w-full min-w-0"
              value={customerId}
              onChange={(event) => {
                setCustomerId(event.target.value);
                setValidationError(null);
              }}
            >
              <option value="">{t("customers.fields.selectCustomer")}</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
            </select>
          </Field>

          <div>
            <span className="field-label">{t("customers.feedback.rating")}</span>
            <div
              className="flex items-center gap-1 rounded-[var(--radius-md)] border border-line bg-surface px-3 py-2"
              role="group"
              aria-label={t("customers.feedback.rating")}
            >
              {ratings.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={t("customers.feedback.ratingValue", { rating: value })}
                  aria-pressed={rating === value}
                  onClick={() => {
                    setRating(value);
                    setValidationError(null);
                  }}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] transition-colors ${
                    rating >= value ? "text-primary" : "text-muted"
                  }`}
                >
                  <Star size={18} fill={rating >= value ? "currentColor" : "none"} aria-hidden />
                </button>
              ))}
            </div>
          </div>

          <Field label={t("customers.feedback.comment")} htmlFor="feedback-comment">
            <TextArea
              id="feedback-comment"
              className="min-h-20"
              value={comment}
              maxLength={MAX_FEEDBACK_COMMENT_LENGTH}
              onChange={(event) => {
                setComment(event.target.value);
                setValidationError(null);
              }}
            />
          </Field>
        </div>

        {validationError && (
          <ErrorMessage>{t(errorKeys[validationError])}</ErrorMessage>
        )}
        {saveFeedback.isError && (
          <ErrorMessage>{t("customers.feedback.errorFailed")}</ErrorMessage>
        )}

        <DialogActions
          cancelLabel={t("common.actions.cancel")}
          confirmLabel={t("common.actions.save")}
          onCancel={onClose}
          onConfirm={submit}
          disabled={saveFeedback.isPending}
        />
      </DialogContent>
    </Dialog>
  );
}
