'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Send } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { queryKeys } from '@/hooks/api/keys';
import apiClient from '@/lib/api/client';
import { API_ENDPOINTS } from '@/lib/api/endpoints';
import type { ApiResponse } from '@/types/auth';

const broadcastSchema = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(100, 'Title must be 100 characters or fewer'),
  body: z
    .string()
    .min(1, 'Message is required')
    .max(500, 'Message must be 500 characters or fewer'),
});

type BroadcastFormValues = z.infer<typeof broadcastSchema>;

/**
 * Minimal broadcast composer (Plan 05-01 tracer). The full composer (audience
 * picker, count preview, schedule toggle, device preview, image upload) is
 * delivered by Plan 05-06.
 */
export default function BroadcastsPage() {
  const queryClient = useQueryClient();

  const form = useForm<BroadcastFormValues>({
    resolver: zodResolver(broadcastSchema),
    defaultValues: { title: '', body: '' },
  });

  const createBroadcast = useMutation({
    mutationFn: async (values: BroadcastFormValues) => {
      const response = await apiClient.post<ApiResponse<{ id: string; status: string }>>(
        API_ENDPOINTS.BROADCASTS.CREATE,
        { ...values, segment: 'all' },
      );
      return response.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.broadcasts.all });
      toast.success('Broadcast sent');
      form.reset();
    },
    onError: (error: unknown) => {
      const message =
        (error as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Broadcast could not be sent';
      toast.error(message);
    },
  });

  const onSubmit = form.handleSubmit((values) => createBroadcast.mutate(values));

  return (
    <div className="@container/main flex flex-col gap-4 md:gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Broadcasts</h2>
          <p className="text-muted-foreground">Send push notifications to mobile users.</p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="max-w-xl space-y-4">
        <div className="space-y-2">
          <Label htmlFor="title">Notification title</Label>
          <Input id="title" placeholder="Notification title" {...form.register('title')} />
          {form.formState.errors.title && (
            <p className="text-sm text-destructive">{form.formState.errors.title.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="body">Notification message</Label>
          <Textarea
            id="body"
            placeholder="Notification message"
            rows={4}
            {...form.register('body')}
          />
          {form.formState.errors.body && (
            <p className="text-sm text-destructive">{form.formState.errors.body.message}</p>
          )}
        </div>

        <Button type="submit" disabled={createBroadcast.isPending}>
          {createBroadcast.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Send className="mr-2 h-4 w-4" />
          )}
          Send Broadcast
        </Button>
      </form>
    </div>
  );
}
