import { Hono } from 'hono';
import { reddit, context } from '@devvit/web/server';
import { redis } from '@devvit/redis';
import { getModLog } from '../core/mod-log';

export const api = new Hono();

// ─── Reset pinned mod log post (one-time cleanup helper) ─────────────────

api.get('/reset-modlog-post', async (c) => {
  const PIN_KEY = 'mahasena:modlog:pinpost';
  const oldId = await redis.get(PIN_KEY);
  await redis.del(PIN_KEY);
  console.info(`Cleared modlog pin key. Old post ID was: ${oldId || 'none'}`);
  return c.json({ success: true, cleared: oldId || 'none' });
});

// ─── Mod Activity Log API ────────────────────────────────────────────────

api.get('/modlog', async (c) => {
  try {
    // ── Mod permission check ─────────────────────────────────────────
    const userId = context.userId;
    if (!userId) {
      return c.json({ error: '[ACCESS_DENIED] You must be logged in to view this log.' }, 403);
    }

    const user = await reddit.getUserById(userId);
    if (!user) {
      return c.json({ error: '[ACCESS_DENIED] Unable to verify your account.' }, 403);
    }

    const modPermissions = await user.getModPermissionsForSubreddit(
      context.subredditName
    );
    const isMod =
      modPermissions.includes('all') || modPermissions.includes('posts');

    if (!isMod) {
      return c.json(
        { error: '[ACCESS_DENIED] This log is only visible to moderators.' },
        403
      );
    }

    // ── Fetch log entries ────────────────────────────────────────────
    const hoursParam = c.req.query('hours');
    const hours = hoursParam ? Math.min(parseInt(hoursParam, 10) || 24, 720) : 24;
    const entries = await getModLog(hours, 200);

    return c.json({ entries, total: entries.length });
  } catch (err) {
    console.error('Mod log API error:', err);
    return c.json({ error: 'Failed to load mod activity log.' }, 500);
  }
});
