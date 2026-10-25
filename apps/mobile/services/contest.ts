import { Share } from "react-native";
import { PaginatedResult } from "@/types/apiResponse";
import { API, ApiErrorCodes } from "./api";
import { Logger } from "./logger";

type ContestState = "pending" | "active" | "voting" | "completed" | "cancelled" | "disputed";

export interface IContestParticipant {
  id: string;
  contestId: string;
  userId: string;
  teamId?: string | null;
  stakeHeld: number;
  status: "pending" | "accepted" | "declined" | "refunded";
  joinedAt: string;
  user?: {
    id: string;
    username: string;
    firstname: string;
    lastname: string;
    image: string | null;
  };
}

export interface IContestVote {
  id: string;
  contestId: string;
  voterId: string;
  selectedWinnerId: string;
  createdAt: string;
  voter?: {
    id: string;
    username: string;
    image: string | null;
  };
}

export interface IContestCategory {
  id: string;
  name: string;
  image: string | null;
  description: string;
  parentId?: string | null;
  children?: IContestCategory[];
  isTeamBased?: boolean;
  mode?: 'online' | 'offline' | 'both';
}

export interface ITrendingCategory {
  id: string; 
  name: string;
  image: string | null;
  description: string;
  contests: number;
  users: number;
}

export interface IContest {
  id: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  hostId: string;
  opponentId: string | null;
  refereeId: string | null;
  isGroup: boolean;
  isOnline: boolean;
  isOpen: boolean;
  hashtags: string[];
  stake: number;
  escrowTotal: number;
  settled: boolean;
  winnerId: string | null;
  state: ContestState;
  game?: string;
  fee?: number;
  pendingRefereeEmail?: string;
  category?: {
    id: string;
    name: string;
    image: string | null;
    description: string;
    parentId: string | null;
  };
  host: {
    id: string;
    firstname: string;
    lastname: string;
    username: string;
    image: string | null;
    wins: number;
    losses: number;
  };
  opponent: {
    id: string;
    firstname: string;
    lastname: string;
    username: string;
    image: string | null;
    wins: number;
    losses: number;
  } | null;
  referee?: {
    id: string;
    firstname: string;
    lastname: string;
    username: string;
    image: string | null;
  } | null;
  participants?: IContestParticipant[];
  hiddenBy?: string[];
  isTeamBased: boolean;
  teams?: IContestTeam[];
  refereeStatus?: "pending" | "accepted" | "declined";
  winnerTeamId?: string | null;
  votingStartedAt?: string | null;
  votes?: IContestVote[];
  dispute?: IDispute | null;
  /** D-07 / SHARE-01: server-assembled canonical plural share link. */
  shareUrl?: string;
}

/**
 * D-05: a contest is shareable only while non-terminal. Terminal contests
 * (`completed`/`cancelled` or `settled`) must not expose a share affordance.
 */
export const isShareable = (contest: IContest): boolean =>
  contest.state !== "completed" &&
  contest.state !== "cancelled" &&
  !contest.settled;

/**
 * Public website origin used when the server did not send a `shareUrl`
 * (e.g. an API image that predates D-07/SHARE-01). Driven by
 * `EXPO_PUBLIC_WEBSITE_URL` so a build pointed at staging shares staging
 * links instead of silently falling back to the production origin.
 * Production default is kept for builds that do not set the variable.
 */
const WebsiteBaseUrl = (
  process.env.EXPO_PUBLIC_WEBSITE_URL || "https://skillgap.co"
).replace(/\/+$/, "");

/**
 * D-06: the fixed share message + the canonical PLURAL URL. Prefers the
 * server-assembled `shareUrl` (the source of truth) and falls back to a
 * client-built plural path — never the singular `/contest/` (T-06-14).
 */
export const shareContest = async (contest: IContest): Promise<void> => {
  const url = contest.shareUrl || `${WebsiteBaseUrl}/contests/${contest.id}`;
  try {
    await Share.share({
      message: `Come play this contest on Skillgap: ${url}`,
      url,
      title: "Share this contest",
    });
  } catch (e) {
    Logger.error(e);
  }
};

export interface IContestChatMessage {
  id: string;
  contestId: string;
  userId: string | null;
  message: string | null;
  attachments: string[];
  replyToId: string | null;
  createdAt: string;
  user?: {
    id: string;
    username: string;
    image: string | null;
    roles?: string[];
  };
  replyTo?: IContestChatMessage | null;
}

