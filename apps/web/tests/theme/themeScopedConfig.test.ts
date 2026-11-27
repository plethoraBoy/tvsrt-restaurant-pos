import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_THEME_BUILDER_CONFIG,
  THEME_BUILDER_STORAGE_KEY,
  THEME_SCOPE_META_STORAGE_KEY,
  THEME_SCOPE_STORAGE_KEY,
  useThemeBuilderStore,
} from "@/store/themeBuilderStore";
import { useThemeStore } from "@/store/themeStore";
import {
  themeConfigScopeKey,
  type ThemeConfigEnvelope,
  type ThemeConfigResult,
  type ThemeConfigSelector,
  type ThemeConfigWriteInput,
} from "@/lib/api";

const mocks = vi.hoisted(() => ({
  fetchConfig: vi.fn(),
  saveConfig: vi.fn(),
  resetConfig: vi.fn(),
  canManage: vi.fn(() => true),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchThemeConfig: mocks.fetchConfig,
    saveThemeConfig: mocks.saveConfig,
    resetThemeConfig: mocks.resetConfig,
  };
});

vi.mock("@/lib/theme/themeProfileApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/theme/themeProfileApi")>();
  return { ...actual, canManageThemeProfiles: mocks.canManage };
});

function envelope(key: string, value: Record<string, unknown>, version = 1): ThemeConfigEnvelope {
  return { key, scope: "global", value, version, updatedAt: "2026-11-23T00:00:00.000Z" };
}

function result(
  effective: Record<string, unknown>,
  inherited: Record<string, unknown> = {},
  overrides: Partial<ThemeConfigResult["layers"]> = {},
): ThemeConfigResult {
  return {
    effective,
    layers: {
      global: null,
      module: null,
      page: null,
      component: null,
      inherited,
      sources: {},
      keys: { global: "theme:global", module: "", page: "", component: "" },
      ...overrides,
    },
  };
}

function serverConfig(patch: Record<string, unknown>) {
  return { ...JSON.parse(JSON.stringify(DEFAULT_THEME_BUILDER_CONFIG)), ...patch } as Record<
    string,
    unknown
  >;
}

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  localStorage.clear();
  mocks.fetchConfig.mockReset();
  mocks.saveConfig.mockReset();
  mocks.resetConfig.mockReset();
  mocks.canManage.mockReturnValue(true);
  mocks.saveConfig.mockImplementation(async (input: ThemeConfigWriteInput) =>
    envelope(themeConfigScopeKey(input), input.value, 1),
  );
  mocks.fetchConfig.mockResolvedValue(result(serverConfig({ themeName: "Server default" })));
  act(() => {
    useThemeStore.setState({ theme: "light" });
    useThemeBuilderStore.setState({
      config: JSON.parse(JSON.stringify(DEFAULT_THEME_BUILDER_CONFIG)),
      library: { themes: [], recentIds: [], defaultThemeId: null },
      hydrated: false,
      autoSave: true,
      dirty: false,
      previewConfig: null,
      previewLibrary: null,
      themeScope: { scope: "global" },
      scopeBaseline: null,
      scopeMeta: {},
      serverReady: false,
      themeConfigStatus: "local",
      themeConfigMessage: null,
      editRevision: 0,
      past: [],
      future: [],
    });
  });
});

describe("scoped theme config client namespaces", () => {
  it("builds the same four Setting keys as the backend", () => {
    expect(themeConfigScopeKey({ scope: "global" })).toBe("theme:global");
    expect(themeConfigScopeKey({ scope: "module", moduleId: "serviceOperations" })).toBe(
      "theme:module:serviceOperations",
    );
    expect(themeConfigScopeKey({ scope: "page", pageKey: "posTerminal" })).toBe("theme:page:posTerminal");
    expect(
      themeConfigScopeKey({ scope: "component", pageKey: "posTerminal", componentId: "button" }),
    ).toBe("theme:component:posTerminal:button");
  });
});

