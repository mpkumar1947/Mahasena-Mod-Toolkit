import { Hono } from 'hono';
import type { MenuItemRequest, UiResponse } from '@devvit/web/shared';
import type { FormField } from '@devvit/shared-types/shared/form.js';
import { context, reddit } from '@devvit/web/server';
import { redis } from '@devvit/redis';
import { isT3 } from '@devvit/shared-types/tid.js';
import type { T3 } from '@devvit/shared-types/tid.js';
import { executeQuickAction } from '../core/quick-actions';
import { getSettings, getRemovalReasons } from '../core/settings';
import { getModLog, formatModLogSummary } from '../core/mod-log';


export const menu = new Hono();


// ─── Existing Mop Menu Items ─────────────────────────────────────────────

const buildNukeFields = (targetId: string): FormField[] => [
  {
    name: 'targetId',
    label: 'Target ID',
    type: 'string',
    helpText: 'Auto-filled from the selected item.',
    required: true,
    defaultValue: targetId,
  },
  {
    name: 'dryRun',
    label: 'Preview only (dry run — no changes made)',
    type: 'boolean',
    defaultValue: false,
  },
  {
    name: 'remove',
    label: 'Remove comments',
    type: 'boolean',
    defaultValue: true,
  },
  {
    name: 'lock',
    label: 'Lock comments',
    type: 'boolean',
    defaultValue: false,
  },
  {
    name: 'skipDistinguished',
    label: 'Skip distinguished comments',
    type: 'boolean',
    defaultValue: false,
  },
];

const buildNukeForm = (title: string, targetId: string) => ({
  fields: buildNukeFields(targetId),
  title,
  acceptLabel: 'Mop',
  cancelLabel: 'Cancel',
});

menu.post('/mop-comment', async (c) => {
  const request = await c.req.json<MenuItemRequest>();
  console.log('request', request.targetId);
  return c.json<UiResponse>(
    {
      showForm: {
        name: 'mopComment',
        form: buildNukeForm('Mop Comments', request.targetId),
      },
    },
    200
  );
});

menu.post('/mop-post', async (c) => {
  const request = await c.req.json<MenuItemRequest>();
  return c.json<UiResponse>(
    {
      showForm: {
        name: 'mopPost',
        form: buildNukeForm('Mop Post Comments', request.targetId),
      },
    },
    200
  );
});

// ─── Quick Action Menu Items ─────────────────────────────────────────────

menu.post('/quick-rule-violation', async (c) => {
  const request = await c.req.json<MenuItemRequest>();
  const postId = request.targetId;

  if (!isT3(postId)) {
    return c.json<UiResponse>({ showToast: 'Invalid post target.' }, 200);
  }

  const settings = await getSettings();
  const result = await executeQuickAction({
    postId,
    subredditId: context.subredditId,
    actionType: 'remove_lock_comment',
    reason: settings.quickActionReason1,
  });

  return c.json<UiResponse>(
    {
      showToast: result.message,
    },
    200
  );
});

menu.post('/quick-spam', async (c) => {
  const request = await c.req.json<MenuItemRequest>();
  const postId = request.targetId;

  if (!isT3(postId)) {
    return c.json<UiResponse>({ showToast: 'Invalid post target.' }, 200);
  }

  const settings = await getSettings();
  const result = await executeQuickAction({
    postId,
    subredditId: context.subredditId,
    actionType: 'remove_lock_comment',
    reason: settings.quickActionReason2,
  });

  return c.json<UiResponse>(
    {
      showToast: result.message,
    },
    200
  );
});

menu.post('/quick-off-topic', async (c) => {
  const request = await c.req.json<MenuItemRequest>();
  const postId = request.targetId;

  if (!isT3(postId)) {
    return c.json<UiResponse>({ showToast: 'Invalid post target.' }, 200);
  }

  const settings = await getSettings();
  const result = await executeQuickAction({
    postId,
    subredditId: context.subredditId,
    actionType: 'remove_lock_comment',
    reason: settings.quickActionReason3,
  });

  return c.json<UiResponse>(
    {
      showToast: result.message,
    },
    200
  );
});

menu.post('/quick-custom', async (c) => {
  const request = await c.req.json<MenuItemRequest>();
  const postId = request.targetId;

  if (!isT3(postId)) {
    return c.json<UiResponse>({ showToast: 'Invalid post target.' }, 200);
  }

  // Fetch saved reasons from the library
  const reasons = await getRemovalReasons();
  const reasonOptions = [
    ...reasons.map((r) => ({ label: r.length > 60 ? r.substring(0, 57) + '...' : r, value: r })),
    { label: '— Other (type below) —', value: '__custom__' },
  ];

  return c.json<UiResponse>(
    {
      showForm: {
        name: 'quickCustomAction',
        form: {
          fields: [
            {
              name: 'targetId',
              label: 'Post ID',
              type: 'string',
              required: true,
              defaultValue: postId,
            },
            {
              name: 'savedReason',
              label: 'Select a removal reason',
              type: 'select',
              options: reasonOptions,
              helpText: `${reasons.length} saved reason(s). Manage in Mahasena Settings.`,
              defaultValue: [reasons[0] || '__custom__'],
              required: true,
            },
            {
              name: 'reason',
              label: 'Custom reason (only used if "Other" is selected above)',
              type: 'paragraph',
              helpText: 'Type a one-off reason here. This will be posted as a distinguished mod comment.',
              required: false,
              defaultValue: '',
            },
            {
              name: 'actionType',
              label: 'Action',
              type: 'select',
              options: [
                { label: 'Remove + Lock + Comment', value: 'remove_lock_comment' },
                { label: 'Remove + Comment', value: 'remove_comment' },
                { label: 'Lock + Comment', value: 'lock_comment' },
              ],
              defaultValue: ['remove_lock_comment'],
              required: true,
            },
          ],
          title: 'Quick Action — Choose Reason',
          acceptLabel: 'Execute',
          cancelLabel: 'Cancel',
        },
      },
    },
    200
  );
});

