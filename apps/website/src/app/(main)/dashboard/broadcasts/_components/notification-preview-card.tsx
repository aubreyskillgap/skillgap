'use client';

import { Bell } from 'lucide-react';
import { Card } from '@/components/ui/card';

interface NotificationPreviewCardProps {
  title?: string;
  body?: string;
  imageUrl?: string | null;
}

/**
 * Device-style OS notification mock (D-13 / UI-SPEC #4). Updates live as the
 * composer changes and shows placeholder copy when fields are empty.
 */
export function NotificationPreviewCard({
  title,
  body,
  imageUrl,
}: NotificationPreviewCardProps) {
  return (
    <Card className="w-full max-w-[360px] gap-3 p-4">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Bell className="h-3.5 w-3.5" />
        </span>
        <span className="text-sm font-semibold">Skillgap</span>
        <span className="ml-auto text-xs text-muted-foreground">now</span>
      </div>

      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {title?.trim() ? title : 'Notification title'}
          </p>
          <p className="line-clamp-2 text-sm text-muted-foreground">
            {body?.trim() ? body : 'Your message will appear here'}
          </p>
        </div>
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl}
            alt="Notification attachment"
            className="h-14 w-14 shrink-0 rounded-md object-cover"
          />
        ) : null}
      </div>
    </Card>
  );
}
