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
    cloudinaryCloudName: string | null;
    cloudinaryApiKey: string | null;
    cloudinaryApiSecret: string | null;

    // General
    currency: string;
    currencyCode: string;
    maintenanceMode: boolean;
    maintenanceMessage: string | null;
}

export type UpdateSystemSettingsInput = Partial<Omit<SystemSettings, 'id'>>;
