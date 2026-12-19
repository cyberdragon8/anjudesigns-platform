// When a proposal waiting to be signed gets its one reminder: reminders are on, the link runs out within the chosen
// number of days, and it was sent at least a day ago, so a short link is not reminded straight after sending.
export function reminderDue(request: { sentAt: Date; expiresAt: Date }, reminderDays: number, now = new Date()): boolean {
  if (reminderDays <= 0) return false;
  const day = 24 * 60 * 60 * 1000;
  const left = request.expiresAt.getTime() - now.getTime();
  return left > 0 && left <= reminderDays * day && now.getTime() - request.sentAt.getTime() >= day;
}