export interface IDisputeMessage {
  id: string;
  disputeId: string;
  userId: string | null;
  message: string;
  evidence: string[];
  createdAt: string;
  user?: {
    id: string;
    username: string;
    firstname: string;
    lastname: string;
    image: string | null;
  };
}

export interface IDispute {
  id: string;
  contestId: string;
  hostId: string;
  opponentId: string;
  game: string;
  description: string;
  imageUrl?: string | null;
  status: string;
  settled: boolean;
  reason?: string | null;
  votes?: string | null;
  createdAt: string;
  updatedAt: string;
  messages?: IDisputeMessage[];
}

export interface IContestTeam {
  id: string;
  teamName: string;
  teamIndex: number;
  captainId: string | null;
  captain?: {
    id: string;
    username: string;
    firstname: string;
    lastname: string;
    image: string | null;
  };
  participants: IContestParticipant[];
}

export interface ICreateContestPayload {
  stake: number;
  description?: string;
  game?: string;
  categoryId?: string;
  opponentId?: string;
  isOpen?: boolean;
  isGroup?: boolean;
  isOnline?: boolean;
  hashtags?: string[];
  refereeTag?: string;
  refereeEmail?: string;
  opponentIds?: string[];
  isTeamBased?: boolean;
  teams?: ITeamPayload[];
}

export interface ITeamPayload {
  name?: string;
  captainId?: string;
  memberIds: string[];
}

export class Contest {
  static getCategories = (parentId?: string | null, mode?: 'online' | 'offline' | 'both') => {
    let url = parentId
      ? `/categories?parentId=${parentId}`
      : `/categories?parentId=root`;

    if (mode) {
      url += `&mode=${mode}&limit=100`;
    } else {
      url += `&limit=100`;
    }

    return API.GET(url)
      .then(async (response) => {
        if (response.success && response.data) {
          if (Array.isArray(response.data)) {
            return response.data as IContestCategory[];
          }
          if (response.data.data && Array.isArray(response.data.data)) {
            return response.data.data as IContestCategory[];
          }
        }
        return [] as IContestCategory[];
      })
      .catch((err) => {
        Logger.error(err);
        return [] as IContestCategory[];
      });
  };

  static getTrendingCategories = () => {
    return API.GET(`/categories/trending`)
      .then(async (response) => {
        if (response.success && Array.isArray(response.data)) {
          return response.data as ITrendingCategory[];
        }
        return [] as ITrendingCategory[];
      })
      .catch((err) => {
        Logger.error(err);
        return [] as ITrendingCategory[];
      });
  };

  static getSubcategories = () => {
    return API.GET(`/categories/subcategories`)
      .then(async (response) => {
        if (response.success && Array.isArray(response.data)) {
          return response.data as IContestCategory[];
        }
        return [] as IContestCategory[];
      })
      .catch((err) => {
        Logger.error(err);
        return [] as IContestCategory[];
      });
  };

  static getMyContests = (page: number = 1, limit: number = 15): Promise<PaginatedResult<IContest>> => {
    const url = `/contests/my-contests?page=${page}&limit=${limit}`;

    return API.GET(url)
      .then(async (response) => {
        if (response.success && response.data) {
          return response.data as PaginatedResult<IContest>;
        }
        return { 
          data: [] as IContest[], 
          meta: { 
            total: 0, 
            perPage: limit, 
            currentPage: page, 
            lastPage: 0, 
            from: null, 
            to: null 
          },
          links: { first: 1, last: 0, prev: null, next: null }
        };
      })
      .catch((err) => {
        Logger.error(err);
        return { 
          data: [] as IContest[], 
          meta: { 
            total: 0, 
            perPage: limit, 
            currentPage: page, 
            lastPage: 0, 
            from: null, 
            to: null 
          },
          links: { first: 1, last: 0, prev: null, next: null }
        };
      });
  };

