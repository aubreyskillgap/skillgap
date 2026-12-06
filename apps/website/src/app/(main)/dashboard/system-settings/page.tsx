'use client';

import { useEffect } from 'react';
import { useForm, Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useSystemSettings, useUpdateSystemSettings } from '@/hooks/api/queries/use-system-settings';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Save } from 'lucide-react';
import CommissionField from './_components/commission-field';
import SiteContactSocialCard from './_components/site-contact-social-card';
import RegionGatingCard from './_components/region-gating-card';
import MobileAppReleaseCard from './_components/mobile-app-release-card';
import Loader from './_components/loader';

/**
 * Optional-field validators with UI-SPEC error copy. Each accepts an empty
 * string (partial fills allowed) and rejects an invalid non-empty value with
 * the exact message; a plain `.optional().or(z.literal(''))` union would lose
 * the custom message.
 */
const phoneSchema = z.string().refine(
  (v) => v === '' || /^[+\d][\d\s]{6,}$/.test(v),
  { message: 'Enter a valid phone number, e.g. +234 90 3972 8166' },
);
const emailSchema = z.string().refine(
  (v) => v === '' || z.string().email().safeParse(v).success,
  { message: 'Enter a valid email address.' },
);
const httpsUrlSchema = z.string().refine(
  (v) => {
    if (v === '') return true;
    try {
      return new URL(v).protocol === 'https:';
    } catch {
      return false;
    }
  },
  { message: 'Enter a full URL starting with https://' },
);

/**
 * Quick task 261026-k07 - mobile release policy validators.
 *
 * Blanks are valid (they persist NULL and fall back to the server's APP_*
 * default). Versions follow the mobile comparator: numeric segments with an
 * optional leading v; pre-release/build suffixes are tolerated.
 */
const versionSchema = z.string().refine(
  (v) => v === '' || /^[vV]?\d+(\.\d+){0,3}([+-][0-9A-Za-z.-]+)?$/.test(v),
  { message: 'Enter a version like 1, 1.2, or 1.2.3 (optional leading v)' },
);

/** Numeric-segment compare: 1.10.0 > 1.9.0, and 1.2 == 1.2.0. */
function compareAppVersions(a: string, b: string): number {
  const segments = (value: string) =>
    (value
      .replace(/^v/i, '')
      .split(/[+-]/)[0] ?? '')
      .split('.')
      .map((part) => Number.parseInt(part, 10) || 0);
  const left = segments(a);
  const right = segments(b);
  const length = Math.max(left.length, right.length);

  for (let i = 0; i < length; i += 1) {
    const x = left[i] ?? 0;
    const y = right[i] ?? 0;
    if (x !== y) {
      return x > y ? 1 : -1;
    }
  }

  return 0;
}

