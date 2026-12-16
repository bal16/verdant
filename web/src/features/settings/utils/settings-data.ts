import * as z from 'zod';

// Placeholder settings for the still-unwired template shells only.
// Profile and account data are real since Task 13 (server functions in
// ../api/account.functions.ts), so their demo defaults/schemas were
// retired from this file; the notifications shell remains a template
// placeholder until a later slice wires it.

export const notificationsSchema = z.object({
  notifyAbout: z.string().min(1, 'Choose what to be notified about.'),
  productUpdates: z.boolean(),
  weeklyDigest: z.boolean(),
  securityAlerts: z.boolean(),
  mentions: z.boolean(),
  comments: z.boolean(),
  taskUpdates: z.boolean()
});

export type NotificationSettings = z.infer<typeof notificationsSchema>;

export const defaultNotifications: NotificationSettings = {
  notifyAbout: 'mentions',
  productUpdates: true,
  weeklyDigest: false,
  securityAlerts: true,
  mentions: true,
  comments: true,
  taskUpdates: false
};

export const NOTIFY_ABOUT = [
  { value: 'all', label: 'All new activity' },
  { value: 'mentions', label: 'Direct messages and mentions' },
  { value: 'none', label: 'Nothing' }
];

/** Stand-in for a real API call (notifications shell only). */
export function saveSettings<T>(values: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(values), 600));
}
