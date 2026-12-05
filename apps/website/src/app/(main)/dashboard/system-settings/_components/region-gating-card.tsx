import { useState } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

/**
 * Region gating (Phase 7 / plan 07-03 — WEB-03 criterion #3, D-07).
 *
 * The `Region Gating` card on the existing `/dashboard/system-settings` page.
 * Values save through the page's single `Save Configuration` submit
 * (`PUT /system-settings`, `manage settings`) — no new section or permission.
 * The allow-list input is a comma-separated ISO 3166-1 alpha-2 list, transformed
 * to an upper-case array on change (mirrors `site-contact-social-card.tsx`,
 * which receives only `control`).
 */
export default function RegionGatingCard({ control }: { control: any }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Region Gating</CardTitle>
        <CardDescription>
          Countries allowed to move money. Changes go live without a redeploy.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        <FormField
          control={control}
          name="regionGatingEnabled"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
              <div className="space-y-0.5">
                <FormLabel className="text-base">Enable Region Gating</FormLabel>
                <FormDescription>
                  When on, users outside the allow-list cannot move money.
                </FormDescription>
              </div>
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="allowedCountries"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Allowed Countries</FormLabel>
              <FormControl>
                <CountryCodesInput
                  value={Array.isArray(field.value) ? field.value : []}
                  onChange={field.onChange}
                />
              </FormControl>
              <FormDescription>
                ISO 3166-1 alpha-2 codes (e.g. NG, US, GB, CA, GH). An empty list
                means all regions while gating is enabled.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      </CardContent>
    </Card>
  );
}

/**
 * Comma-separated ISO-2 input. Keeps the raw text local so a delimiter the user
 * is mid-typing ("NG, ") survives the controlled round-trip, while every change
 * still flows to the form through the render-prop's `field.onChange` as a
 * cleaned, upper-cased `string[]` (trim, upper-case, drop blanks). The local text
 * resyncs only when the incoming form value actually differs (e.g. after
 * `form.reset` on load) so typing is not disrupted.
 */
function CountryCodesInput({
  value,
  onChange,
}: {
  value: string[];
  onChange: (codes: string[]) => void;
}) {
  const incoming = value.join(", ");
  const [text, setText] = useState(incoming);
  const [syncedFrom, setSyncedFrom] = useState(incoming);

  // Adjust state when the form value changes externally (React's documented
  // prop-change pattern — no effect, so no stale-deps hazard).
  if (incoming !== syncedFrom) {
    setSyncedFrom(incoming);
    setText(incoming);
  }

  return (
    <Input
      placeholder="NG, US, GB, CA, GH"
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        onChange(
          event.target.value
            .split(",")
            .map((code) => code.trim().toUpperCase())
            .filter((code) => code.length > 0),
        );
      }}
    />
  );
}
