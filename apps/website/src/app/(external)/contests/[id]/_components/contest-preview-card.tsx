import Image from 'next/image';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import type { ContestPreview } from '@/types/contest-preview';

const STATE_LABELS: Record<string, string> = {
  pending: 'Open',
  active: 'In progress',
  voting: 'Voting',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/**
 * SHARE-02 / D-11: server-rendered preview card for an available contest.
 * Renders only the API safe subset; the category image falls back to a brand
 * placeholder when absent (E2). Values are rendered as text (React escapes).
 */
export default function ContestPreviewCard({
  preview,
}: {
  preview: ContestPreview;
}) {
  const categoryName = preview.category?.name ?? 'Skill';
  const stateLabel = STATE_LABELS[preview.state] ?? preview.state;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-4">
          {preview.category?.image ? (
            <Image
              src={preview.category.image}
              alt={categoryName}
              width={64}
              height={64}
              className="h-16 w-16 rounded-xl object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex h-16 w-16 items-center justify-center rounded-xl bg-lil-dark-blue/10 text-2xl font-semibold text-lil-dark-blue"
            >
              {categoryName.slice(0, 1)}
            </div>
          )}
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight text-lil-dark-blue">
              {categoryName} contest
            </h1>
            <p className="text-grey-700 text-base">
              Hosted by @{preview.host.username}
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        <Badge variant="secondary">₦{preview.stake.toLocaleString()}</Badge>
        <Badge variant="outline">{stateLabel}</Badge>
        <Badge variant="outline">
          {preview.participantCount}{' '}
          {preview.participantCount === 1 ? 'player' : 'players'}
        </Badge>
      </CardContent>
    </Card>
  );
}
