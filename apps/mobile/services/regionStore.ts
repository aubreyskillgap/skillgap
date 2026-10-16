type RegionListener = (isRegionBlocked: boolean) => void;

/**
 * Global flag backing the full-screen region block screen (D-12), mirroring
 * `maintenanceStore`'s listener/subscribe shape.
 *
 * STICKY BY CONTRACT: callers only ever set this to `true` — a
 * `REGION_NOT_ALLOWED` response from the API (D-11). It is deliberately NOT
 * cleared by a later successful (200/201) response, because reads stay open and
 * return 200, so an auto-clear would flicker the block screen off (Pitfall 4).
 * The flag clears only on an app restart (or a future explicit re-check).
 */
class RegionStore {
  private regionBlocked: boolean = false;
  private listeners: Set<RegionListener> = new Set();

  setRegionBlocked(value: boolean) {
    if (this.regionBlocked !== value) {
      this.regionBlocked = value;
      this.listeners.forEach((listener) => listener(value));
    }
  }

  getRegionBlocked(): boolean {
    return this.regionBlocked;
  }

  subscribe(listener: RegionListener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const regionStore = new RegionStore();