  static getOpenContests = (
    page: number = 1,
    categoryId?: string | null,
    limit: number = 20,
    trending: boolean = false
  ): Promise<PaginatedResult<IContest>> => {
    let url = `/contests?page=${page}&limit=${limit}${
      trending ? "&trending=true" : ""
    }`;
    if (categoryId) {
      url += `&categoryId=${categoryId}`;
    }

    return API.GET(url)
      .then(async (response) => {
        if (response.success && response.data) {
          return response.data as PaginatedResult<IContest>;
        }
        return { 
          data: [] as IContest[], 
          meta: { total: 0, perPage: limit, currentPage: 1, lastPage: 0, from: null, to: null },
          links: { first: 1, last: 0, prev: null, next: null }
        };
      })
      .catch((err) => {
        Logger.error(err);
        return { 
          data: [] as IContest[], 
          meta: { total: 0, perPage: limit, currentPage: 1, lastPage: 0, from: null, to: null },
          links: { first: 1, last: 0, prev: null, next: null }
        };
      });
  };

  static getHighestStakeContests = (categoryId?: string | null) => {
    const query = categoryId ? `?categoryId=${categoryId}` : "";
    const url = `/contests/highest-stakes${query}`;

    return API.GET(url)
      .then(async (response) => {
        if (response.success && response.data) {
          if (Array.isArray(response.data)) {
            return response.data as IContest[];
          }
          if (response.data.data && Array.isArray(response.data.data)) {
            return response.data.data as IContest[];
          }
        }
        return [] as IContest[];
      })
      .catch((err) => {
        Logger.error(err);
        return [] as IContest[];
      });
  };

  static createContest = (payload: ICreateContestPayload) => {
    try {
      return API.POST("/contests", payload)
        .then(async (response) => {
          let reply: {
            success: boolean;
            error: string;
            data: IContest | null;
          } = {
            success: false,
            error: "",
            data: null,
          };

          if (response.success && response.data) {
            reply.success = true;
            reply.data = response.data as IContest;
            return reply;
          }

          reply.error = response.message || "Something went wrong, please try again";
          return reply;
        })
        .catch((err) => {
          Logger.error(err);
          return {
            success: false,
            error: err.message || "Something went wrong, please try again.",
            data: null,
          };
        });
    } catch (e) {
      Logger.error(e);
      return {
        success: false,
        error: "Something went wrong, please try again.",
        data: null,
      };
    }
  };

  static getContest = (contestId: string) => {
    const url = `/contests/${contestId}`;
    return API.GET(url)
      .then(async (response) => {
        if (response.success && response.data) {
          return response.data as IContest;
        }
        return null;
      })
      .catch((err) => {
        Logger.error(err);
        return null;
      });
  };

  static acceptContest = (contestId: string) => {
    const url = `/contests/${contestId}/accept`;
    return API.POST(url, {})
      .then(async (response) => {
        return response.success;
      })
      .catch((err) => {
        Logger.error(err);
        return false;
      });
  };

  static declineContest = (contestId: string) => {
    const url = `/contests/${contestId}/decline`;
    return API.POST(url, {})
      .then(async (response) => {
        return response.success;
      })
      .catch((err) => {
        Logger.error(err);
        return false;
      });
  };

  static cancelContest = (contestId: string) => {
    const url = `/contests/${contestId}`;
    return API.DELETE(url)
      .then(async (response) => {
        return response.success;
      })
      .catch((err) => {
        Logger.error(err);
        return false;
      });
  };

  static startContest = (contestId: string) => {
    const url = `/contests/${contestId}/start`;
    return API.POST(url, {})
      .then(async (response) => {
        return response.success;
      })
      .catch((err) => {
        Logger.error(err);
        return false;
      });
  };

  static joinContest = (contestId: string) => {
    return Contest.acceptContest(contestId);
  };

  static disputeContest = (contestId: string, payload: { description: string, evidence: any[] }) => {
    const url = `/contests/${contestId}/dispute`;
    const formData = new FormData();
    formData.append("description", payload.description);
    
    payload.evidence.forEach((file) => {
      formData.append("evidence", file as any);
    });

    return API.PostFormData(url, formData)
      .then(async (response) => {
        return response.success || !!response.data;
      })
      .catch((err) => {
        Logger.error(err);
        return false;
      });
  };

  static selectContestWinner = (contestId: string, winnerId: string) => {
    const url = `/contests/${contestId}/settle`;
    return API.POST(url, { winnerId })
      .then(async (response) => {
        if (response.success && response.data) {
          return response.data;
        }
        return null;
      })
      .catch((err) => {
        Logger.error(err);
        return null;
      });
  };

