import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';

/**
 * WEB-01/WEB-02 / D-13: the `Site Contact & Social` card on the existing
 * `/dashboard/system-settings` page. Values are saved through the page's single
 * `Save Configuration` submit (`PUT /system-settings`, `manage settings`) — no
 * separate button. Labels/placeholders/helpers mirror the UI-SPEC copy.
 */
export default function SiteContactSocialCard({ control }: { control: any }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Site Contact &amp; Social</CardTitle>
        <CardDescription>
          Phone, email, and social links shown on the public website. Changes go
          live without a redeploy.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 sm:grid-cols-2">
        <FormField
          control={control}
          name="contactPhone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Support Phone</FormLabel>
              <FormControl>
                <Input placeholder="+234 90 3972 8166" {...field} />
              </FormControl>
              <FormDescription>
                Shown in the footer and on the policy page.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="contactEmail"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Contact Email</FormLabel>
              <FormControl>
                <Input placeholder="mail@skillgap.co" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="socialX"
          render={({ field }) => (
            <FormItem>
              <FormLabel>X (Twitter) URL</FormLabel>
              <FormControl>
                <Input placeholder="https://x.com/SkillgapCo" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="socialInstagram"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Instagram URL</FormLabel>
              <FormControl>
                <Input
                  placeholder="https://instagram.com/skillgap.co"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="socialLinkedin"
          render={({ field }) => (
            <FormItem>
              <FormLabel>LinkedIn URL</FormLabel>
              <FormControl>
                <Input
                  placeholder="https://linkedin.com/company/skillgap-co"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="socialTiktok"
          render={({ field }) => (
            <FormItem>
              <FormLabel>TikTok URL</FormLabel>
              <FormControl>
                <Input
                  placeholder="https://www.tiktok.com/@skillgap.co"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </CardContent>
    </Card>
  );
}
