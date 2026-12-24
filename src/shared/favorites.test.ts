import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  changeSiteUrl,
  createStarService,
  getSites,
  groupIssuesBySite,
} from './favorites';
import type { FavoriteIssue, StorageItems } from './types';

/**
 * In-memory mock of chrome.storage.sync matching the promise-based API
 * (get/set/remove return promises and reject on lastError in real Chrome).
 */
function createStorageMock() {
  let store: StorageItems = {};
  return {
    get: vi.fn(async (keys?: string | string[] | null) => {
      if (keys === null || keys === undefined) return { ...store };
      const list = Array.isArray(keys) ? keys : [keys];
      const result: StorageItems = {};
      for (const key of list) {
        if (key in store) result[key] = store[key];
      }
      return result;
    }),
    set: vi.fn(async (items: StorageItems) => {
      Object.assign(store, items);
    }),
    remove: vi.fn(async (keys: string | string[]) => {
      for (const key of Array.isArray(keys) ? keys : [keys]) {
        delete store[key];
      }
    }),
    seed: (items: StorageItems) => {
      store = { ...items };
    },
    dump: () => ({ ...store }),
  };
}

const SITE_A = 'https://jira-a.example.com';
const SITE_B = 'https://jira-b.example.com';

function makeIssue(key: string, overrides: Partial<FavoriteIssue> = {}): FavoriteIssue {
  return { key, time: 1_700_000_000_000, title: `Issue ${key}`, ...overrides };
}

let storage: ReturnType<typeof createStorageMock>;

beforeEach(() => {
  storage = createStorageMock();
  vi.stubGlobal('chrome', { storage: { sync: storage } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createStarService', () => {
  it('registers the site and stores favorites under the s<index>.<KEY> key format', async () => {
    const service = createStarService(SITE_A);
    await service.addStar('PROJ-1', makeIssue('PROJ-1'));

    expect(storage.dump()).toEqual({
      sites: [SITE_A],
      's0.PROJ-1': makeIssue('PROJ-1'),
    });
  });

  it('round-trips getStar and removeStar', async () => {
    const service = createStarService(SITE_A);
    await service.addStar('PROJ-1', makeIssue('PROJ-1', { note: 'hello' }));

    await expect(service.getStar('PROJ-1')).resolves.toEqual(makeIssue('PROJ-1', { note: 'hello' }));

    await service.removeStar('PROJ-1');
    await expect(service.getStar('PROJ-1')).resolves.toBeUndefined();
  });

  it('returns undefined for an issue on an unregistered site', async () => {
    // Site never starred: getStar must not register it, and the degenerate
    // `s-1.<KEY>` lookup key simply never matches a stored entry.
    const service = createStarService(SITE_A);
    await expect(service.getStar('PROJ-1')).resolves.toBeUndefined();
    expect(await getSites()).toEqual([]);
  });

  it('reuses an empty placeholder slot before appending', async () => {
    storage.seed({ sites: ['', SITE_B] });
    const service = createStarService(SITE_A);
    await service.addStar('PROJ-1', makeIssue('PROJ-1'));

    expect(await getSites()).toEqual([SITE_A, SITE_B]);
    expect(storage.dump()['s0.PROJ-1']).toEqual(makeIssue('PROJ-1'));
  });

  it('assigns increasing site indexes for distinct sites', async () => {
    await createStarService(SITE_A).addStar('PROJ-1', makeIssue('PROJ-1'));
    await createStarService(SITE_B).addStar('PROJ-2', makeIssue('PROJ-2'));

    expect(await getSites()).toEqual([SITE_A, SITE_B]);
    expect(storage.dump()['s0.PROJ-1']).toBeDefined();
    expect(storage.dump()['s1.PROJ-2']).toBeDefined();
  });

  it('bulkSave writes every issue under the site prefix', async () => {
    const service = createStarService(SITE_A);
    const issues = [makeIssue('PROJ-1'), makeIssue('PROJ-2')];
    await service.bulkSave(issues);

    expect(storage.dump()).toEqual({
      sites: [SITE_A],
      's0.PROJ-1': issues[0],
      's0.PROJ-2': issues[1],
    });
  });
});

describe('changeSiteUrl', () => {
  it('renames the site URL in place when the new URL is unused', async () => {
    storage.seed({ sites: [SITE_A], 's0.PROJ-1': makeIssue('PROJ-1') });
    const NEW_SITE = 'https://jira-new.example.com';

    await changeSiteUrl(SITE_A, NEW_SITE);

    expect(await getSites()).toEqual([NEW_SITE]);
    expect(storage.dump()['s0.PROJ-1']).toEqual(makeIssue('PROJ-1'));
  });

  it('merges favorites into the existing entry and blanks the old slot', async () => {
    storage.seed({
      sites: [SITE_A, SITE_B],
      's0.PROJ-1': makeIssue('PROJ-1'),
      's1.PROJ-2': makeIssue('PROJ-2'),
    });

    await changeSiteUrl(SITE_A, SITE_B);

    expect(await getSites()).toEqual(['', SITE_B]);
    expect(storage.dump()['s1.PROJ-1']).toEqual(makeIssue('PROJ-1'));
    expect(storage.dump()['s1.PROJ-2']).toEqual(makeIssue('PROJ-2'));
    expect(storage.dump()['s0.PROJ-1']).toBeUndefined();
  });

  it('is a no-op for identical or unknown URLs', async () => {
    storage.seed({ sites: [SITE_A] });

    await changeSiteUrl(SITE_A, SITE_A);
    await changeSiteUrl('https://unknown.example.com', SITE_A);

    expect(await getSites()).toEqual([SITE_A]);
  });
});

describe('groupIssuesBySite', () => {
  it('groups favorites by their site index prefix', () => {
    const items: StorageItems = {
      sites: [SITE_A, SITE_B],
      's0.PROJ-1': makeIssue('PROJ-1'),
      's0.PROJ-2': makeIssue('PROJ-2'),
      's1.PROJ-3': makeIssue('PROJ-3'),
    };

    expect(groupIssuesBySite(items)).toEqual({
      sites: [SITE_A, SITE_B],
      siteIssues: {
        [SITE_A]: [items['s0.PROJ-1'], items['s0.PROJ-2']],
        [SITE_B]: [items['s1.PROJ-3']],
      },
    });
  });

  it('returns empty groups when nothing is stored', () => {
    expect(groupIssuesBySite({})).toEqual({ sites: [], siteIssues: {} });
  });
});