import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore, type AuthUser } from "@/store/authStore";
import {
  DEFAULT_THEME_BUILDER_CONFIG,
  DEFAULT_THEME_LIBRARY,
  THEME_BUILDER_STORAGE_KEY,
  THEME_PROFILE_META_STORAGE_KEY,
  useThemeBuilderStore,
} from "@/store/themeBuilderStore";
import {
  THEME_PROFILE_CODE,
  THEME_PROFILE_SCHEMA,
  THEME_PROFILE_VERSION,
} from "@/lib/theme/themeProfileApi";

const mocks = vi.hoisted(() => ({
  fetchProfile: vi.fn(),
  saveProfile: vi.fn(),
  canManage: vi.fn(() => true),
}));

vi.mock("@/lib/theme/themeProfileApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/theme/themeProfileApi")>();
  return {
    ...actual,
    canManageThemeProfiles: mocks.canManage,
    fetchThemeProfile: mocks.fetchProfile,
    saveThemeProfile: mocks.saveProfile,
  };
});

const manager: AuthUser = {
  id: "user-1",
  name: "Manager",
  email: "manager@example.com",
  role: "manager",
  permissions: ["settings.manage"],
};

async function run(action: () => Promise<boolean>): Promise<boolean> {
  let result = false;
  await act(async () => {
    result = await action();
  });
  return result;
}

beforeEach(() => {
  localStorage.clear();
  mocks.fetchProfile.mockReset();
  mocks.saveProfile.mockReset();
  mocks.canManage.mockReturnValue(true);

  act(() => {
    useAuthStore.setState({ user: manager });
    useThemeBuilderStore.setState({
      hydrated: false,
      autoSave: true,
      profileStatus: "local",
      profileMessage: null,
      profileId: null,
      profileUpdatedAt: null,
      previewConfig: null,
      previewLibrary: null,
    });
    useThemeBuilderStore.getState().reset();
  });
});

describe("server-shared theme profiles", () => {
  it("refuses both operations without settings.manage", async () => {
    mocks.canManage.mockReturnValue(false);
    const before = useThemeBuilderStore.getState().config;

    expect(await run(() => useThemeBuilderStore.getState().loadSharedProfile())).toBe(false);
    expect(await run(() => useThemeBuilderStore.getState().saveSharedProfile())).toBe(false);
    expect(mocks.fetchProfile).not.toHaveBeenCalled();
    expect(mocks.saveProfile).not.toHaveBeenCalled();
    expect(useThemeBuilderStore.getState().config).toEqual(before);
    expect(useThemeBuilderStore.getState().profileMessage).toContain("settings.manage");
  });

  it("reports load failure without mutating the active workspace", async () => {
    mocks.fetchProfile.mockRejectedValue(new Error("Theme service unavailable"));
    const beforeConfig = useThemeBuilderStore.getState().config;
    const beforeStorage = localStorage.getItem(THEME_BUILDER_STORAGE_KEY);

    expect(await run(() => useThemeBuilderStore.getState().loadSharedProfile())).toBe(false);

    const state = useThemeBuilderStore.getState();
    expect(state.profileStatus).toBe("error");
    expect(state.profileMessage).toContain("Theme service unavailable");
    expect(state.config).toEqual(beforeConfig);
    expect(localStorage.getItem(THEME_BUILDER_STORAGE_KEY)).toBe(beforeStorage);
  });

  it("rejects malformed shared payloads without applying them", async () => {
    mocks.fetchProfile.mockResolvedValue({
      id: "profile-1",
      name: "Workspace",
      code: THEME_PROFILE_CODE,
      payload: { schema: "unknown-schema", version: 1, config: DEFAULT_THEME_BUILDER_CONFIG },
    });
    const before = useThemeBuilderStore.getState().config;

    expect(await run(() => useThemeBuilderStore.getState().loadSharedProfile())).toBe(false);

    expect(useThemeBuilderStore.getState().profileStatus).toBe("error");
    expect(useThemeBuilderStore.getState().config).toEqual(before);
  });

  it("treats a missing profile as a local fallback, not an error", async () => {
    mocks.fetchProfile.mockResolvedValue(null);

    expect(await run(() => useThemeBuilderStore.getState().loadSharedProfile())).toBe(false);

    expect(useThemeBuilderStore.getState().profileStatus).toBe("local");
    expect(useThemeBuilderStore.getState().profileMessage).toContain("No shared profile");
  });

  it("loads and records a valid shared profile", async () => {
    const sharedConfig = { ...DEFAULT_THEME_BUILDER_CONFIG, themeName: "Shared studio theme" };
    mocks.fetchProfile.mockResolvedValue({
      id: "profile-7",
      name: "Theme workspace",
      code: THEME_PROFILE_CODE,
      updatedAt: "2026-11-23T00:00:00.000Z",
      payload: {
        schema: THEME_PROFILE_SCHEMA,
        version: THEME_PROFILE_VERSION,
        config: sharedConfig,
        library: DEFAULT_THEME_LIBRARY,
      },
    });

    expect(await run(() => useThemeBuilderStore.getState().loadSharedProfile())).toBe(true);

    const state = useThemeBuilderStore.getState();
    expect(state.config.themeName).toBe("Shared studio theme");
    expect(state.profileStatus).toBe("server");
    expect(state.profileId).toBe("profile-7");
    expect(state.profileUpdatedAt).toBe("2026-11-23T00:00:00.000Z");
    expect(localStorage.getItem(THEME_PROFILE_META_STORAGE_KEY)).toContain("profile-7");
  });

  it("reports save failure while preserving the workspace and profile identity", async () => {
    mocks.saveProfile.mockRejectedValue(new Error("Forbidden"));
    act(() => {
      useThemeBuilderStore.setState({ profileId: "profile-7" });
      useThemeBuilderStore.getState().update((current) => ({ ...current, themeName: "Unsaved name" }));
    });
    const before = useThemeBuilderStore.getState().config;

    expect(await run(() => useThemeBuilderStore.getState().saveSharedProfile())).toBe(false);

    const state = useThemeBuilderStore.getState();
    expect(state.profileStatus).toBe("error");
    expect(state.profileMessage).toContain("Forbidden");
    expect(state.profileId).toBe("profile-7");
    expect(state.config).toEqual(before);
  });

  it("saves the versioned bundle and stores the returned identity", async () => {
    mocks.saveProfile.mockResolvedValue({
      id: "profile-9",
      name: "Theme workspace",
      code: THEME_PROFILE_CODE,
      updatedAt: "2026-11-24T00:00:00.000Z",
    });
    act(() => {
      useThemeBuilderStore.getState().update((current) => ({ ...current, themeName: "Published theme" }));
    });

    expect(await run(() => useThemeBuilderStore.getState().saveSharedProfile())).toBe(true);

    expect(mocks.saveProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        id: null,
        name: "Published theme",
        payload: expect.objectContaining({
          schema: THEME_PROFILE_SCHEMA,
          version: THEME_PROFILE_VERSION,
        }),
      })
    );
    const state = useThemeBuilderStore.getState();
    expect(state.profileStatus).toBe("server");
    expect(state.profileId).toBe("profile-9");
    expect(localStorage.getItem(THEME_PROFILE_META_STORAGE_KEY)).toContain("profile-9");
  });
});
