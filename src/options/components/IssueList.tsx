import { useMemo, useState } from 'react';
import { Input, Table } from 'antd';
import type { TableColumnsType } from 'antd';
import { EditOutlined, StarFilled, StarOutlined } from '@ant-design/icons';
import TimeAgo from 'react-timeago';
import { createStarService } from '@shared/favorites';
import type { FavoriteIssue, JiraUser } from '@shared/types';
import styles from './style.module.less';

const { TextArea } = Input;

interface IssueListProps {
  /** Jira site URL; used to build issue links and the storage-bound star service. */
  site: string;
  issues: FavoriteIssue[];
  onNoteSave: (key: string, note: string) => void;
}

function StarIcon({ starred, onClick }: { starred: boolean; onClick: () => void }) {
  return (
    <span style={{ marginRight: 6 }}>
      {starred ? (
        <StarFilled className={styles.starIcon} style={{ color: 'orange' }} onClick={onClick} />
      ) : (
        <StarOutlined className={styles.starIcon} onClick={onClick} />
      )}
    </span>
  );
}

function User({ user }: { user?: JiraUser }) {
  const { displayName, avatarUrl } = user ?? {};
  return (
    <span>
      <img className={styles.userAvatar} src={avatarUrl} alt={displayName} />
      <span style={{ marginLeft: 4 }}>{displayName}</span>
    </span>
  );
}

/** Table of starred issues for one Jira site. */
export function IssueList({ site, issues, onNoteSave }: IssueListProps) {
  const starService = useMemo(() => createStarService(site), [site]);
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  // Keys unstarred during this session: the row stays visible (with an
  // outline star) until the page is reloaded or the star is toggled back on.
  const [unstarredKeys, setUnstarredKeys] = useState<string[]>([]);

  const isStarred = (key: string) => !unstarredKeys.includes(key);

  const handleStarIconClick = (key: string, starred: boolean) => {
    if (starred) {
      void starService.removeStar(key).then(() => {
        setUnstarredKeys((keys) => [...keys, key]);
      });
    } else {
      const favorite = issues.find((issue) => issue.key === key);
      if (!favorite) return;
      void starService.addStar(key, favorite).then(() => {
        setUnstarredKeys((keys) => keys.filter((k) => k !== key));
      });
    }
  };

  const handleNoteEditSave = (key: string, value: string) => {
    onNoteSave(key, value);
    setEditingNoteKey(null);
  };

  const columns: TableColumnsType<FavoriteIssue> = [
    {
      title: 'Starred Time',
      align: 'left',
      width: 150,
      render: (_value, record) => {
        const { key } = record;
        const starred = isStarred(key);
        return (
          <div>
            <StarIcon starred={starred} onClick={() => handleStarIconClick(key, starred)} />
            <TimeAgo date={record.time} title={new Date(record.time).toLocaleString()} />
          </div>
        );
      },
      sorter: (a, b) => a.time - b.time,
      defaultSortOrder: 'descend',
    },
    {
      title: 'Issue Key',
      align: 'left',
      width: 150,
      render: (_value, record) => {
        const { key } = record;
        return (
          <a target="_blank" rel="noopener noreferrer" href={`${site}/browse/${key}`}>
            {key}
          </a>
        );
      },
    },
    {
      title: 'Title',
      dataIndex: 'title',
    },
    {
      title: 'Status',
      dataIndex: 'status',
      width: 150,
      sorter: (a, b) => {
        const statusA = a.status ?? '';
        const statusB = b.status ?? '';
        if (statusA < statusB) return -1;
        if (statusA > statusB) return 1;
        return 0;
      },
    },
    {
      title: 'Updated Time',
      width: 150,
      render: (_value, record) => {
        const { updated } = record;
        if (!updated) return null;
        return <TimeAgo date={updated} title={new Date(updated).toLocaleString()} />;
      },
      sorter: (a, b) => {
        const getTime = (x: FavoriteIssue) => new Date(x.updated ?? 0).getTime();
        return getTime(a) - getTime(b);
      },
      sortDirections: ['descend', 'ascend'],
    },
    {
      title: 'Assignee',
      dataIndex: 'assignee',
      width: 200,
      render: (_value, record) => <User user={record.assignee} />,
      sorter: (a, b) => {
        const name1 = a.assignee?.displayName ?? '';
        const name2 = b.assignee?.displayName ?? '';
        return name1.localeCompare(name2);
      },
    },
    {
      title: 'Reporter',
      dataIndex: 'creator',
      width: 200,
      render: (_value, record) => <User user={record.creator} />,
      sorter: (a, b) => {
        const name1 = a.creator?.displayName ?? '';
        const name2 = b.creator?.displayName ?? '';
        return name1.localeCompare(name2);
      },
    },
    {
      title: 'Note',
      dataIndex: 'note',
      width: 300,
      render: (_value, record) => {
        const { key, note } = record;

        if (editingNoteKey === key) {
          return (
            <TextArea
              autoFocus
              defaultValue={note ?? ''}
              autoSize={{ minRows: 1, maxRows: 5 }}
              onBlur={(e) => handleNoteEditSave(key, e.target.value)}
              onKeyDown={(e) => {
                // Save and exit edit mode when Ctrl+Enter or Command+Enter is pressed
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  handleNoteEditSave(key, (e.target as HTMLTextAreaElement).value);
                }
              }}
            />
          );
        }

        return (
          <div className={styles.noteCell}>
            <div style={{ paddingRight: 25 }}>{note ?? ''}</div>
            <EditOutlined
              className={styles.noteEditIcon}
              style={{ opacity: 0, transition: 'opacity 0.3s' }}
              onClick={() => setEditingNoteKey(key)}
            />
          </div>
        );
      },
    },
  ];

  return (
    <Table<FavoriteIssue>
      size="small"
      columns={columns}
      dataSource={issues}
      pagination={false}
      rowClassName={() => styles.tableRow}
    />
  );
}