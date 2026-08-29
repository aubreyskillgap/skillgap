import { create } from "zustand";

interface ProfileModalState {
  isVisible: boolean;
  userId: string | null;
  showProfile: (userId: string) => void;
  hideProfile: () => void;
}

export const useProfileModalStore = create<ProfileModalState>((set) => ({
  isVisible: false,
  userId: null,
  showProfile: (userId: string) => set({ isVisible: true, userId }),
  hideProfile: () => set({ isVisible: false, userId: null }),
}));
