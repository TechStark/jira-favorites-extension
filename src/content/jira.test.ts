import { describe, expect, it } from 'vitest';
import { parseIssueKeyFromUrl, parseMetaDateText } from './jira';

describe('parseIssueKeyFromUrl', () => {
  it('extracts the issue key from a classic /browse/ URL', () => {
    expect(parseIssueKeyFromUrl('https://jira.example.com/browse/CDWEB-6101')).toBe('CDWEB-6101');
  });

  it('extracts the issue key from the new Cloud /jira/browse/ URL scheme', () => {
    expect(parseIssueKeyFromUrl('https://revvity-signals.atlassian.net/jira/browse/CLN-131302')).toBe(
      'CLN-131302'
    );
  });

  it('extracts keys with trailing path segments', () => {
    expect(parseIssueKeyFromUrl('https://jira.example.com/browse/ABC-12/edit')).toBe('ABC-12');
    expect(parseIssueKeyFromUrl('https://jira.example.com/browse/ABC-12?filter=1')).toBe('ABC-12');
    expect(parseIssueKeyFromUrl('https://site.atlassian.net/jira/browse/ABC-12/filter?x=1')).toBe(
      'ABC-12'
    );
  });

  it('handles keys containing hyphens and digits in the project key', () => {
    expect(parseIssueKeyFromUrl('https://jira.example.com/browse/MOB-123')).toBe('MOB-123');
  });

  it('returns null for non-issue URLs', () => {
    expect(parseIssueKeyFromUrl('https://jira.example.com/secure/Dashboard.jspa')).toBeNull();
    expect(parseIssueKeyFromUrl('https://jira.example.com/browse/')).toBeNull();
    expect(parseIssueKeyFromUrl('https://example.com/browse')).toBeNull();
    expect(parseIssueKeyFromUrl('https://site.atlassian.net/jira/projects/ABC')).toBeNull();
  });
});

describe('parseMetaDateText', () => {
  it('parses the Cloud "Updated <date> at <time>" format to ISO', () => {
    expect(parseMetaDateText('Updated December 15, 2023 at 10:11 AM')).toBe(
      new Date('December 15, 2023 10:11 AM').toISOString()
    );
    expect(parseMetaDateText('Updated December 11, 2026 at 6:15 PM')).toBe(
      new Date('December 11, 2026 6:15 PM').toISOString()
    );
  });

  it('returns an empty string for unparseable text', () => {
    expect(parseMetaDateText('Updated 2 days ago')).toBe('');
    expect(parseMetaDateText('')).toBe('');
  });
});