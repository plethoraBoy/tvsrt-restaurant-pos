import type { ComponentProps, ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ConfirmationDialog,
  type ConfirmationLevel,
} from "@/components/common/ConfirmationDialog";

vi.mock("@restaurant-pos/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@restaurant-pos/ui")>();
  return {
    ...actual,
    Dialog: ({ open, children }: { open?: boolean; children?: ReactNode }) =>
      open ? <div role="dialog">{children}</div> : null,
    DialogContent: ({
      children,
      closeLabel,
      showClose,
      ...props
    }: {
      children?: ReactNode;
      closeLabel: string;
      showClose?: boolean;
      [key: string]: unknown;
    }) => (
      <div {...props} data-close-label={closeLabel} data-show-close={String(showClose)}>
        {children}
      </div>
    ),
    DialogHeader: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
    DialogTitle: ({ children }: { children?: ReactNode }) => <h2>{children}</h2>,
    DialogDescription: ({ children }: { children?: ReactNode }) => <p>{children}</p>,
    DialogFooter: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  };
});

function renderDialog(
  overrides: Partial<ComponentProps<typeof ConfirmationDialog>> = {},
) {
  const onOpenChange = vi.fn();
  const onConfirm =
    (overrides.onConfirm as ReturnType<typeof vi.fn> | undefined) ?? vi.fn();
  const view = render(
    <ConfirmationDialog
      open
      onOpenChange={onOpenChange}
      onConfirm={onConfirm as () => void}
      recordName="Main branch"
      recordId="branch-1"
      module="Branches"
      level="critical"
      confirmLabel="Delete branch"
      cancelLabel="Keep branch"
      {...overrides}
    />,
  );
  return { ...view, onOpenChange, onConfirm };
}

describe("ConfirmationDialog", () => {
  afterEach(cleanup);

  it("shows the record identity, module and level-specific impact warning", () => {
    renderDialog();

    expect(screen.getByRole("heading", { name: "Delete Main branch?" })).toBeTruthy();
    expect(screen.getByTestId("confirmation-record-name")).toHaveTextContent("Main branch");
    expect(screen.getByTestId("confirmation-record-id")).toHaveTextContent("branch-1");
    expect(screen.getByTestId("confirmation-record-module")).toHaveTextContent("Branches");
    expect(screen.getByTestId("confirmation-impact")).toHaveTextContent(
      "This action is permanent and cannot be undone.",
    );
    expect(document.querySelector("[data-confirmation-level]")).toHaveAttribute(
      "data-confirmation-level",
      "critical",
    );
  });

  it("supports all severity levels and caller-provided impact copy", () => {
    const levels: ConfirmationLevel[] = ["normal", "warning", "critical"];
    for (const level of levels) {
      const view = renderDialog({
        level,
        impactWarning: `Custom impact for ${level}`,
      });
      expect(screen.getByTestId("confirmation-impact")).toHaveTextContent(
        `Custom impact for ${level}`,
      );
      view.unmount();
    }
  });

  it("waits for the caller promise, closes on success and cancels without mutating", async () => {
    const { onOpenChange, onConfirm } = renderDialog();
    onConfirm.mockResolvedValue(undefined);

    fireEvent.click(screen.getByRole("button", { name: "Keep branch" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Delete branch" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledTimes(2));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("blocks repeat confirms while a mutation is in flight", async () => {
    let resolveConfirm: (() => void) | undefined;
    const confirmSpy = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveConfirm = resolve;
        }),
    );
    const { onConfirm } = renderDialog({ onConfirm: confirmSpy });

    const confirmButton = screen.getByRole("button", { name: "Delete branch" });
    fireEvent.click(confirmButton);
    expect(confirmButton).toBeDisabled();

    fireEvent.click(confirmButton);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    resolveConfirm?.();
    await waitFor(() => expect(confirmButton).not.toBeDisabled());
  });

  it("keeps the dialog open when the caller reports a failure", async () => {
    const { onOpenChange, onConfirm } = renderDialog();
    onConfirm.mockRejectedValue(new Error("delete failed"));

    fireEvent.click(screen.getByRole("button", { name: "Delete branch" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
