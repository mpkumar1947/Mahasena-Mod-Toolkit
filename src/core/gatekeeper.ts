import { reddit } from '@devvit/web/server';
import { redis } from '@devvit/redis';
import type { Post } from '@devvit/web/server';
import type { T3 } from '@devvit/shared-types/tid.js';
import { getSettings } from './settings';

/**
 * Handle a new post submission and check against gatekeeper rules.
 */
export async function handlePostSubmit(postId: T3): Promise<void> {
  const settings = await getSettings();
  if (!settings.gatekeeperEnabled) return;

  const post = await reddit.getPostById(postId);
  if (!post) return;

  // ── Mod Log Post Immunity ──
  const PIN_KEY = 'mahasena:modlog:pinpost';
  const pinnedPostId = await redis.get(PIN_KEY);
  if (pinnedPostId === postId) {
    return; // Do not gatekeep the bot's own dashboard post
  }

  const authorId = post.authorId;
  if (!authorId) return;

  const author = await reddit.getUserById(authorId);
  if (!author) return;

  // Calculate account age in days
  const accountAgeDays = (Date.now() - author.createdAt.getTime()) / (1000 * 60 * 60 * 24);
  const totalKarma = author.linkKarma + author.commentKarma;

  const failsAge = accountAgeDays < settings.gatekeeperMinAccountAgeDays;
  const failsKarma = totalKarma < settings.gatekeeperMinKarma;

  if (failsAge || failsKarma) {
    const reasonParts = [];
    if (failsAge) reasonParts.push(`account age (${Math.floor(accountAgeDays)} days < ${settings.gatekeeperMinAccountAgeDays} days)`);
    if (failsKarma) reasonParts.push(`karma (${totalKarma} < ${settings.gatekeeperMinKarma})`);
    
    const internalReason = `Gatekeeper Triggered: ${reasonParts.join(' and ')}`;
    console.info(`[Gatekeeper] Post ${postId} by ${author.username} failed checks: ${internalReason}`);

    await executeGatekeeperAction(post, settings.gatekeeperAction, settings.gatekeeperMessage, internalReason);
  }
}

/**
 * Execute the configured gatekeeper action.
 */
async function executeGatekeeperAction(
  post: Post,
  actionType: 'comment' | 'comment_and_report' | 'report_only',
  message: string,
  internalReason: string
): Promise<void> {
  try {
    if (actionType === 'comment' || actionType === 'comment_and_report') {
      const comment = await reddit.submitComment({
        id: post.id,
        text: message,
      });
      if (comment) {
        await comment.distinguish(true); // distinguish and sticky
      }
    }

    if (actionType === 'report_only' || actionType === 'comment_and_report') {
      await reddit.report(post, {
        reason: internalReason,
      });
    }
  } catch (error) {
    console.error(`[Gatekeeper] Error executing action on post ${post.id}:`, error);
  }
}
