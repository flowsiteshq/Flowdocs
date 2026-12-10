export const REMINDER_LIMIT=3;
export const REMINDER_INTERVAL_DAYS=3;
export function nextReminderAt(now=new Date()) { return new Date(now.getTime()+REMINDER_INTERVAL_DAYS*86400000); }
