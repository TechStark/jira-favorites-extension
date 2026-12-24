import { getIssueInfo } from './jiraApi';
import { read, readAll, remove, write } from './storage';
import type { FavoriteIssue, StorageItems } from './types';

/**
 * All extension data in chrome.storage.sync, kept in a shape that predates
 * this module so existing users' favorites keep working:
 *
 *   {
 *     "sites": ["https://jira-a.example.com", "https://jira-b.example.com"],
 *     "s0.PROJ-123": { key, time, title, status, updated, ... },
 *     "s1.PROJ-7":   { ... }
 *   }
 *
 * Each known site gets an index into the `sites` array; its favorites are
 * stored under `s<index>.<ISSUE-KEY>`. A site can hold an empty-string slot
 * (left behind when two site URLs are merged — see changeSiteUrl); the next
 * newly starred site reuses such a slot. Do not change the key format
 * without a storage migration.
 */

const SITES_KEY = 'sites';

export interface StarService {
  getStar(issueKey: string): Promise<FavoriteIssue | undefined>;
  addStar(issueKey: string, favorite: FavoriteIssue): Promise<FavoriteIssue>;
  removeStar(issueKey: string): Promise<void>;
  bulkSave(issues: FavoriteIssue[]): Promise<FavoriteIssue[]>;
  /** Re-fetches the issue from the Jira API and merges fresh info into the stored favorite. */
  updateIssueInfo(issueKey: string): Promise<void>;
}

export async function getSites(): Promise<string[]> {
  const items = await read([SITES_KEY]);
  return (items[SITES_KEY] as string[] | undefined) ?? [];
}

async function saveSites(sites: string[]): Promise<void> {
  await write({ [SITES_KEY]: sites });
}

/**
 * Returns the index of `siteURL` in the sites array. When `needSave` is set
 * and the site is unknown, it is appended (or an empty placeholder slot is
 * reused) and persisted. Without `needSave`, unknown sites yield -1.
 */
async function getSiteIndex(siteURL: string, needSave: boolean): Promise<number> {
  const sites = await getSites();
  const index = sites.findIndex((url) => url === siteURL);
  if (index >= 0) return index;
  if (!needSave) return -1;

  const emptyIndex = sites.indexOf('');
  if (emptyIndex >= 0) {
    sites[emptyIndex] = siteURL;
    await saveSites(sites);
    return emptyIndex;
  }

  sites.push(siteURL);
  await saveSites(sites);
  return sites.length - 1;
}

const formatIssueKey = (siteIndex: number, issueKey: string) => `s${siteIndex}.${issueKey}`;

/**
 * Creates the favorites API bound to one Jira site URL. Used by the content
 * script (star button) and the options page (favorites list).
 */
export function createStarService(siteURL: string): StarService {
  // Note: for an unregistered site with needSave=false the key degenerates to
  // `s-1.<ISSUE-KEY>`, which simply never matches a stored entry — kept for
  // backward compatibility with the original implementation.
  const getStoreKey = async (issueKey: string, needSave = false) =>
    formatIssueKey(await getSiteIndex(siteURL, needSave), issueKey);

  const getStar = async (issueKey: string): Promise<FavoriteIssue | undefined> => {
    const key = await getStoreKey(issueKey);
    const items = await read([key]);
    return items[key] as FavoriteIssue | undefined;
  };

  const removeStar = async (issueKey: string): Promise<void> => {
    const key = await getStoreKey(issueKey);
    await remove(key);
  };

  const addStar = async (issueKey: string, favorite: FavoriteIssue): Promise<FavoriteIssue> => {
    const key = await getStoreKey(issueKey, true);
    await write({ [key]: favorite });
    return favorite;
  };

  const bulkSave = async (issues: FavoriteIssue[]): Promise<FavoriteIssue[]> => {
    const siteIndex = await getSiteIndex(siteURL, true);
    const data: StorageItems = {};
    for (const issue of issues) {
      data[formatIssueKey(siteIndex, issue.key)] = issue;
    }
    await write(data);
    return issues;
  };

  const updateIssueInfo = async (issueKey: string): Promise<void> => {
    try {
      const newInfo = await getIssueInfo(issueKey, siteURL);
      const favorite = await getStar(issueKey);
      if (!favorite) return;
      await addStar(issueKey, { ...favorite, ...newInfo });
    } catch (error) {
      console.error('[Jira Favorites] Failed to update issue info:', error);
    }
  };

  return { getStar, addStar, removeStar, bulkSave, updateIssueInfo };
}

/**
 * Renames a site URL in place. When the new URL already exists in the sites
 * array, the two entries are merged: the target's favorites move under the
 * existing entry's index and the target slot becomes an empty placeholder.
 */
export async function changeSiteUrl(oldUrl: string, newUrl: string): Promise<void> {
  if (oldUrl === newUrl) return;

  const items = await readAll();
  const sites = (items[SITES_KEY] as string[] | undefined) ?? [];

  const targetIndex = sites.indexOf(oldUrl);
  if (targetIndex < 0) return;

  const existingIndex = sites.indexOf(newUrl);
  if (existingIndex >= 0) {
    const newSites = sites.map((url, index) => (index === targetIndex ? '' : url));
    const oldPrefix = `s${targetIndex}.`;
    const newPrefix = `s${existingIndex}.`;
    const oldIssueKeys = Object.keys(items).filter((key) => key.startsWith(oldPrefix));
    const moved: StorageItems = {};
    for (const key of oldIssueKeys) {
      moved[key.replace(oldPrefix, newPrefix)] = items[key];
    }
    await write({ ...moved, [SITES_KEY]: newSites });
    await remove(oldIssueKeys);
  } else {
    const newSites = sites.map((url, index) => (index === targetIndex ? newUrl : url));
    await write({ [SITES_KEY]: newSites });
  }
}

/**
 * Splits raw storage items into the configured sites list and each site's
 * favorites, grouped by the `s<index>.` key prefix.
 */
export function groupIssuesBySite(items: StorageItems): {
  sites: string[];
  siteIssues: Record<string, FavoriteIssue[]>;
} {
  const sites = (items[SITES_KEY] as string[] | undefined) ?? [];
  const siteIssues: Record<string, FavoriteIssue[]> = {};
  sites.forEach((siteURL, index) => {
    const prefix = `s${index}.`;
    siteIssues[siteURL] = Object.keys(items)
      .filter((key) => key.startsWith(prefix))
      .map((key) => items[key] as FavoriteIssue);
  });
  return { sites, siteIssues };
}