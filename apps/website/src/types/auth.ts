// User-related types
export interface User {
    id: string;
    email: string;
    name: string;
    firstname: string;
    lastname: string;
    username: string;
    phone: string;
    image: string | null;
    backgroundImage: string | null;
    roles: string[];
    permissions: string[];
    status?: string | null;
    statusReason?: string | null;
    deletedAt?: string | null;
    preferences?: {
        openToContest: boolean;
        darkMode: boolean;
    };
}

// Auth response types
export interface AuthResponse {
    access_token: string;
    refresh_token: string;
    user: User;
}

export interface LoginCredentials {
    email: string;
    password: string;
    pin?: string;
    source?: string;
}

export interface RegisterData {
    firstname: string;
    lastname: string;
    email: string;
    username: string;
    phone: string;
    password: string;
    confirmPassword: string;
}

// Session types
export interface UserSession {
    id: string;
    userId: string;
    device: string | null;
    ipAddress: string | null;
    createdAt: string;
    updatedAt: string;
}

// API response wrapper
export interface ApiResponse<T = any> {
    success?: boolean;
    data?: T;
    message?: string;
    error?: string;
    statusCode?: number;
}

// Auth context state
export interface AuthContextState {
    user: User | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    login: (credentials: LoginCredentials) => Promise<void>;
    logout: () => Promise<void>;
    setAuthData: (data: AuthResponse) => void;
    refreshUser: () => Promise<void>;
}

// Token storage
export interface TokenPair {
    accessToken: string;
    refreshToken: string;
}
