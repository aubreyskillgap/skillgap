import { z } from 'zod';

export const AUDIENCE_SEGMENT_OPTIONS = [
  { value: 'all', label: 'All users' },
  { value: 'openToContest', label: 'Open to contest' },
  { value: 'onlineNow', label: 'Online now' },
  { value: 'playersOnly', label: 'Players only' },
] as const;

export const broadcastFormSchema = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(100, 'Title must be 100 characters or fewer'),
  body: z
    .string()
    .min(1, 'Message is required')
    .max(500, 'Message must be 500 characters or fewer'),
  imageUrl: z.string().optional(),
  segment: z.enum(['all', 'openToContest', 'onlineNow', 'playersOnly']),
  userIds: z.array(z.string()),
  scheduledAt: z.string().optional(),
});

export type BroadcastFormValues = z.infer<typeof broadcastFormSchema>;
