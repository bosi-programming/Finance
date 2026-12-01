import { z } from 'zod';

import { db, KEY } from '@/persistence/db';

const sessionSchema = z.strictObject({
  token: z.string().min(1),
  email: z.string().min(1),
});

export type Session = z.infer<typeof sessionSchema>;

export async function loadSession(): Promise<Session | null> {
  const row = await db.session.get(KEY);
  const parsed = sessionSchema.safeParse(row);
  return parsed.success ? parsed.data : null;
}

export async function saveSession(session: Session): Promise<void> {
  await db.session.put(session, KEY);
}

export async function clearSession(): Promise<void> {
  await db.session.delete(KEY);
}