  static updateContest = (
    contestId: string,
    payload: Partial<ICreateContestPayload>,
  ) => {
    return API.PATCH(`/contests/${contestId}`, payload)
      .then(async (response: { success: boolean; data: any }) => {
        if (response.success && response.data) {
          return response.data as IContest;
        }
        return null;
      })
      .catch((err: Error) => {
        Logger.error(err);
        return null;
      });
  };

  static acceptRefereeInvite = (contestId: string) => {
    const url = `/contests/${contestId}/referee/accept`;
    return API.POST(url, {})
      .then(async (response) => {
        return response.success;
      })
      .catch((err) => {
        Logger.error(err);
        return false;
      });
  };

  static declineRefereeInvite = (contestId: string) => {
    const url = `/contests/${contestId}/referee/decline`;
    return API.POST(url, {})
      .then(async (response) => {
        return response.success;
      })
      .catch((err) => {
        Logger.error(err);
        return false;
      });
  };

  static submitVote = (contestId: string, selectedWinnerId: string) => {
    const url = `/contests/${contestId}/vote`;
    return API.POST(url, { selectedWinnerId })
      .then(async (response: { success: boolean; data: any }) => {
        if (response.success && response.data) {
          return response.data;
        }
        return null;
      })
      .catch((err) => {
        Logger.error(err);
        return null;
      });
  };

  static getVoteStatus = (contestId: string) => {
    const url = `/contests/${contestId}/votes`;
    return API.GET(url)
      .then(async (response: { success: boolean; data: any }) => {
        if (response.success && response.data) {
          return response.data as {
            contestId: string;
            state: string;
            votingStartedAt: string | null;
            votes: IContestVote[];
            deadline: string | null;
          };
        }
        return null;
      })
      .catch((err) => {
        Logger.error(err);
        return null;
      });
  };

  static getDisputeHistory = (contestId: string) => {
    const url = `/contests/${contestId}/dispute`;
    return API.GET(url)
      .then(async (response: { success: boolean; data: any }) => {
        if (response.success && response.data) {
          return response.data as IDispute;
        }
        return null;
      })
      .catch((err) => {
        Logger.error(err);
        return null;
      });
  };

  static getChatHistory = (contestId: string, page: number = 1) => {
    const url = `/contests/${contestId}/chat?page=${page}`;
    return API.GET(url)
      .then(async (response: { success: boolean; data: any }) => {
        if (response.success && response.data) {
          return response.data as IContestChatMessage[];
        }
        return [];
      })
      .catch((err) => {
        Logger.error(err);
        return [] as IContestChatMessage[];
      });
  };

  static sendChatMessage = (
    contestId: string,
    payload: { message?: string; attachments?: any[]; replyToId?: string },
  ) => {
    const url = `/contests/${contestId}/chat`;
    const formData = new FormData();
    if (payload.message) formData.append("message", payload.message);
    if (payload.replyToId) formData.append("replyToId", payload.replyToId);

    if (payload.attachments && payload.attachments.length > 0) {
      payload.attachments.forEach((file) => {
        // @ts-ignore
        formData.append("attachments", {
          uri: file.uri,
          type: file.type || "image/jpeg",
          name: file.name || `chat-${Date.now()}.jpg`,
        });
      });
    }

    return API.PostFormData(url, formData)
      .then(async (response: { success: boolean; data: any }) => {
        if (response.success && response.data) {
          return response.data as IContestChatMessage;
        }
        throw new Error("Failed to send message");
      })
      .catch((err) => {
        Logger.error(err);
        throw err;
      });
  };

  static sendDisputeMessage = (
    disputeId: string,
    payload: { message?: string; evidence?: any[] },
  ) => {
    const url = `/disputes/${disputeId}/messages`;
    const formData = new FormData();
    formData.append("message", payload.message || "");

    if (payload.evidence && payload.evidence.length > 0) {
      payload.evidence.forEach((file) => {
        // @ts-ignore
        formData.append("evidence", {
          uri: file.uri,
          type: file.type || "image/jpeg",
          name: file.name || `dispute-${Date.now()}.jpg`,
        });
      });
    }

    return API.PostFormData(url, formData)
      .then(async (response: { success: boolean; data: any }) => {
        if (response.success && response.data) {
          return response.data as IDisputeMessage;
        }
        throw new Error("Failed to send message");
      })
      .catch((err) => {
        Logger.error(err);
        throw err;
      });
  };
}