// ─── Settings Menu ───────────────────────────────────────────────────────

menu.post('/settings', async (c) => {
  await c.req.json<MenuItemRequest>();
  const settings = await getSettings();
  const reasons = await getRemovalReasons();

  return c.json<UiResponse>(
    {
      showForm: {
        name: 'settingsForm',
        form: {
          fields: [
            // --- Removal Reason Library ---
            {
              name: 'removalReasons',
              label: 'Removal Reason Library (one per line)',
              type: 'paragraph',
              helpText: 'These appear in the Quick Action dropdown. Add or remove lines to manage your reasons.',
              defaultValue: reasons.join('\n'),
              required: true,
            },
            // --- Watchdog ---
            {
              name: 'watchdogEnabled',
              label: 'Enable Auto-Report Watchdog',
              type: 'boolean',
              defaultValue: settings.watchdogEnabled,
            },
            {
              name: 'watchdogPostReportThreshold',
              label: 'Post report threshold (auto-action after N reports)',
              type: 'number',
              defaultValue: settings.watchdogPostReportThreshold,
            },
            {
              name: 'watchdogCommentReportThreshold',
              label: 'Comment report threshold',
              type: 'number',
              defaultValue: settings.watchdogCommentReportThreshold,
            },
            // --- Gatekeeper ---
            {
              name: 'gatekeeperEnabled',
              label: 'Enable New User Gatekeeper',
              type: 'boolean',
              defaultValue: settings.gatekeeperEnabled,
            },
            {
              name: 'gatekeeperMinAccountAgeDays',
              label: 'Minimum account age (days)',
              type: 'number',
              defaultValue: settings.gatekeeperMinAccountAgeDays,
            },
            {
              name: 'gatekeeperMinKarma',
              label: 'Minimum karma',
              type: 'number',
              defaultValue: settings.gatekeeperMinKarma,
            },
          ],
          title: 'Mahasena Mod Toolkit Settings',
          acceptLabel: 'Save Settings',
          cancelLabel: 'Cancel',
        },
      },
    },
    200
  );
});

// ─── Mod Activity Log Menu ───────────────────────────────────────────────

menu.post('/mod-log', async (c) => {
  await c.req.json<MenuItemRequest>();

  const PIN_KEY = 'mahasena:modlog:pinpost';

  try {
    // Check if a pinned log post already exists
    const existingPostId = await redis.get(PIN_KEY);

    if (existingPostId) {
      // Verify the post still exists
      try {
        const existingPost = await reddit.getPostById(existingPostId as T3);
        if (existingPost) {
          // Just navigate to the existing post
          console.info(`Navigating to existing mod log post: ${existingPostId}`);

          return c.json<UiResponse>(
            {
              navigateTo: `https://www.reddit.com${existingPost.permalink}`,
              showToast: 'Navigating to Mod Activity Log...',
            },
            200
          );
        }
      } catch {
        // Post was deleted, clean up the key and create a new one
        await redis.del(PIN_KEY);
      }
    }

    // Create a new custom post (data will be fetched dynamically by the webview)
    const post = await reddit.submitCustomPost({
      subredditName: context.subredditName,
      title: 'Mod Activity Log — Mahasena',
      textFallback: {
        text: 'This is the Mahasena Mod Activity Log. Open on new Reddit or the Reddit app to view the interactive dashboard.',
      },
    });

    // Pin it, approve it (to bypass spam filters), and store the ID
    await post.sticky();
    await post.approve();
    await redis.set(PIN_KEY, post.id);

    console.info(`Created and pinned Mod Activity Log post: ${post.id}`);

    return c.json<UiResponse>(
      {
        navigateTo: `https://www.reddit.com${post.permalink}`,
        showToast: 'Mod Activity Log created and pinned!',
      },
      200
    );
  } catch (err) {
    console.error('Failed to create mod log post:', err);

    // Fallback: show the log in console like before
    try {
      const entries = await getModLog(24, 50);
      const summary = formatModLogSummary(entries, 24);
      console.log(summary);
    } catch { /* ignore */ }

    return c.json<UiResponse>(
      { showToast: 'Failed to create log post. Check server logs for the report.' },
      200
    );
  }
});

// ─── Reset Mod Log Post ──────────────────────────────────────────────────

menu.post('/reset-modlog', async (c) => {
  await c.req.json<MenuItemRequest>();

  const PIN_KEY = 'mahasena:modlog:pinpost';

  try {
    const oldId = await redis.get(PIN_KEY);

    if (oldId) {
      // Try to remove the old post (bot-owned, so we can)
      try {
        const oldPost = await reddit.getPostById(oldId as T3);
        await oldPost.remove();
        console.info(`Removed old mod log post: ${oldId}`);
      } catch {
        console.info(`Old post ${oldId} already gone.`);
      }
      await redis.del(PIN_KEY);
      return c.json<UiResponse>(
        { showToast: 'Mod Log post reset! Click "View Mod Activity Log" to create a fresh one.' },
        200
      );
    }

    return c.json<UiResponse>(
      { showToast: 'No pinned mod log post found. Nothing to reset.' },
      200
    );
  } catch (err) {
    console.error('Reset failed:', err);
    return c.json<UiResponse>(
      { showToast: 'Reset failed. Try again.' },
      200
    );
  }
});
