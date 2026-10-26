export const queryKeys = {
  auth: {
    login: ["auth", "login"] as const,
    signup: ["auth", "signup"] as const,
    createPin: ["auth", "createPin"] as const,
    user: ["auth", "user"] as const,
    checkEmail: (email: string) => ["auth", "checkEmail", email] as const,
    checkUsername: (username: string) => ["auth", "checkUsername", username] as const,
    checkPhone: (phone: string) => ["auth", "checkPhone", phone] as const,
  },
  app: {
    version: ["app", "version"] as const,
  },
  categories: {
    all: ["categories"] as const,
    list: (parentId?: string | null, mode?: 'online' | 'offline' | 'both') => ["categories", "list", { parentId, mode }] as const,
    subcategories: ["categories", "subcategories"] as const,
    tree: ["categories", "tree"] as const,
    trending: ["categories", "trending"] as const,
  },
  users: {
    me: ["users", "me"] as const,
    profile: (id: string) => ["users", "profile", id] as const,
    preferences: ["users", "me", "preferences"] as const,
    preferredCategories: ["users", "me", "preferredCategories"] as const,
    leaderboard: ["users", "leaderboard"] as const,
    directory: ["users", "directory"] as const,
    search: (query: string) => ["users", "search", query] as const,
  },
  contests: {
    all: ["contests"] as const,
    list: () => [...queryKeys.contests.all, "list"] as const,
    myContests: ["contests", "my-contests"] as const,
    openContests: (categoryId?: string | null) =>
      ["contests", "open", { categoryId }] as const,
    detail: (id: string) => [...queryKeys.contests.all, "detail", id] as const,
    votes: (id: string) => [...queryKeys.contests.all, "votes", id] as const,
    dispute: (id: string) => [...queryKeys.contests.all, "dispute", id] as const,
    highestStakes: (categoryId?: string | null) => 
      [...queryKeys.contests.all, "highest-stakes", { categoryId }] as const,
    chat: (id: string) => [...queryKeys.contests.all, "chat", id] as const,
  },
  notifications: {
    all: ["notifications"] as const,
    list: () => [...queryKeys.notifications.all, "list"] as const,
  },
  rewards: {
    all: ["rewards"] as const,
    active: ["rewards", "active"] as const,
    claimed: ["rewards", "claimed"] as const,
    balance: ["rewards", "balance"] as const,
  },
  blocks: {
    all: ["blocks"] as const,
    list: () => [...queryKeys.blocks.all, "list"] as const,
  },
  chats: {
    all: ["chats"] as const,
    list: () => [...queryKeys.chats.all, "list"] as const,
    messages: (conversationId: string) =>
      [...queryKeys.chats.all, "messages", conversationId] as const,
  },
  payments: {
    all: ["payments"] as const,
    initialize: ["payments", "initialize"] as const,
    verify: (reference: string) => ["payments", "verify", reference] as const,
    info: ["payments", "info"] as const,
    savedAccounts: ["payments", "saved-accounts"] as const,
  },
  transactions: {
    all: ["transactions"] as const,
    list: (type?: string | null, month?: string, category?: string, startDate?: string, endDate?: string) => ["transactions", "list", { type, month, category, startDate, endDate }] as const,
    stats: (month?: string, startDate?: string, endDate?: string) => ["transactions", "stats", { month, startDate, endDate }] as const,
    detail: (id: string) => ["transactions", "detail", id] as const,
  },
  banks: {
    all: ["banks"] as const,
  },
};
