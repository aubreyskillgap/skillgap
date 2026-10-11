import { getMimeType } from "@/utitlity/image";
import { create } from "zustand";
import { API, ApiErrorCodes } from "./api";
import { Logger } from "./logger";

export interface ILastGame {
  contestId: string;
  categoryName: string | null;
  opponentUsername: string | null;
  state: string;
  outcome?: 'won' | 'lost';
  viewable: boolean;
}

export interface IUserRecord {
  id: string;
  email: string;
  firstname: string;
  lastname: string;
  username: string;
  name: string | null;
  country: string;
  image: string | null;
  backgroundImage: string | null;
  bio: string | null;
  balance: number;
  coinBalance: number;
  isVerified: boolean;
  isOnline: boolean;
  canChangeTag: boolean;
  notification: boolean;
  socials?: {
    twitter: string | null;
    instagram: string | null;
    tikTok: string | null;
    youtube: string | null;
    facebook: string | null;
  };
  usernameUpdateStatus?: {
    updatesRemaining: number;
    nextAvailableAt: string | null;
  };
  wins: number;
  losses: number;
  preferences: {
    openToContest: boolean;
    darkMode: boolean;
  };
  _count?: {
    contests: number;
    disputes: number;
  };
  lastGame?: ILastGame | null;
}

export interface IOtherUserRecord {
  id: string;
  firstname: string;
  lastname: string;
  username: string;
  name: string | null;
  country: string;
  image: string | null;
  backgroundImage: string | null;
  bio: string;
  isOnline: true;
  socials: {
    twitter: string;
    instagram: string;
    tikTok: string;
    youtube: string;
    facebook: string;
  };
  usernameUpdateStatus?: {
    updatesRemaining: number;
    nextAvailableAt: string | null;
  };
  wins: number;
  losses: number;
  coinBalance: number;
  lastGame?: ILastGame | null;
}

export interface ILeaderBoardUser {
  id: string;
  username: string;
  firstname: string;
  lastname: string;
  image: string | null;
  wins: number;
  losses: number;
  coinBalance: number;
}

/**
 * Directory row shape — mirrors the `GET /users/directory` select exactly
 * (D-03). Standalone (does NOT extend `ILeaderBoardUser`) because the
 * directory response omits `coinBalance`.
 */
export interface IDirectoryUser {
  id: string;
  username: string;
  firstname: string;
  lastname: string;
  image: string | null;
  wins: number;
  losses: number;
  isOnline: boolean;
  openToContest: boolean;
}

export interface IDirectoryPage {
  data: IDirectoryUser[];
  meta: {
    nextCursor: string | null;
    hasNextPage: boolean;
  };
}

interface IPreferences {
  openToChallenge: boolean;
  darkMode: boolean;
}

export let SessionUser: IUserRecord | null = null;

let loadingUser = false;

interface SessionState {
  user: IUserRecord | null;
  setUser: (u: IUserRecord | null) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  user: null,
  setUser: (u: IUserRecord | null) => set({ user: u }),
}));

// Sync static SessionUser with reactive Zustand store for legacy support
useSessionStore.subscribe((state) => {
  SessionUser = state.user;
});

export class User {
  static Load = async () => {
    const response = await API.GET("/users/me");
    if (!response.success) {
      throw new Error(response.message || "Failed to load user");
    }
    
    // Map top-level social fields from API to local socials object
    const data = response.data;
    data.socials = {
      twitter: data.twitter || null,
      instagram: data.instagram || null,
      tikTok: data.tikTok || null,
      youtube: data.youtube || null,
      facebook: data.facebook || null,
    };

    SessionUser = data;
    useSessionStore.getState().setUser(SessionUser);
    return data as IUserRecord;
  };

  static getUserById = async (id: string) => {
    const response = await API.GET(`/users/${id}`);
    if (!response.success) {
      throw new Error(response.message || "Failed to fetch user");
    }
    return response.data as IUserRecord;
  };

  static clear = () => {
    SessionUser = null;
  };

  static deleteAccount = async () => {
    if (!SessionUser?.id) return false;
    const response = await API.DELETE("/users/me");
    if (response.success) {
      SessionUser = null;
      useSessionStore.getState().setUser(null);
      return true;
    }
    return false;
  };

  static updatePushToken = async (token: string, platform: string = "unknown") => {
    try {
      const response = await API.PATCH(`/users/push-token`, { token, platform });
      return response.success;
    } catch (e) {
      Logger.error("Failed to update push token", e);
      return false;
    }
  };

