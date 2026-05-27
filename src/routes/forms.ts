import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { isT1, isT3 } from '@devvit/shared-types/tid.js';
import { handleNuke, handleNukePost } from '../core/nuke';
import { executeQuickAction } from '../core/quick-actions';
import type { QuickActionType } from '../core/quick-actions';
import { saveSettings, saveRemovalReasons } from '../core/settings';

type NukeFormValues = {
  remove?: boolean;
  lock?: boolean;
  skipDistinguished?: boolean;
  dryRun?: boolean;
  targetId?: string;
};

type QuickCustomFormValues = {
  targetId?: string;
  savedReason?: string[] | string;
  reason?: string;
  actionType?: string[] | string;
};

type SettingsFormValues = {
  removalReasons?: string;
  watchdogEnabled?: boolean;
  watchdogPostReportThreshold?: number;
  watchdogCommentReportThreshold?: number;
  gatekeeperEnabled?: boolean;
  gatekeeperMinAccountAgeDays?: number;
  gatekeeperMinKarma?: number;
};

export const forms = new Hono();

// ─── Helpers ─────────────────────────────────────────────────────────────

const normalizeValues = (values: NukeFormValues) => ({
  remove: Boolean(values.remove),
  lock: Boolean(values.lock),
  skipDistinguished: Boolean(values.skipDistinguished),
  dryRun: Boolean(values.dryRun),
});

const getTargetId = (values: NukeFormValues) => {
  if (typeof values.targetId === 'string' && values.targetId.trim()) {
    return values.targetId.trim();
  }

  return context.postId;
};

// ─── Mop Comment Form ────────────────────────────────────────────────────

forms.post('/mop-comment-submit', async (c) => {
  const values = await c.req.json<NukeFormValues>();
  console.log('values', values);
  const normalized = normalizeValues(values);

  if (!normalized.lock && !normalized.remove) {
    return c.json<UiResponse>(
      {
        showToast: 'You must select either lock or remove.',
      },
      200
    );
  }

  const targetId = getTargetId(values);
  if (!isT1(targetId)) {
    console.error('targetId is not a T1', targetId);
    return c.json<UiResponse>(
      {
        showToast: 'Mop failed! Please try again later.',
      },
      200
    );
  }

  const result = await handleNuke({
    ...normalized,
    commentId: targetId,
    subredditId: context.subredditId,
  });

  console.log(
    `Mop result - ${result.success ? 'success' : 'fail'} - ${result.message}`
  );

  return c.json<UiResponse>(
    {
      showToast: `${result.success ? 'Success' : 'Failed'} : ${result.message}`,
    },
    200
  );
});

// ─── Mop Post Form ──────────────────────────────────────────────────────

forms.post('/mop-post-submit', async (c) => {
  const values = await c.req.json<NukeFormValues>();
  console.log('values', values);
  const normalized = normalizeValues(values);

  if (!normalized.lock && !normalized.remove) {
    return c.json<UiResponse>(
      {
        showToast: 'You must select either lock or remove.',
      },
      200
    );
  }

  const targetId = getTargetId(values);
  if (!isT3(targetId)) {
    console.error('targetId is not a T3', targetId);
    return c.json<UiResponse>(
      {
        showToast: 'Mop failed! Please try again later.',
      },
      200
    );
  }

  const result = await handleNukePost({
    ...normalized,
    postId: targetId,
    subredditId: context.subredditId,
  });

  console.log(
    `Mop result - ${result.success ? 'success' : 'fail'} - ${result.message}`
  );

  return c.json<UiResponse>(
    {
      showToast: `${result.success ? 'Success' : 'Failed'} : ${result.message}`,
    },
    200
  );
});

// ─── Quick Custom Action Form ────────────────────────────────────────────

forms.post('/quick-custom-submit', async (c) => {
  const values = await c.req.json<QuickCustomFormValues>();
  console.log('Quick custom action values:', values);

  const postId = values.targetId?.trim();
  if (!postId || !isT3(postId)) {
    return c.json<UiResponse>(
      { showToast: 'Invalid post target. Please try again.' },
      200
    );
  }

  // Resolve the reason: use savedReason unless it's __custom__, then use free-text
  let savedReason: string | undefined;
  if (Array.isArray(values.savedReason) && values.savedReason.length > 0) {
    savedReason = values.savedReason[0];
  } else if (typeof values.savedReason === 'string') {
    savedReason = values.savedReason;
  }

  const customReason = values.reason?.trim();
  const reason = (savedReason && savedReason !== '__custom__')
    ? savedReason
    : customReason;

  if (!reason) {
    return c.json<UiResponse>(
      { showToast: 'Please select a reason or type a custom one.' },
      200
    );
  }

  // Handle select field — may come as array or string
  let actionType: QuickActionType = 'remove_lock_comment';
  if (Array.isArray(values.actionType) && values.actionType.length > 0) {
    actionType = values.actionType[0] as QuickActionType;
  } else if (typeof values.actionType === 'string') {
    actionType = values.actionType as QuickActionType;
  }

  const result = await executeQuickAction({
    postId,
    subredditId: context.subredditId,
    actionType,
    reason,
  });

  return c.json<UiResponse>(
    { showToast: result.message },
    200
  );
});

// ─── Settings Form ───────────────────────────────────────────────────────

forms.post('/settings-submit', async (c) => {
  const values = await c.req.json<SettingsFormValues>();
  console.log('Settings form values:', values);

  try {
    // Build settings update, only including defined values
    const updates: Record<string, string | number | boolean> = {
      watchdogEnabled: Boolean(values.watchdogEnabled),
      watchdogPostReportThreshold: values.watchdogPostReportThreshold ?? 3,
      watchdogCommentReportThreshold: values.watchdogCommentReportThreshold ?? 3,
      gatekeeperEnabled: Boolean(values.gatekeeperEnabled),
      gatekeeperMinAccountAgeDays: values.gatekeeperMinAccountAgeDays ?? 7,
      gatekeeperMinKarma: values.gatekeeperMinKarma ?? 10,
    };

    await saveSettings(updates as Parameters<typeof saveSettings>[0]);

    // Save removal reasons library
    if (values.removalReasons) {
      const reasons = values.removalReasons
        .split('\n')
        .map((r) => r.trim())
        .filter((r) => r.length > 0);
      await saveRemovalReasons(reasons);
      console.info(`Saved ${reasons.length} removal reason(s)`);
    }

    return c.json<UiResponse>(
      { showToast: 'Settings saved successfully!' },
      200
    );
  } catch (err) {
    console.error('Failed to save settings:', err);
    return c.json<UiResponse>(
      { showToast: 'Failed to save settings. Please try again.' },
      200
    );
  }
});
