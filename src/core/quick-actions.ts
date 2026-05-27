import { reddit } from '@devvit/web/server';
import { redis } from '@devvit/redis';
import type { Post } from '@devvit/web/server';
import type { T3, T5 } from '@devvit/shared-types/tid.js';

/**
 * Predefined quick action types that combine multiple mod operations.
 */
export type QuickActionType =
  | 'remove_lock_comment'
  | 'remove_comment'
  | 'lock_comment'
  | 'remove_lock_flair';

export interface QuickActionProps {
  postId: T3;
  subredditId: T5;
  actionType: QuickActionType;
  reason: string;
  flairText?: string;
}

export interface QuickActionResult {
  success: boolean;
  message: string;
  actionsPerformed: string[];
}

const MOD_LOG_KEY = 'mahasena:modlog';

/**
 * Log a quick action to Redis for the mod activity log.
 */
async function logAction(
  postId: string,
  actionType: string,
  modUsername: string,
  reason: string
): Promise<void> {
  const timestamp = Date.now();
  const entry = JSON.stringify({
    postId,
    actionType,
    modUsername,
    reason,
    timestamp,
  });
  await redis.zAdd(MOD_LOG_KEY, { member: entry, score: timestamp });
}

/**
 * Execute a quick action combo on a post.
 * Combines multiple mod actions (remove, lock, flair, comment) into one operation.
 */
export async function executeQuickAction(props: QuickActionProps): Promise<QuickActionResult> {
  const actionsPerformed: string[] = [];
  const startTime = Date.now();

  try {
    const [user, post] = await Promise.all([
      reddit.getCurrentUser(),
      reddit.getPostById(props.postId),
    ]);

    if (!user) {
      return { success: false, message: "Can't get user", actionsPerformed };
    }

    // Verify mod permissions
    const modPermissions = await user.getModPermissionsForSubreddit(post.subredditName);
    const canManagePosts =
      modPermissions.includes('all') || modPermissions.includes('posts');

    if (!canManagePosts) {
      return {
        success: false,
        message: 'You do not have the correct mod permissions to do this.',
        actionsPerformed,
      };
    }

    // Execute actions based on action type
    switch (props.actionType) {
      case 'remove_lock_comment':
        await removePost(post, actionsPerformed);
        await lockPost(post, actionsPerformed);
        await addModComment(post, props.reason, actionsPerformed);
        break;

      case 'remove_comment':
        await removePost(post, actionsPerformed);
        await addModComment(post, props.reason, actionsPerformed);
        break;

      case 'lock_comment':
        await lockPost(post, actionsPerformed);
        await addModComment(post, props.reason, actionsPerformed);
        break;

      case 'remove_lock_flair':
        await removePost(post, actionsPerformed);
        await lockPost(post, actionsPerformed);
        if (props.flairText) {
          await flairPost(post, props.flairText, actionsPerformed);
        }
        await addModComment(post, props.reason, actionsPerformed);
        break;
    }

    // Log the action
    await logAction(props.postId, props.actionType, user.username, props.reason);

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.info(
      `Quick action '${props.actionType}' completed in ${elapsed}s: ${actionsPerformed.join(', ')}`
    );

    return {
      success: true,
      message: `Done! ${actionsPerformed.join(', ')}. Refresh to see changes.`,
      actionsPerformed,
    };
  } catch (err: unknown) {
    console.error('Quick action failed:', err);
    return {
      success: false,
      message: 'Quick action failed. Please try again.',
      actionsPerformed,
    };
  }
}

/**
 * Remove a post (if not already removed).
 */
async function removePost(post: Post, log: string[]): Promise<void> {
  if (!post.removed) {
    await post.remove();
    log.push('Removed post');
  } else {
    log.push('Post already removed');
  }
}

/**
 * Lock a post (if not already locked).
 */
async function lockPost(post: Post, log: string[]): Promise<void> {
  if (!post.locked) {
    await post.lock();
    log.push('Locked post');
  } else {
    log.push('Post already locked');
  }
}

/**
 * Add a distinguished mod comment with the removal reason.
 */
async function addModComment(post: Post, reason: string, log: string[]): Promise<void> {
  const comment = await reddit.submitComment({
    id: post.id,
    text: `**Moderator Action**: ${reason}`,
  });
  if (comment) {
    await comment.distinguish(true);
    log.push('Added mod comment');
  }
}

/**
 * Set flair on a post.
 */
async function flairPost(post: Post, flairText: string, log: string[]): Promise<void> {
  await reddit.setPostFlair({
    postId: post.id,
    subredditName: post.subredditName,
    text: flairText,
  });
  log.push(`Set flair: "${flairText}"`);
}
