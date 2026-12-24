import { useCallback, useEffect, useState } from 'react';
import { Button, ConfigProvider, Flex, Tooltip, Typography } from 'antd';
import { SyncOutlined } from '@ant-design/icons';
import {
  changeSiteUrl,
  createStarService,
  groupIssuesBySite,
} from '@shared/favorites';
import { getIssueInfo } from '@shared/jiraApi';
import { readAll } from '@shared/storage';
import type { FavoriteIssue } from '@shared/types';
import { IssueList } from './components/IssueList';
import { JiraSiteUrl } from './components/JiraSiteUrl';

/**
 * The favorites list: one section per Jira site, listing starred issues with
 * link-out, refresh-from-API, site-URL editing, and per-issue notes.
 * Doubles as the extension's options page (see manifest.config.ts).
 */

type SiteIssues = Record<string, FavoriteIssue[]>;

function OptionsPage() {
  const [sites, setSites] = useState<string[]>([]);
  const [siteIssues, setSiteIssues] = useState<SiteIssues>({});
  const [isUpdating, setIsUpdating] = useState(false);

  const reloadData = useCallback(async () => {
    const items = await readAll();
    const grouped = groupIssuesBySite(items);
    setSites(grouped.sites.filter((siteURL) => (grouped.siteIssues[siteURL]?.length ?? 0) > 0));
    setSiteIssues(grouped.siteIssues);
  }, []);

  useEffect(() => {
    void reloadData();
  }, [reloadData]);

  /** Re-fetches every issue of a site from the Jira API and persists the merged result. */
  const updateIssues = async (siteURL: string) => {
    const issues = siteIssues[siteURL] ?? [];
    setIsUpdating(true);
    try {
      const refreshed = await Promise.all(
        issues.map(async (issue) => {
          try {
            return { ...issue, ...(await getIssueInfo(issue.key, siteURL)) };
          } catch (error) {
            console.error('[Jira Favorites] Failed to get issue info:', error);
            return issue;
          }
        })
      );
      await createStarService(siteURL).bulkSave(refreshed);
      setSiteIssues((prev) => ({ ...prev, [siteURL]: refreshed }));
    } catch (error) {
      console.error('[Jira Favorites] Failed to update issues:', error);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleChangeSiteUrl = async (oldUrl: string, newUrl: string) => {
    try {
      await changeSiteUrl(oldUrl, newUrl);
      await reloadData();
    } catch (error) {
      console.error('[Jira Favorites] Failed to change site URL:', error);
    }
  };

  const handleNoteSave = async (siteURL: string, key: string, note: string) => {
    const issue = siteIssues[siteURL]?.find((item) => item.key === key);
    if (!issue) return;
    const updated = { ...issue, note };
    try {
      await createStarService(siteURL).addStar(key, updated);
      setSiteIssues((prev) => ({
        ...prev,
        [siteURL]: (prev[siteURL] ?? []).map((item) => (item.key === key ? updated : item)),
      }));
    } catch (error) {
      console.error('[Jira Favorites] Failed to save note:', error);
    }
  };

  return (
    <Flex vertical style={{ padding: 24 }}>
      <Typography.Title level={3} style={{ marginTop: 0 }}>
        Jira Favorites
      </Typography.Title>
      {sites.length === 0 && <Typography.Text type="secondary">No Favorite Items</Typography.Text>}
      {sites.map((siteURL) => (
        <div key={siteURL}>
          <Flex align="center" gap={8} style={{ marginTop: 32 }}>
            <JiraSiteUrl
              siteURL={siteURL}
              onChange={(newUrl) => void handleChangeSiteUrl(siteURL, newUrl)}
            />
            <Tooltip title="Update tickets from Jira">
              <Button
                shape="circle"
                size="small"
                icon={<SyncOutlined />}
                onClick={() => void updateIssues(siteURL)}
                loading={isUpdating}
              />
            </Tooltip>
          </Flex>
          <IssueList
            site={siteURL}
            issues={siteIssues[siteURL] ?? []}
            onNoteSave={(key, note) => void handleNoteSave(siteURL, key, note)}
          />
        </div>
      ))}
    </Flex>
  );
}

export function OptionsApp() {
  return (
    <ConfigProvider>
      <OptionsPage />
    </ConfigProvider>
  );
}