const formSchema = z.object({
  // Commission settings
  platformCommission: z.coerce.number().min(0),
  platformCommissionType: z.enum(['percentage', 'fixed']),
  refereeCommission: z.coerce.number().min(0),
  refereeCommissionType: z.enum(['percentage', 'fixed']),
  transferCommission: z.coerce.number().min(0),
  transferCommissionType: z.enum(['percentage', 'fixed']),
  withdrawCommission: z.coerce.number().min(0),
  withdrawCommissionType: z.enum(['percentage', 'fixed']),

  // Amount limits
  minDeposit: z.coerce.number().min(0),
  maxDeposit: z.coerce.number().min(0),
  minWithdrawal: z.coerce.number().min(0),
  maxWithdrawal: z.coerce.number().min(0),
  minStake: z.coerce.number().min(0),
  maxStake: z.coerce.number().min(0),
  minTransfer: z.coerce.number().min(0),
  maxTransfer: z.coerce.number().min(0),

  // Paystack credentials (DEPRECATED - kept for rollback)
  paystackSecretKey: z.string().optional(),
  paystackPublicKey: z.string().optional(),
  paystackCallbackUrl: z.string().optional(),

  // Bachs credentials (NEW - primary gateway)
  bachsSecretKey: z.string().optional(),
  bachsPublicKey: z.string().optional(),
  bachsWebhookSecret: z.string().optional(),
  bachsEnvironment: z.enum(['sandbox', 'live']).optional(),
  supportedCurrencies: z.array(z.string()).default(['NGN']),
  
  // Feature flags for zero-downtime migration
  useBachsForDeposits: z.boolean().default(false),
  useBachsForWithdrawals: z.boolean().default(false),
  bachsRolloutPercentage: z.coerce.number().min(0).max(100).default(0),

  // Cloudinary credentials
  cloudinaryCloudName: z.string().optional(),
  cloudinaryApiKey: z.string().optional(),
  cloudinaryApiSecret: z.string().optional(),

  // General settings
  currency: z.string(),
  currencyCode: z.string(),
  maintenanceMode: z.boolean(),
  maintenanceMessage: z.string().optional(),

  // Site contact & social (Phase 6 / plan 06-04)
  contactPhone: phoneSchema,
  contactEmail: emailSchema,
  socialX: httpsUrlSchema,
  socialInstagram: httpsUrlSchema,
  socialLinkedin: httpsUrlSchema,
  socialTiktok: httpsUrlSchema,

  // Region gating (Phase 7 / plan 07-03, D-07) — ISO 3166-1 alpha-2 allow-list.
  // The page posts ALL fields on save, so a field missing here breaks the save
  // (Pitfall 9).
  allowedCountries: z.array(z.string().regex(/^[A-Z]{2}$/)).default([]),
  regionGatingEnabled: z.boolean(),

  // Mobile app release policy (quick task 261026-k07). The page posts ALL
  // fields on save, so a field missing here breaks the save (Pitfall 9).
  appLatestVersion: versionSchema,
  appMinimumVersion: versionSchema,
  appIosUpdateUrl: httpsUrlSchema,
  appAndroidUpdateUrl: httpsUrlSchema,
}).superRefine((values, ctx) => {
  // Fast feedback: the API re-checks min<=latest against the merged DB+env
  // policy (a partial PUT or an env-derived counterpart bypasses this).
  if (
    values.appLatestVersion !== '' &&
    values.appMinimumVersion !== '' &&
    compareAppVersions(values.appMinimumVersion, values.appLatestVersion) > 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['appMinimumVersion'],
      message: 'Minimum supported version cannot be higher than the latest version',
    });
  }
});

export type FormValues = z.infer<typeof formSchema>;

