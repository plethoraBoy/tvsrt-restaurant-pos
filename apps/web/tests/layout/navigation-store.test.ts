import { beforeEach, describe, expect, it } from "vitest";
import {
  NAVIGATION_STATE_STORAGE_KEY,
  navigationStateForTests,
  useNavigationStore,
} from "@/store/navigationStore";

describe("persisted navigation state", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useNavigationStore.setState({
      hydrated: false,
      collapsed: false,
      expanded: {},
      layout: "standard",
      mobileMode: "bottom",
      surface: "solid",
      favorites: [],
      pinned: [],
      recent: [],
    });
  });

  it("sanitizes invalid persisted preferences on hydrate", () => {
    window.localStorage.setItem(
      NAVIGATION_STATE_STORAGE_KEY,
      JSON.stringify({
        collapsed: "yes",
        expanded: { service: true, broken: "no" },
        layout: "unknown",
        mobileMode: "unknown",
        surface: "translucent",
        favorites: ["pos", "pos", 42],
        pinned: "orders",
        recent: ["orders", "pos", "orders"],
      }),
    );

    useNavigationStore.getState().hydrate();
    expect(navigationStateForTests()).toEqual({
      collapsed: false,
      expanded: { service: true },
      layout: "standard",
      mobileMode: "bottom",
      surface: "solid",
      favorites: ["pos"],
      pinned: [],
      recent: ["orders", "pos"],
    });
  });

  it("persists layout changes and forces compact collapse / expanded open", () => {
    const store = useNavigationStore.getState();
    store.setLayout("compact");
    expect(navigationStateForTests().layout).toBe("compact");
    expect(navigationStateForTests().collapsed).toBe(true);

    useNavigationStore.getState().setLayout("expanded");
    expect(navigationStateForTests().layout).toBe("expanded");
    expect(navigationStateForTests().collapsed).toBe(false);

    const raw = window.localStorage.getItem(NAVIGATION_STATE_STORAGE_KEY);
    expect(raw).toContain('"layout":"expanded"');
  });

  it("persists the navigation surface preference", () => {
    useNavigationStore.getState().setSurface("transparent");
    expect(navigationStateForTests().surface).toBe("transparent");
    expect(window.localStorage.getItem(NAVIGATION_STATE_STORAGE_KEY)).toContain(
      '"surface":"transparent"',
    );

    useNavigationStore.getState().setSurface("solid");
    expect(navigationStateForTests().surface).toBe("solid");
  });

  it("keeps favorites, pinned pages and recents stable and deduplicated", () => {
    const store = useNavigationStore.getState();
    store.toggleFavorite("pos");
    store.toggleFavorite("orders");
    store.toggleFavorite("pos");
    store.togglePinned("kitchen");
    store.recordVisit("orders");
    store.recordVisit("pos");
    store.recordVisit("orders");

    const state = navigationStateForTests();
    expect(state.favorites).toEqual(["orders"]);
    expect(state.pinned).toEqual(["kitchen"]);
    expect(state.recent).toEqual(["orders", "pos"]);

    store.resetPersonal();
    expect(navigationStateForTests().favorites).toEqual([]);
    expect(navigationStateForTests().pinned).toEqual([]);
    expect(navigationStateForTests().recent).toEqual([]);
  });

  it("remembers collapsed group state", () => {
    useNavigationStore.getState().toggleSection("inventory");
    expect(navigationStateForTests().expanded.inventory).toBe(false);
    useNavigationStore.getState().toggleSection("inventory");
    expect(navigationStateForTests().expanded.inventory).toBe(true);
  });
});
