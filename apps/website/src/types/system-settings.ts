export type CommissionType = 'percentage' | 'fixed';

export interface SystemSettings {
    id: string;
    
    // Commissions
    platformCommission: number;
    platformCommissionType: 'percentage' | 'fixed';
    refereeCommission: number;
    refereeCommissionType: 'percentage' | 'fixed';
    transferCommission: number;
    transferCommissionType: 'percentage' | 'fixed';
    withdrawCommission: number;
    withdrawCommissionType: 'percentage' | 'fixed';

    // Limits
    minDeposit: number;
    maxDeposit: number;
    minWithdrawal: number;
    maxWithdrawal: number;
    minStake: number;
    maxStake: number;
    minTransfer: number;
    maxTransfer: number;

    // Credentials
    paystackSecretKey: string | null;
    paystackPublicKey: string | null;
    paystackCallbackUrl: string | null;
    
    // Bachs payment gateway (NEW - Phase 1A, matching backend DTO)
    bachsSecretKey: string | null;
    bachsWebhookSecret: string | null;
    bachsEnvironment: 'sandbox' | 'live' | null;
    
    cloudinaryCloudName: string | null;
    cloudinaryApiKey: string | null;
    cloudinaryApiSecret: string | null;

    // General
    currency: string;
    currencyCode: string;
    maintenanceMode: boolean;
    maintenanceMessage: string | null;

    // Region gating (Phase 7) — ISO 3166-1 alpha-2 allow-list + enforcement
    // toggle. An empty list while enabled means allow-all (D-08).
    allowedCountries: string[];
    regionGatingEnabled: boolean;

    // Site contact & social (Phase 6 / plan 06-04) — FLAT, matching the admin
    // `GET /system-settings` row (do NOT overload with the public payload).
    contactPhone: string | null;
    contactEmail: string | null;
    socialX: string | null;
    socialInstagram: string | null;
    socialLinkedin: string | null;
    socialTiktok: string | null;

    // Mobile app release policy (quick task 261026-k07). NULL means "fall back
    // to the APP_* env value"; the dashboard shows blanks and the API resolves
    // the effective value. Dashboard-managed, no redeploy.
    appLatestVersion: string | null;
    appMinimumVersion: string | null;
    appIosUpdateUrl: string | null;
    appAndroidUpdateUrl: string | null;
}

/**
 * NESTED secret-free payload from `GET /system-settings/public` (06-02).
 * Distinct from the flat admin `SystemSettings` (review M3) — one interface
 * must not be overloaded for both endpoints.
 */
export interface PublicSystemSettings {
    contactPhone: string | null;
    contactEmail: string | null;
    socials: {
        x: string | null;
        instagram: string | null;
        linkedin: string | null;
        tiktok: string | null;
    };
    // Quick task 261026-k07 — download URLs only (never the version policy).
    appLinks: {
        ios: string | null;
        android: string | null;
    };
}

export type UpdateSystemSettingsInput = Partial<Omit<SystemSettings, 'id'>>;

/**
 * Quick task 261026-k07 - resolved mobile download links. 
ull means no
 * value is configured/resolvable, so the consumer uses its last-resort constant.
 */
export interface AppDownloadLinks {
    ios: string | null;
    android: string | null;
}
