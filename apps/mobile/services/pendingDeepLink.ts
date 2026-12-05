import { create } from "zustand";

/**
 * SHARE-02 / D-02 (login-then-continue): a single pending contest-id store
 * shared by the deep-link intake route (`app/contests/[id].tsx`) and the
 * post-auth consume effect in `app/_layout.tsx`. Mirrors `profileModalStore`.
 */
interface PendingDeepLinkState {
  contestId: string | null;
  set: (id: string) => void;
  consume: () => string | null;
}

export const usePendingDeepLink = create<PendingDeepLinkState>((set, get) => ({
  contestId: null,
  set: (id: string) => set({ contestId: id }),
  consume: () => {
    const id = get().contestId;
    if (id !== null) {
      set({ contestId: null });
    }
    return id;
  },
}));

/** Non-hook accessors for use outside React components. */
export const PendingDeepLink = {
  set: (id: string) => usePendingDeepLink.getState().set(id),
  consume: () => usePendingDeepLink.getState().consume(),
};