  static removePushToken = async (token: string) => {
    try {
      const response = await API.DELETE(`/users/push-token`, { token });
      return response.success;
    } catch (e) {
      Logger.error("Failed to remove push token", e);
      return false;
    }
  };

  static update = async (user: {
    firstname: string;
    lastname: string;
    username: string;
    bio: string;
    twitter?: string;
    instagram?: string;
    youtube?: string;
    tikTok?: string;
    facebook?: string;
  }) => {
    const response = await API.PUT(`/users/${SessionUser?.id}`, user);
    if (response.success && SessionUser) {
      SessionUser.firstname = user.firstname;
      SessionUser.lastname = user.lastname;
      SessionUser.username = user.username;
      SessionUser.bio = user.bio;
      if (!SessionUser.socials) {
        SessionUser.socials = {
          twitter: null,
          instagram: null,
          tikTok: null,
          youtube: null,
          facebook: null,
        };
      }
      SessionUser.socials.twitter = user.twitter || null;
      SessionUser.socials.instagram = user.instagram || null;
      SessionUser.socials.youtube = user.youtube || null;
      SessionUser.socials.tikTok = user.tikTok || null;
      SessionUser.socials.facebook = user.facebook || null;
      useSessionStore.getState().setUser({ ...SessionUser });
    }
    return response;
  };

  static updatePreferences = async (openToContest: boolean, darkMode: boolean) => {
    const response = await API.POST("/users/preferences", {
      openToContest,
      darkMode,
    });
    if (response.success && SessionUser) {
      if (!SessionUser.preferences) {
        SessionUser.preferences = { openToContest: false, darkMode: false };
      }
      SessionUser.preferences.openToContest = openToContest;
      SessionUser.preferences.darkMode = darkMode;
      useSessionStore.getState().setUser({ ...SessionUser });
    }
    return response.success;
  };

  static getUserByTag = (tag: string) => {
    return API.GET(`/users/username/${tag}`)
      .then(async (response) => {
        if (response.success && response.data) {
          return response.data as IOtherUserRecord;
        }
        return null;
      })
      .catch((e) => {
        Logger.error(e);
        return null;
      });
  };

  static searchUsers = (query: string, limit: number = 5) => {
    return API.GET(`/users/search?q=${encodeURIComponent(query)}&limit=${limit}`)
      .then(async (response) => {
        if (response.success && response.data) {
          return response.data as IOtherUserRecord[];
        }
        return [];
      })
      .catch((e) => {
        Logger.error('searchUsers failed', e);
        return [];
      });
  };

  static tagAvailable = (tag: string) => {
    return API.GET(`/auth/check-username?username=${tag}`)
      .then(async (response) => {
        return response.data;
      })
      .catch((e) => {
        Logger.error(e);
        return false;
      });
  };

  static getLeaderboard = async (pagination: any) => {
    const response = await API.GET(`/users/leaderboard?page=${pagination.page}&perPage=${pagination.perPage}`);
    if (!response.success) {
      throw new Error(response.message || "Failed to fetch leaderboard");
    }
    return response.data as ILeaderBoardUser[];
  };

  /**
   * Keyset-paginated player directory (`GET /users/directory`, D-02..D-08).
   * `cursor` is the opaque `meta.nextCursor` from the previous page, or `null`
   * for the first page. Returns the full `{ data, meta }` envelope so the
   * query can drive `getNextPageParam` off `meta.hasNextPage`/`meta.nextCursor`.
   */
  static getDirectory = async (cursor: string | null): Promise<IDirectoryPage> => {
    const response = await API.GET(
      `/users/directory?limit=20${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`,
    );
    if (!response.success) {
      throw new Error(response.message || "Failed to fetch players");
    }
    return response.data as IDirectoryPage;
  };

  static uploadProfileImage = (file: any) => {
    const uri = file.uri;
    const name = uri.split("/").pop();
    const type = getMimeType(uri);

    const formData = new FormData();
    formData.append("profilePhoto", {
      uri,
      name,
      type,
    } as any);

    return API.PutFormData(`/users/${SessionUser?.id}`, formData)
      .then(async (response) => {
        return response?.success ?? false;
      })
      .catch((err) => {
        Logger.error(err);
        return false;
      });
  };

  static uploadCoverImage = (file: any) => {
    const uri = file.uri;
    const name = uri.split("/").pop();
    const type = getMimeType(uri);

    const formData = new FormData();
    formData.append("backgroundPhoto", {
      uri,
      name,
      type,
    } as any);

    return API.PutFormData(`/users/${SessionUser?.id}`, formData)
      .then(async (response) => {
        return response?.success ?? false;
      })
      .catch((err) => {
        Logger.error(err);
        return false;
      });
  };
}
