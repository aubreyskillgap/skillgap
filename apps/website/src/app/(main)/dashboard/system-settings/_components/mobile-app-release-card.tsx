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
 * Quick task 261026-k07 — the `Mobile App Release` card on the existing
 * `/dashboard/system-settings` page. Values are saved through the page's single
 * `Save Configuration` submit (`PUT /system-settings`, `manage settings`) — no
 * separate button.
 *
 * A blank field is a valid save: it persists NULL and falls back to the server's
 * `APP_*` default, so clearing never disables the in-app update prompt.
 */
export default function MobileAppReleaseCard({ control }: { control: any }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Mobile App Release</CardTitle>
        <CardDescription>
          Release policy served to the mobile app. The Android download URL also
          powers every website download button. Changes go live without a
          redeploy.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 sm:grid-cols-2">
        <FormField
          control={control}
          name="appLatestVersion"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Latest Version</FormLabel>
              <FormControl>
                <Input placeholder="1.0.4" {...field} />
              </FormControl>
              <FormDescription>
                Newest published version. Leave blank to use the server default.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="appMinimumVersion"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Minimum Supported Version</FormLabel>
              <FormControl>
                <Input placeholder="1.0.0" {...field} />
              </FormControl>
              <FormDescription>
                Versions below this are forced to update. Leave blank to use the
                server default. Must not be higher than Latest Version.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="appIosUpdateUrl"
          render={({ field }) => (
            <FormItem>
              <FormLabel>iOS App Store URL</FormLabel>
              <FormControl>
                <Input
                  placeholder="https://apps.apple.com/ng/app/skillgap-app/id6760603637"
                  {...field}
                />
              </FormControl>
              <FormDescription>
                Leave blank to use the server default.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="appAndroidUpdateUrl"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Android Download URL</FormLabel>
              <FormControl>
                <Input
                  placeholder="https://skillgap.co/downloads/app-v1.0.3.apk"
                  {...field}
                />
              </FormControl>
              <FormDescription>
                Used by the in-app update action and the website download
                buttons. Leave blank to use the server default.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      </CardContent>
    </Card>
  );
}
