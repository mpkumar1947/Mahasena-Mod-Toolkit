import { reddit } from '@devvit/web/server';
import { redis } from '@devvit/redis';
import type { T1, T3, T5 } from '@devvit/shared-types/tid.js';
import { getSettings } from './settings';

const WATCHDOG_ACTIONED_KEY_PREFIX = 'mahasena:watchdog:actioned:';

/**
 * Handle a post report event.
 */
export async function handlePostReport(postId: T3, subredditId: T5): Promise<void> {
  const settings = await getSettings();
  if (!settings.watchdogEnabled) return;

  const post = await reddit.getPostById(postId);
  if (!post) return;

  // ── Mod Log Post Immunity ──
  // Prevent users from taking down the mod dashboard via mass-reporting
  const PIN_KEY = 'mahasena:modlog:pinpost';
  const pinnedPostId = await redis.get(PIN_KEY);
  if (pinnedPostId === postId) {
    if (post.numberOfReports > 0) {
      console.info(`Protecting Mod Log post from user reports. Auto-approving post ${postId}.`);
      await post.approve();
    }
    return; // Ignore watchdog for the mod dashboard
  }

  if (post.removed || post.approved) return;

  if (post.numberOfReports >= settings.watchdogPostReportThreshold) {
    await executeWatchdogAction(postId, subredditId, 'post', settings.watchdogAction, `Post reached ${post.numberOfReports} reports`);
  }
}

/**
 * Handle a comment report event.
 */
export async function handleCommentReport(commentId: T1, subredditId: T5): Promise<void> {
  const settings = await getSettings();
  if (!settings.watchdogEnabled) return;

  const comment = await reddit.getCommentById(commentId);
  if (!comment || comment.removed || comment.approved) return;

  if (comment.numReports >= settings.watchdogCommentReportThreshold) {
    await executeWatchdogAction(commentId, subredditId, 'comment', settings.watchdogAction, `Comment reached ${comment.numReports} reports`);
  }
}

/**
 * Execute the configured watchdog action on an item, ensuring it only happens once.
 */
async function executeWatchdogAction(
  targetId: string,
  subredditId: T5,
  itemType: 'post' | 'comment',
  actionType: string,
  reasonStr: string
): Promise<void> {
  const actionedKey = `${WATCHDOG_ACTIONED_KEY_PREFIX}${targetId}`;
  
  // Prevent duplicate actions on the same item
  const alreadyActioned = await redis.get(actionedKey);
  if (alreadyActioned) return;

  // Mark as actioned (expire after 30 days)
  await redis.set(actionedKey, '1', { expiration: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) });

  const subreddit = await reddit.getSubredditById(subredditId);
  if (!subreddit) return;

  const actions: string[] = [];

  try {
    if (itemType === 'post') {
      const post = await reddit.getPostById(targetId as T3);
      if (actionType === 'remove' || actionType === 'remove_and_lock') {
        if (!post.removed) {
          await post.remove();
          actions.push('removed');
        }
      }
      if (actionType === 'lock' || actionType === 'remove_and_lock') {
        if (!post.locked) {
          await post.lock();
          actions.push('locked');
        }
      }
    } else {
      const comment = await reddit.getCommentById(targetId as T1);
      if (actionType === 'remove' || actionType === 'remove_and_lock') {
        if (!comment.removed) {
          await comment.remove();
          actions.push('removed');
        }
      }
      if (actionType === 'lock' || actionType === 'remove_and_lock') {
        if (!comment.locked) {
          await comment.lock();
          actions.push('locked');
        }
      }
    }

    // Send ModMail notification to the mod team
    try {
      await reddit.modMail.createConversation({
        subredditName: subreddit.name,
        subject: `Watchdog: Auto-action on ${itemType}`,
        body: `The Auto-Report Watchdog has automatically triggered on a ${itemType}.\n\n` +
              `**Reason:** ${reasonStr}\n\n` +
              `**Action taken:** ${actions.length > 0 ? actions.join(' and ') : 'None (notify only)'}\n\n` +
              `**Target ID:** ${targetId}`,
        to: null,
        isAuthorHidden: true,
      });
      console.info(`Watchdog modmail sent for ${targetId}`);
    } catch (mailErr) {
      // Don't fail the whole action just because modmail failed
      console.warn(`Watchdog modmail failed for ${targetId} (action still succeeded):`, mailErr);
    }

    console.info(`Watchdog executed ${actionType} on ${targetId}: ${actions.join(', ')}`);
  } catch (error) {
    console.error(`Watchdog failed on ${targetId}:`, error);
    // If we failed, unmark it so it can try again
    await redis.del(actionedKey);
  }
}