describe("server-first hydration", () => {
  it("loads server config over the cached config and stores its version marker", async () => {
    act(() => {
      localStorage.setItem(
        THEME_BUILDER_STORAGE_KEY,
        JSON.stringify(serverConfig({ themeName: "Stale cache" })),
      );
      useThemeBuilderStore.setState({
        config: serverConfig({ themeName: "Stale cache" }) as never,
      });
    });
    mocks.fetchConfig.mockResolvedValueOnce(
      result(
        serverConfig({ themeName: "Server wins", density: "compact" }),
        serverConfig({ themeName: "Inherited" }),
        { global: envelope("theme:global", { themeName: "Server wins" }, 3) },
      ),
    );

    await act(async () => {
      await useThemeBuilderStore.getState().hydrateFromServer();
    });

    const state = useThemeBuilderStore.getState();
    expect(state.serverReady).toBe(true);
    expect(state.config.themeName).toBe("Server wins");
    expect(state.config.density).toBe("compact");
    expect(state.scopeBaseline?.themeName).toBe("Inherited");
    expect(state.scopeMeta["theme:global"]?.version).toBe(3);
    expect(JSON.parse(localStorage.getItem(THEME_BUILDER_STORAGE_KEY) ?? "{}").themeName).toBe(
      "Server wins",
    );
  });

  it("keeps local edits and local cache when the API is unavailable", async () => {
    mocks.fetchConfig.mockRejectedValueOnce(new Error("network down"));
    act(() => {
      useThemeBuilderStore.getState().update((current) => ({ ...current, themeName: "Offline edit" }));
    });
    const cached = localStorage.getItem(THEME_BUILDER_STORAGE_KEY);

    const ok = await act(async () => useThemeBuilderStore.getState().hydrateFromServer());

    expect(ok).toBe(false);
    const state = useThemeBuilderStore.getState();
    expect(state.config.themeName).toBe("Offline edit");
    expect(state.serverReady).toBe(false);
    expect(state.themeConfigStatus).toBe("error");
    expect(state.themeConfigMessage).toContain("network down");
    expect(localStorage.getItem(THEME_BUILDER_STORAGE_KEY)).toBe(cached);
  });

  it("does not apply server data that arrived after a local edit", async () => {
    let resolveFetch: ((value: ThemeConfigResult) => void) | undefined;
    mocks.fetchConfig.mockImplementationOnce(
      () => new Promise<ThemeConfigResult>((resolve) => (resolveFetch = resolve)),
    );
    let pending: Promise<boolean> | undefined;
    await act(async () => {
      pending = useThemeBuilderStore.getState().hydrateFromServer();
    });
    act(() => {
      useThemeBuilderStore.getState().update((current) => ({ ...current, themeName: "Typed meanwhile" }));
    });
    resolveFetch?.(result(serverConfig({ themeName: "Late server" })));
    await act(async () => {
      await pending;
    });

    expect(useThemeBuilderStore.getState().config.themeName).toBe("Typed meanwhile");
    expect(useThemeBuilderStore.getState().serverReady).toBe(true);
  });
});

