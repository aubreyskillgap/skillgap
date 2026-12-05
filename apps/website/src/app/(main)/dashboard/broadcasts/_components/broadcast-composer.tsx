'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Send } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useCreateBroadcast } from '@/hooks/api/queries/use-broadcasts';
import { AudiencePicker } from './audience-picker';
import { BroadcastImageUpload } from './broadcast-image-upload';
import { NotificationPreviewCard } from './notification-preview-card';
import { RecipientCountPreview } from './recipient-count-preview';
import { broadcastFormSchema, type BroadcastFormValues } from './broadcast-schema';

interface CountState {
  count: number | null;
  isLoading: boolean;
  isError: boolean;
}

export function BroadcastComposer() {
  const createBroadcast = useCreateBroadcast();
  const form = useForm<BroadcastFormValues>({
    resolver: zodResolver(broadcastFormSchema),
    defaultValues: {
      title: '',
      body: '',
      imageUrl: undefined,
      segment: 'all',
      userIds: [],
      scheduledAt: undefined,
    },
  });

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [countState, setCountState] = useState<CountState>({
    count: null,
    isLoading: true,
    isError: false,
  });

  const title = form.watch('title');
  const body = form.watch('body');
  const imageUrl = form.watch('imageUrl');
  const segment = form.watch('segment');
  const scheduledAt = form.watch('scheduledAt');

  const userIds = useMemo(() => Array.from(selectedIds), [selectedIds]);

  const handleCountChange = useCallback((state: CountState) => {
    setCountState(state);
  }, []);

  const toggleUser = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await createBroadcast.mutateAsync({
        title: values.title,
        body: values.body,
        imageUrl: values.imageUrl || undefined,
        segment: values.segment,
        userIds,
        scheduledAt: values.scheduledAt || undefined,
      });
      form.reset({ title: '', body: '', segment: 'all', userIds: [] });
      setSelectedIds(new Set());
      setScheduleEnabled(false);
    } catch {
      // toast handled in the hook; composer preserves the input.
    }
  });

  const submitDisabled =
    createBroadcast.isPending ||
    countState.isLoading ||
    countState.isError ||
    countState.count === 0;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <form onSubmit={onSubmit} className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Message</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="broadcast-title">Notification title</Label>
                <span className="text-xs text-muted-foreground">{title.length}/100</span>
              </div>
              <Input
                id="broadcast-title"
                placeholder="Notification title"
                {...form.register('title')}
              />
              {form.formState.errors.title ? (
                <p className="text-xs text-destructive">{form.formState.errors.title.message}</p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="broadcast-body">Notification message</Label>
                <span className="text-xs text-muted-foreground">{body.length}/500</span>
              </div>
              <Textarea
                id="broadcast-body"
                placeholder="Notification message"
                rows={4}
                {...form.register('body')}
              />
              {form.formState.errors.body ? (
                <p className="text-xs text-destructive">{form.formState.errors.body.message}</p>
              ) : null}
            </div>

            <BroadcastImageUpload
              value={imageUrl}
              onChange={(url) => form.setValue('imageUrl', url)}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Audience</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <AudiencePicker
              segment={segment}
              onSegmentChange={(value) => form.setValue('segment', value)}
              selectedIds={selectedIds}
              onToggleUser={toggleUser}
            />

            <RecipientCountPreview
              segment={segment}
              userIds={userIds}
              scheduledAt={scheduledAt}
              onCountChange={handleCountChange}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Delivery</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <Label htmlFor="broadcast-schedule">Schedule for later</Label>
              <Switch
                id="broadcast-schedule"
                checked={scheduleEnabled}
                onCheckedChange={(checked) => {
                  setScheduleEnabled(checked);
                  if (!checked) form.setValue('scheduledAt', undefined);
                }}
              />
            </div>
            {scheduleEnabled ? (
              <div className="flex flex-col gap-1">
                <Label htmlFor="broadcast-scheduled-at">Send at</Label>
                <Input
                  id="broadcast-scheduled-at"
                  type="datetime-local"
                  {...form.register('scheduledAt')}
                />
              </div>
            ) : null}
          </CardContent>
        </Card>

        <div className="flex items-center gap-2">
          <Button
            type="submit"
            disabled={submitDisabled}
            title={countState.count === 0 ? 'Add at least one recipient' : undefined}
          >
            {createBroadcast.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-2 h-4 w-4" />
            )}
            {scheduledAt ? 'Schedule Broadcast' : 'Send Broadcast'}
          </Button>
        </div>
      </form>

      <div className="flex flex-col gap-2">
        <Label className="text-muted-foreground">Preview</Label>
        <NotificationPreviewCard title={title} body={body} imageUrl={imageUrl} />
      </div>
    </div>
  );
}
