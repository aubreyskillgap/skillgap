'use client';

import { User } from '@/types/auth';

const USER_KEY = 'skillgap_user_data';

/**
 * Persistent storage for user data in localStorage
 */
export class UserStorage {
    /**
     * Store user data
     */
    static setUser(user: User): void {
        if (typeof window === 'undefined') return;
        try {
            localStorage.setItem(USER_KEY, JSON.stringify(user));
        } catch (error) {
            console.error('Failed to store user data:', error);
        }
    }

    /**
     * Get user data
     */
    static getUser(): User | null {
        if (typeof window === 'undefined') return null;
        try {
            const data = localStorage.getItem(USER_KEY);
            return data ? JSON.parse(data) : null;
        } catch (error) {
            console.error('Failed to get user data:', error);
            return null;
        }
    }

    /**
     * Clear user data
     */
    static clearUser(): void {
        if (typeof window === 'undefined') return;
        try {
            localStorage.removeItem(USER_KEY);
        } catch (error) {
            console.error('Failed to clear user data:', error);
        }
    }
}