describe("scoped writes", () => {
  it("writes only the changed leaves of the selected scope with a version marker", async () => {
    await act(async () => {
      await useThemeBuilderStore.getState().hydrateFromServer();
    });
    act(() => {
      useThemeBuilderStore.getState().update((current) => ({
        ...current,
        themeName: "Global edit",
        density: "spacious",
      }));
    });
    await flush();

    expect(mocks.saveConfig).toHaveBeenCalledTimes(1);
    const call = mocks.saveConfig.mock.calls[0][0] as {
      scope: string;
      value: Record<string, unknown>;
      expectedVersion: number;
    };
    expect(call.scope).toBe("global");
    expect(call.value).toEqual({ themeName: "Global edit", density: "spacious" });
    expect(call.expectedVersion).toBe(0);
    expect(useThemeBuilderStore.getState().scopeMeta["theme:global"]?.version).toBe(1);
  });

  it("isolates page and component scopes and keeps their ids in the payload", async () => {
    await act(async () => {
      await useThemeBuilderStore.getState().hydrateFromServer();
    });

    const pageSelector: ThemeConfigSelector = { scope: "page", pageKey: "posTerminal" };
    mocks.fetchConfig.mockResolvedValueOnce(
      result(serverConfig({ themeName: "POS page" }), serverConfig({ themeName: "Server default" }), {
        page: envelope("theme:page:posTerminal", { themeName: "POS page" }),
      }),
    );
    await act(async () => {
      await useThemeBuilderStore.getState().setThemeScope(pageSelector);
    });
    act(() => {
      useThemeBuilderStore.getState().update((current) => ({ ...current, density: "compact" }));
    });
    await flush();

    let call = mocks.saveConfig.mock.calls.at(-1)?.[0] as Record<string, unknown>;
    expect(call).toMatchObject({ scope: "page", pageKey: "posTerminal", value: { density: "compact" } });
    expect(call).not.toHaveProperty("componentId");

    const componentSelector: ThemeConfigSelector = {
      scope: "component",
      pageKey: "posTerminal",
      componentId: "button",
    };
    mocks.fetchConfig.mockResolvedValueOnce(
      result(serverConfig({ themeName: "Button only" }), serverConfig({ themeName: "POS page" }), {
        component: envelope("theme:component:posTerminal:button", { themeName: "Button only" }),
      }),
    );
    await act(async () => {
      await useThemeBuilderStore.getState().setThemeScope(componentSelector);
    });
    act(() => {
      useThemeBuilderStore.getState().update((current) => ({
        ...current,
        // The store accepts full config objects; the scoped save diff still
        // sends only the changed leaf as a partial server patch.
        components: { button: { light: { radius: 12 } } } as never,
      }));
    });
    await flush();

    call = mocks.saveConfig.mock.calls.at(-1)?.[0] as Record<string, unknown>;
    expect(call).toMatchObject({
      scope: "component",
      pageKey: "posTerminal",
      componentId: "button",
      value: { components: { button: { light: { radius: 12 } } } },
    });
    expect(JSON.parse(localStorage.getItem(THEME_SCOPE_STORAGE_KEY) ?? "{}")).toEqual(componentSelector);
  });

  it("forwards an explicit expectedVersion and reports a conflict without losing local data", async () => {
    await act(async () => {
      await useThemeBuilderStore.getState().hydrateFromServer();
    });
    mocks.saveConfig.mockRejectedValueOnce(new Error("conflict: expected version 9"));
    const cachedBefore = localStorage.getItem(THEME_BUILDER_STORAGE_KEY);
    act(() => {
      useThemeBuilderStore.setState({ autoSave: false });
      useThemeBuilderStore.getState().update((current) => ({ ...current, themeName: "Conflict edit" }));
    });
    let ok = false;
    await act(async () => {
      ok = await useThemeBuilderStore.getState().saveThemeScope(9);
    });
    await flush();

    expect(ok).toBe(false);
    expect(mocks.saveConfig).toHaveBeenCalledWith(
      expect.objectContaining({ expectedVersion: 9, scope: "global" }),
    );
    expect(useThemeBuilderStore.getState().config.themeName).toBe("Conflict edit");
    expect(useThemeBuilderStore.getState().themeConfigStatus).toBe("error");
    expect(localStorage.getItem(THEME_BUILDER_STORAGE_KEY)).toBe(cachedBefore);

    mocks.saveConfig.mockImplementationOnce(async () => envelope("theme:global", {}, 2));
    await act(async () => {
      ok = await useThemeBuilderStore.getState().saveThemeScope(1);
    });
    expect(ok).toBe(true);
    expect(useThemeBuilderStore.getState().themeConfigStatus).toBe("server");
    expect(useThemeBuilderStore.getState().scopeMeta["theme:global"]?.version).toBe(2);
  });

  it("resets only the selected scope and reloads the effective config", async () => {
    await act(async () => {
      await useThemeBuilderStore.getState().hydrateFromServer();
    });
    mocks.resetConfig.mockResolvedValueOnce({ key: "theme:page:posTerminal", removed: true });
    mocks.fetchConfig.mockResolvedValueOnce(
      result(serverConfig({ themeName: "Page scope" }), serverConfig({ themeName: "Server default" })),
    );
    mocks.fetchConfig.mockResolvedValueOnce(
      result(serverConfig({ themeName: "After reset" }), serverConfig({ themeName: "Server default" })),
    );

    const ok = await act(async () =>
      useThemeBuilderStore.getState().setThemeScope({ scope: "page", pageKey: "posTerminal" }),
    );
    expect(ok).toBe(true);
    const resetOk = await act(async () => useThemeBuilderStore.getState().resetThemeScope());

    expect(resetOk).toBe(true);
    expect(mocks.resetConfig).toHaveBeenCalledWith({ scope: "page", pageKey: "posTerminal" });
    expect(useThemeBuilderStore.getState().config.themeName).toBe("After reset");
    expect(JSON.parse(localStorage.getItem(THEME_SCOPE_META_STORAGE_KEY) ?? "{}")).toEqual({});
  });
});
