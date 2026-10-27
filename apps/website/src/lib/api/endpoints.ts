export const API_ENDPOINTS = {
    // Auth endpoints
    AUTH: {
        LOGIN: '/auth/login',
        REGISTER: '/auth/register',
        LOGOUT: '/auth/logout',
        LOGOUT_ALL: '/auth/logout-all',
        REFRESH: '/auth/refresh',
        SESSIONS: '/auth/sessions',
        CREATE_PIN: '/auth/create-pin',
        CHECK_EMAIL: '/auth/check-email',
        CHECK_USERNAME: '/auth/check-username',
        CHECK_PHONE: '/auth/check-phone',
    },

    // Admin invite endpoints
    ADMIN_INVITES: {
        CREATE: '/admin-invites',
        VALIDATE: (token: string) => `/admin-invites/${token}/validate`,
        COMPLETE: (token: string) => `/admin-invites/${token}/complete`,
    },

    // User endpoints
    USERS: {
        ME: '/users/me',
        BY_ID: (id: string) => `/users/${id}`,
        UPDATE: '/users/me',
        PREFERENCES: '/users/me/preferences',
        PREFERRED_CATEGORIES: '/users/me/preferred-categories',
        LEADERBOARD: '/users/leaderboard',
    },

    // Password recovery
    PASSWORD: {
        FORGOT: '/auth/forgot-password',
        VERIFY_OTP: '/auth/verify-otp',
        RESET: '/auth/reset-password',
    },

    // Role & Permission endpoints
    ROLES: {
        LIST: '/roles',
        UPDATE: (id: string) => `/roles/${id}`,
        DELETE: (id: string) => `/roles/${id}`,
    },
    PERMISSIONS: {
        LIST: '/permissions',
    },

    // Category endpoints
    CATEGORIES: {
        LIST: '/categories',
        BY_ID: (id: string) => `/categories/${id}`,
        TREE: '/categories/tree',
        SUBCATEGORIES: '/categories/subcategories',
        TRENDING: '/categories/trending',
        STATS: '/categories/stats',
        CREATE: '/categories',
        UPDATE: (id: string) => `/categories/${id}`,
        DELETE: (id: string) => `/categories/${id}`,
        BATCH_UPDATE: '/categories/batch-update',
    },

    // System Settings endpoints
    SYSTEM_SETTINGS: {
        GET: '/system-settings',
        UPDATE: '/system-settings',
        PUBLIC: '/system-settings/public',
    },

    // App release policy (public + maintenance-exempt)
    APP: {
        VERSION: '/app/version',
    },

    // Contest endpoints
    CONTESTS: {
        PREVIEW: (id: string) => `/contests/${id}/preview`,
    },

    // Dashboard endpoints
    DASHBOARD: {
        SUMMARY: '/dashboard/summary',
        PLAYERS: '/dashboard/players',
        PLAYER_DETAIL: (id: string) => `/dashboard/players/${id}`,
        PLAYER_STATS: '/dashboard/players/stats',
        UPDATE_PLAYER_STATUS: (id: string) => `/dashboard/players/${id}/status`,
        ADMINS: '/dashboard/admins',
        ADMIN_BY_ID: (id: string) => `/dashboard/admins/${id}`,
        UPDATE_ADMIN: (id: string) => `/dashboard/admins/${id}`,
        SUSPEND_ADMIN: (id: string) => `/dashboard/admins/${id}/status`,
        REMOVE_ADMIN: (id: string) => `/dashboard/admins/${id}`,
        ROLES_PERMISSIONS_SUMMARY: '/dashboard/roles-permissions/summary',
    },

    // Dispute endpoints
    DISPUTES: {
        LIST: '/disputes',
        STATS: '/disputes/stats',
        BY_ID: (id: string) => `/disputes/${id}`,
        SEND_MESSAGE: (id: string) => `/disputes/${id}/messages`,
        SETTLE: (id: string) => `/disputes/${id}/settle`,
        RESOLVE: (id: string) => `/disputes/${id}/resolve`,
    },
    // Broadcast endpoints
    BROADCASTS: {
        LIST: '/broadcast',
        CREATE: '/broadcast',
        BY_ID: (id: string) => `/broadcast/${id}`,
        CANCEL: (id: string) => `/broadcast/${id}/cancel`,
        RESCHEDULE: (id: string) => `/broadcast/${id}/reschedule`,
        RECIPIENTS: (id: string) => `/broadcast/${id}/recipients`,
        COUNT: '/broadcast/recipients/count',
        AUDIENCE: '/broadcast/audience',
    },
    // Media endpoints
    MEDIA: {
        UPLOAD: '/media/upload',
    },
} as const;
