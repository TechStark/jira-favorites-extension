import { describe, expect, it } from 'vitest';
import { parseIssueKeyFromUrl } from './jira';

describe('parseIssueKeyFromUrl', () => {
  it('extracts the issue key from a /browse/ URL', () => {
    expect(parseIssueKeyFromUrl('https://jira.example.com/browse/CDWEB-6101')).toBe('CDWEB-6101');
  });

  it('extracts keys with trailing path segments', () => {
    expect(parseIssueKeyFromUrl('https://jira.example.com/browse/ABC-12/edit')).toBe('ABC-12');
    expect(parseIssueKeyFromUrl('https://jira.example.com/browse/ABC-12?filter=1')).toBe('ABC-12');
  });

  it('handles keys containing hyphens and digits in the project key', () => {
    expect(parseIssueKeyFromUrl('https://jira.example.com/browse/MOB-123')).toBe('MOB-123');
  });

  it('returns null for non-issue URLs', () => {
    expect(parseIssueKeyFromUrl('https://jira.example.com/secure/Dashboard.jspa')).toBeNull();
    expect(parseIssueKeyFromUrl('https://jira.example.com/browse/')).toBeNull();
    expect(parseIssueKeyFromUrl('https://example.com/browse')).toBeNull();
  });
});