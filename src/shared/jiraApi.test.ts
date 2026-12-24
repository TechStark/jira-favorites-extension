import { afterEach, describe, expect, it, vi } from 'vitest';
import { getIssueInfo } from './jiraApi';

function mockFetchJson(body: unknown, init: ResponseInit = { status: 200 }) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), init));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getIssueInfo', () => {
  it('maps the REST API payload to JiraIssueInfo', async () => {
    mockFetchJson({
      fields: {
        summary: 'Something is broken',
        status: { name: 'In Progress' },
        updated: '2023-12-15T10:11:00.000+0800',
        creator: { displayName: 'Alice', avatarUrls: { '48x48': 'https://a.example/48.png' } },
        assignee: { displayName: 'Bob', avatarUrls: { '48x48': 'https://b.example/48.png' } },
      },
    });

    await expect(getIssueInfo('PROJ-1', 'https://jira.example.com')).resolves.toEqual({
      title: 'Something is broken',
      status: 'In Progress',
      updated: '2023-12-15T10:11:00.000+0800',
      creator: { displayName: 'Alice', avatarUrl: 'https://a.example/48.png' },
      assignee: { displayName: 'Bob', avatarUrl: 'https://b.example/48.png' },
    });
  });

  it('requests the v2 issue REST endpoint of the given site', async () => {
    const fetchMock = mockFetchJson({ fields: {} });

    await getIssueInfo('PROJ-1', 'https://jira.example.com');

    expect(fetchMock).toHaveBeenCalledWith('https://jira.example.com/rest/api/2/issue/PROJ-1', {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    });
  });

  it('tolerates missing fields (unassigned issue, etc.)', async () => {
    mockFetchJson({ fields: { summary: 'No assignee yet' } });

    await expect(getIssueInfo('PROJ-2')).resolves.toEqual({
      title: 'No assignee yet',
      status: undefined,
      updated: undefined,
      creator: undefined,
      assignee: undefined,
    });
  });

  it('rejects on non-OK responses', async () => {
    mockFetchJson({ errorMessages: ['Issue Does Not Exist'] }, { status: 404, statusText: 'Not Found' });

    await expect(getIssueInfo('PROJ-404', 'https://jira.example.com')).rejects.toThrow(
      'Jira API request failed: 404 Not Found'
    );
  });
});