export default function SystemSettingsPage() {
  const { data: settings, isLoading } = useSystemSettings();
  const updateMutation = useUpdateSystemSettings();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema) as any,
    defaultValues: {
      platformCommission: 3,
      platformCommissionType: 'percentage',
      refereeCommission: 2,
      refereeCommissionType: 'percentage',
      transferCommission: 0,
      transferCommissionType: 'percentage',
      withdrawCommission: 0,
      withdrawCommissionType: 'percentage',
      minDeposit: 100,
      maxDeposit: 10000000,
      minWithdrawal: 1000,
      maxWithdrawal: 500000,
      minStake: 1000,
      maxStake: 10000000,
      minTransfer: 100,
      maxTransfer: 10000000,
      paystackSecretKey: '',
      paystackPublicKey: '',
      paystackCallbackUrl: '',
      cloudinaryCloudName: '',
      cloudinaryApiKey: '',
      cloudinaryApiSecret: '',
      currency: '₦',
      currencyCode: 'NGN',
      maintenanceMode: false,
      maintenanceMessage: 'We are currently undergoing maintenance. Please check back later.',
      contactPhone: '',
      contactEmail: '',
      socialX: '',
      socialInstagram: '',
      socialLinkedin: '',
      socialTiktok: '',
      allowedCountries: [],
      regionGatingEnabled: false,
      appLatestVersion: '',
      appMinimumVersion: '',
      appIosUpdateUrl: '',
      appAndroidUpdateUrl: '',
    },
  });

  useEffect(() => {
    if (settings) {
      form.reset({
        ...settings,
        paystackSecretKey: settings.paystackSecretKey || '',
        paystackPublicKey: settings.paystackPublicKey || '',
        paystackCallbackUrl: settings.paystackCallbackUrl || '',
        bachsSecretKey: settings.bachsSecretKey || '',
        bachsWebhookSecret: settings.bachsWebhookSecret || '',
        bachsEnvironment: settings.bachsEnvironment || 'sandbox',
        cloudinaryCloudName: settings.cloudinaryCloudName || '',
        cloudinaryApiKey: settings.cloudinaryApiKey || '',
        cloudinaryApiSecret: settings.cloudinaryApiSecret || '',
        maintenanceMessage: settings.maintenanceMessage || '',
        contactPhone: settings.contactPhone || '',
        contactEmail: settings.contactEmail || '',
        socialX: settings.socialX || '',
        socialInstagram: settings.socialInstagram || '',
        socialLinkedin: settings.socialLinkedin || '',
        socialTiktok: settings.socialTiktok || '',
        allowedCountries: settings.allowedCountries ?? [],
        regionGatingEnabled: settings.regionGatingEnabled ?? false,
        appLatestVersion: settings.appLatestVersion || '',
        appMinimumVersion: settings.appMinimumVersion || '',
        appIosUpdateUrl: settings.appIosUpdateUrl || '',
        appAndroidUpdateUrl: settings.appAndroidUpdateUrl || '',
      });
    }
  }, [settings, form]);

  const onSubmit = (values: FormValues) => {
    updateMutation.mutate(values);
  };

  if (isLoading) {
    return (
      <Loader />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">System Settings</h1>
        <p className="text-muted-foreground">Manage platform-wide configuration and credentials.</p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit as any)} className="space-y-6">
          
          {/* COMMISSION SETTINGS */}
          <Card>
            <CardHeader>
              <CardTitle>Commission Fees</CardTitle>
              <CardDescription>Configure the fees charged for various platform actions.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6 sm:grid-cols-2">
              <CommissionField
                control={form.control}
                watch={form.watch}
                setValue={form.setValue}
                getValues={form.getValues}
                name="platformCommission"
                typeMenuName="platformCommissionType"
                label="Platform Commission (Games)"
              />
              <CommissionField
                control={form.control}
                watch={form.watch}
                setValue={form.setValue}
                getValues={form.getValues}
                name="refereeCommission"
                typeMenuName="refereeCommissionType"
                label="Referee Commission (Games)"
              />
              <CommissionField
                control={form.control}
                watch={form.watch}
                setValue={form.setValue}
                getValues={form.getValues}
                name="transferCommission"
                typeMenuName="transferCommissionType"
                label="Internal Transfer Fee"
              />
              <CommissionField
                control={form.control}
                watch={form.watch}
                setValue={form.setValue}
                getValues={form.getValues}
                name="withdrawCommission"
                typeMenuName="withdrawCommissionType"
                label="Withdrawal Fee"
              />
            </CardContent>
          </Card>

          {/* AMOUNT LIMITS */}
          <Card>
            <CardHeader>
              <CardTitle>Transaction Limits</CardTitle>
              <CardDescription>Set the minimum and maximum amounts for financial transactions.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <h4 className="text-sm font-semibold text-muted-foreground">Deposit Limits</h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="minDeposit" render={({ field }) => (
                    <FormItem><FormLabel>Min Deposit</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="maxDeposit" render={({ field }) => (
                    <FormItem><FormLabel>Max Deposit</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
              </div>
              <div className="space-y-4">
                <h4 className="text-sm font-semibold text-muted-foreground">Withdrawal Limits</h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="minWithdrawal" render={({ field }) => (
                    <FormItem><FormLabel>Min Withdrawal</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="maxWithdrawal" render={({ field }) => (
                    <FormItem><FormLabel>Max Withdrawal</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
              </div>
              <div className="space-y-4">
                <h4 className="text-sm font-semibold text-muted-foreground">Staking Limits (Games)</h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="minStake" render={({ field }) => (
                    <FormItem><FormLabel>Min Stake</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="maxStake" render={({ field }) => (
                    <FormItem><FormLabel>Max Stake</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
              </div>
              <div className="space-y-4">
                <h4 className="text-sm font-semibold text-muted-foreground">Transfer Limits</h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="minTransfer" render={({ field }) => (
                    <FormItem><FormLabel>Min Transfer</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="maxTransfer" render={({ field }) => (
                    <FormItem><FormLabel>Max Transfer</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* API CREDENTIALS */}
          <div className="grid gap-6 sm:grid-cols-2">
            {/* Paystack */}
            <Card>
              <CardHeader>
                <CardTitle>Paystack Integration</CardTitle>
                <CardDescription>Credentials for processing payments.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField control={form.control} name="paystackPublicKey" render={({ field }) => (
                  <FormItem><FormLabel>Public Key</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="paystackSecretKey" render={({ field }) => (
                  <FormItem><FormLabel>Secret Key (Encrypted)</FormLabel><FormControl><Input type="password" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="paystackCallbackUrl" render={({ field }) => (
                  <FormItem><FormLabel>Callback URL</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </CardContent>
            </Card>

            {/* Bachs */}
            <Card>
              <CardHeader>
                <CardTitle>Bachs Integration</CardTitle>
                <CardDescription>Credentials for payout processing.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField control={form.control} name="bachsSecretKey" render={({ field }) => (
                  <FormItem><FormLabel>Secret Key (Encrypted)</FormLabel><FormControl><Input type="password" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="bachsWebhookSecret" render={({ field }) => (
                  <FormItem><FormLabel>Webhook Secret (Encrypted)</FormLabel><FormControl><Input type="password" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="bachsEnvironment" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Environment</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select environment" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="sandbox">Sandbox</SelectItem>
                        <SelectItem value="live">Live</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
              </CardContent>
            </Card>

            {/* Cloudinary */}
            <Card>
              <CardHeader>
                <CardTitle>Cloudinary Integration</CardTitle>
                <CardDescription>Credentials for image hosting.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField control={form.control} name="cloudinaryCloudName" render={({ field }) => (
                  <FormItem><FormLabel>Cloud Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="cloudinaryApiKey" render={({ field }) => (
                  <FormItem><FormLabel>API Key</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="cloudinaryApiSecret" render={({ field }) => (
                  <FormItem><FormLabel>API Secret (Encrypted)</FormLabel><FormControl><Input type="password" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </CardContent>
            </Card>
          </div>

          {/* GENERAL & MAINTENANCE */}
          <Card>
            <CardHeader>
              <CardTitle>General Configuration</CardTitle>
              <CardDescription>Global display settings and maintenance mode.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="currency" render={({ field }) => (
                    <FormItem><FormLabel>Currency Symbol</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="currencyCode" render={({ field }) => (
                    <FormItem><FormLabel>Currency Code</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
              </div>
              <div className="space-y-6">
                <FormField control={form.control} name="maintenanceMode" render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                    <div className="space-y-0.5">
                      <FormLabel className="text-base">Maintenance Mode</FormLabel>
                      <FormDescription>
                        Disable user access to the app immediately.
                      </FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )} />
                <FormField control={form.control} name="maintenanceMessage" render={({ field }) => (
                  <FormItem><FormLabel>Maintenance Message</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>
            </CardContent>
          </Card>

          {/* SITE CONTACT & SOCIAL */}
          <SiteContactSocialCard control={form.control} />

          {/* REGION GATING */}
          <RegionGatingCard control={form.control} />

          {/* MOBILE APP RELEASE */}
          <MobileAppReleaseCard control={form.control} />

          <div className="flex justify-end pt-4 pb-12">
            <Button type="submit" disabled={updateMutation.isPending} size="lg">
              {updateMutation.isPending ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />}
              Save Configuration
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
