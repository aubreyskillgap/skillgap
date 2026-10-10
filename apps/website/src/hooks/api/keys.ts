export const queryKeys = {
    auth: {
        all: ['auth'] as const,
        currentUser: ['auth', 'currentUser'] as const,
        sessions: (page?: number) => ['auth', 'sessions', { page }] as const,
    },
    users: {
        all: ['users'] as const,
        me: ['users', 'me'] as const,
        leaderboard: ['users', 'leaderboard'] as const,
        byId: (id: string) => ['users', id] as const,
        preferences: ['users', 'preferences'] as const,
    },
    categories: {
        all: ['categories'] as const,
        lists: () => ['categories', 'list'] as const,
        list: (filters?: any) => ['categories', 'list', filters] as const,
        detail: (id: string) => ['categories', 'detail', id] as const,
        stats: ['categories', 'stats'] as const,
        tree: ['categories', 'tree'] as const,
        trending: ['categories', 'trending'] as const,
        subcategories: ['categories', 'subcategories'] as const,
    },
    notifications: {
        all: ['notifications'] as const,
        list: (filters?: any) => ['notifications', 'list', filters] as const,
    },
    roles: {
        all: ['roles'] as const,
        list: (filters?: any) => ['roles', 'list', filters] as const,
    },
    permissions: {
        all: ['permissions'] as const,
        list: (filters?: any) => ['permissions', 'list', filters] as const,
    },
    adminInvites: {
        all: ['adminInvites'] as const,
        validate: (token: string) => ['adminInvites', 'validate', token] as const,
    },
    systemSettings: {
        all: ['systemSettings'] as const,
        detail: ['systemSettings', 'detail'] as const,
    },
    dashboard: {
        summary: ['dashboard', 'summary'] as const,
        admins: (filters?: any) => ['dashboard', 'admins', filters] as const,
        adminDetail: (id: string) => ['dashboard', 'admins', id] as const,
        adminsAll: ['dashboard', 'admins'] as const,
        rolesPermissionsSummary: ['dashboard', 'roles-permissions-summary'] as const,
    },
    disputes: {
        all: ['disputes'] as const,
        list: (filters?: any) => ['disputes', 'list', filters] as const,
        detail: (id: string) => ['disputes', 'detail', id] as const,
        stats: ['disputes', 'stats'] as const,
    },
    players: {
        all: ['players'] as const,
        list: (filters?: any) => ['players', 'list', filters] as const,
        detail: (id: string) => ['players', 'detail', id] as const,
        stats: ['players', 'stats'] as const,
    },
    broadcasts: {
        all: ['broadcasts'] as const,
        list: (filters?: any) => ['broadcasts', 'list', filters] as const,
        detail: (id: string) => ['broadcasts', 'detail', id] as const,
        count: (filters?: any) => ['broadcasts', 'count', filters] as const,
        audienceUsers: (filters?: any) => ['broadcasts', 'audience', filters] as const,
    },
} as const;
