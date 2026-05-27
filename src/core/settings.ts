import { redis } from '@devvit/redis';

const SETTINGS_KEY = 'mahasena:settings';
const REASONS_KEY = 'mahasena:removal_reasons';

const DEFAULT_REASONS: string[] = [
  'Rule Violation — Post removed for breaking subreddit rules.',
  'Spam — This post has been identified as spam and removed.',
  'Off-Topic — This post is not relevant to this community.',
  'Repost — This content has already been posted recently.',
  'Low Effort — This post does not meet the community\'s quality standards.',
];

/**
 * Default settings for the Mahasena Mod Toolkit.
 * These are used when settings haven't been configured yet.
 */
export interface MahasenaSettings {
  // Watchdog settings
  watchdogEnabled: boolean;
  watchdogPostReportThreshold: number;
  watchdogCommentReportThreshold: number;
  watchdogAction: 'remove' | 'lock' | 'remove_and_lock' | 'notify_only';

  // Gatekeeper settings
  gatekeeperEnabled: boolean;
  gatekeeperMinAccountAgeDays: number;
  gatekeeperMinKarma: number;
  gatekeeperAction: 'comment' | 'comment_and_report' | 'report_only';
  gatekeeperMessage: string;

  // Quick action presets
  quickActionReason1: string;
  quickActionReason2: string;
  quickActionReason3: string;
}

const DEFAULT_SETTINGS: MahasenaSettings = {
  // Watchdog defaults
  watchdogEnabled: true,
  watchdogPostReportThreshold: 3,
  watchdogCommentReportThreshold: 3,
  watchdogAction: 'remove_and_lock',

  // Gatekeeper defaults
  gatekeeperEnabled: true,
  gatekeeperMinAccountAgeDays: 7,
  gatekeeperMinKarma: 10,
  gatekeeperAction: 'comment_and_report',
  gatekeeperMessage:
    '**New Account Notice**: This post was made by a new or low-karma account. ' +
    'Moderators have been notified for review. If you are a genuine user, your post will be approved shortly.',

  // Quick action defaults
  quickActionReason1: 'Rule Violation — Post removed for breaking subreddit rules.',
  quickActionReason2: 'Spam — This post has been identified as spam and removed.',
  quickActionReason3: 'Off-Topic — This post is not relevant to this community.',
};

/**
 * Get all settings, merging stored values with defaults.
 */
export async function getSettings(): Promise<MahasenaSettings> {
  const stored = await redis.hGetAll(SETTINGS_KEY);
  if (!stored || Object.keys(stored).length === 0) {
    return { ...DEFAULT_SETTINGS };
  }

  return {
    watchdogEnabled: stored.watchdogEnabled === 'true',
    watchdogPostReportThreshold: parseInt(stored.watchdogPostReportThreshold || '3', 10),
    watchdogCommentReportThreshold: parseInt(stored.watchdogCommentReportThreshold || '3', 10),
    watchdogAction:
      (stored.watchdogAction as MahasenaSettings['watchdogAction']) || DEFAULT_SETTINGS.watchdogAction,

    gatekeeperEnabled: stored.gatekeeperEnabled !== 'false',
    gatekeeperMinAccountAgeDays: parseInt(stored.gatekeeperMinAccountAgeDays || '7', 10),
    gatekeeperMinKarma: parseInt(stored.gatekeeperMinKarma || '10', 10),
    gatekeeperAction:
      (stored.gatekeeperAction as MahasenaSettings['gatekeeperAction']) || DEFAULT_SETTINGS.gatekeeperAction,
    gatekeeperMessage: stored.gatekeeperMessage || DEFAULT_SETTINGS.gatekeeperMessage,

    quickActionReason1: stored.quickActionReason1 || DEFAULT_SETTINGS.quickActionReason1,
    quickActionReason2: stored.quickActionReason2 || DEFAULT_SETTINGS.quickActionReason2,
    quickActionReason3: stored.quickActionReason3 || DEFAULT_SETTINGS.quickActionReason3,
  };
}

/**
 * Save a partial set of settings, merging with existing values.
 */
export async function saveSettings(updates: Partial<MahasenaSettings>): Promise<void> {
  const toStore: Record<string, string> = {};
  for (const [key, value] of Object.entries(updates)) {
    toStore[key] = String(value);
  }
  await redis.hSet(SETTINGS_KEY, toStore);
}

/**
 * Reset all settings to defaults.
 */
export async function resetSettings(): Promise<void> {
  await redis.del(SETTINGS_KEY);
}

/**
 * Get all removal reasons from the library.
 */
export async function getRemovalReasons(): Promise<string[]> {
  const stored = await redis.get(REASONS_KEY);
  if (!stored) return [...DEFAULT_REASONS];
  try {
    const parsed = JSON.parse(stored) as string[];
    return parsed.length > 0 ? parsed : [...DEFAULT_REASONS];
  } catch {
    return [...DEFAULT_REASONS];
  }
}

/**
 * Save removal reasons to the library.
 */
export async function saveRemovalReasons(reasons: string[]): Promise<void> {
  await redis.set(REASONS_KEY, JSON.stringify(reasons));
}
