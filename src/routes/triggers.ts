import { Hono } from 'hono';
import type { OnAppInstallRequest, OnPostReportRequest, OnCommentReportRequest, OnPostSubmitRequest, OnModActionRequest, TriggerResponse } from '@devvit/web/shared';
import type { T1, T3, T5 } from '@devvit/shared-types/tid.js';
import { handlePostReport, handleCommentReport } from '../core/watchdog';
import { handlePostSubmit } from '../core/gatekeeper';
import { recordModAction } from '../core/mod-log';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  const input = await c.req.json<OnAppInstallRequest>();
  console.log('App installed to subreddit: r/' + input.subreddit?.name);

  return c.json<TriggerResponse>(
    {
      status: 'success',
    },
    200
  );
});

triggers.post('/on-post-report', async (c) => {
  const input = await c.req.json<OnPostReportRequest>();
  const postId = input.post?.id;
  const subredditId = input.subreddit?.id;
  
  if (postId && subredditId) {
    // Run watchdog asynchronously so we don't block the trigger response
    handlePostReport(postId as T3, subredditId as T5).catch(err => console.error('Watchdog post report error:', err));
  }

  return c.json<TriggerResponse>({ status: 'success' }, 200);
});

triggers.post('/on-comment-report', async (c) => {
  const input = await c.req.json<OnCommentReportRequest>();
  const commentId = input.comment?.id;
  const subredditId = input.subreddit?.id;
  
  if (commentId && subredditId) {
    // Run watchdog asynchronously
    handleCommentReport(commentId as T1, subredditId as T5).catch(err => console.error('Watchdog comment report error:', err));
  }

  return c.json<TriggerResponse>({ status: 'success' }, 200);
});

triggers.post('/on-post-submit', async (c) => {
  const input = await c.req.json<OnPostSubmitRequest>();
  const postId = input.post?.id;
  
  if (postId) {
    // Run gatekeeper asynchronously
    handlePostSubmit(postId as T3).catch(err => console.error('Gatekeeper post submit error:', err));
  }

  return c.json<TriggerResponse>({ status: 'success' }, 200);
});

triggers.post('/on-mod-action', async (c) => {
  const input = await c.req.json<OnModActionRequest>();
  
  const action = input.action || 'unknown';
  const modUsername = input.moderator?.name || 'unknown';
  const targetId = input.targetPost?.id || input.targetComment?.id || 'unknown';
  const targetUser = input.targetUser?.name || '';
  const details = targetUser
    ? `${action} on ${targetId} (user: u/${targetUser})`
    : `${action} on ${targetId}`;

  // Record asynchronously
  recordModAction(action, modUsername, targetId, details)
    .catch(err => console.error('Mod log record error:', err));

  return c.json<TriggerResponse>({ status: 'success' }, 200);
});
