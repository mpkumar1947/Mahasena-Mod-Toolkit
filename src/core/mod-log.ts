import { redis } from '@devvit/redis';

const MOD_LOG_KEY = 'mahasena:modlog';

export interface ModLogEntry {
  postId: string;
  actionType: string;
  modUsername: string;
  reason: string;
  timestamp: number;
}

/**
 * Record a mod action from the onModAction trigger.
 */
export async function recordModAction(
  actionType: string,
  modUsername: string,
  targetId: string,
  details: string
): Promise<void> {
  const timestamp = Date.now();
  const entry = JSON.stringify({
    postId: targetId,
    actionType,
    modUsername,
    reason: details,
    timestamp,
  });
  await redis.zAdd(MOD_LOG_KEY, { member: entry, score: timestamp });
}

/**
 * Get mod log entries for a time range.
 * @param hoursAgo - How many hours back to query (default 24)
 * @param limit - Max entries to return (default 50)
 */
export async function getModLog(
  hoursAgo: number = 24,
  limit: number = 50
): Promise<ModLogEntry[]> {
  const now = Date.now();
  const since = now - hoursAgo * 60 * 60 * 1000;

  const results = await redis.zRange(MOD_LOG_KEY, since, now, {
    by: 'score',
  });

  const entries: ModLogEntry[] = [];
  for (const item of results.slice(-limit)) {
    try {
      entries.push(JSON.parse(item.member) as ModLogEntry);
    } catch {
      // skip malformed entries
    }
  }

  return entries.sort((a, b) => b.timestamp - a.timestamp);
}

/**
 * Format mod log entries into a readable summary string.
 */
export function formatModLogSummary(entries: ModLogEntry[], hoursAgo: number): string {
  if (entries.length === 0) {
    return `**Mod Activity Log** (last ${hoursAgo}h)\n\nNo mod actions recorded in this period.`;
  }

  const lines: string[] = [
    `**Mod Activity Log** (last ${hoursAgo}h) — ${entries.length} action(s)\n`,
    '| Time | Mod | Action | Details |',
    '|------|-----|--------|---------|',
  ];

  for (const entry of entries) {
    const time = new Date(entry.timestamp).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const action = entry.actionType.replace(/_/g, ' ');
    const details = entry.reason.length > 60
      ? entry.reason.substring(0, 57) + '...'
      : entry.reason;
    lines.push(`| ${time} | u/${entry.modUsername} | ${action} | ${details} |`);
  }

  return lines.join('\n');
}

/**
 * Clean up old mod log entries (older than 30 days).
 */
export async function cleanupOldEntries(): Promise<number> {
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  return await redis.zRemRangeByScore(MOD_LOG_KEY, 0, cutoff);
}
