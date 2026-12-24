import { useState } from 'react';
import { Button, Input, Tooltip } from 'antd';
import { CloseOutlined, EditOutlined, SaveOutlined } from '@ant-design/icons';

interface JiraSiteUrlProps {
  siteURL: string;
  onChange: (newUrl: string) => void;
}

/** Inline-editable Jira site URL heading. */
export function JiraSiteUrl({ siteURL, onChange }: JiraSiteUrlProps) {
  const [editMode, setEditMode] = useState(false);
  const [value, setValue] = useState(siteURL);

  const enterEditMode = () => {
    setValue(siteURL);
    setEditMode(true);
  };

  const save = () => {
    if (value) onChange(value);
    setEditMode(false);
  };

  const cancel = () => {
    setValue(siteURL);
    setEditMode(false);
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      {editMode ? (
        <Input
          style={{ width: 300 }}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onPressEnter={save}
        />
      ) : (
        <h3 style={{ margin: 0 }}>{siteURL}</h3>
      )}
      <Tooltip title="Change Jira URL">
        <Button type="text" size="small" icon={<EditOutlined />} onClick={enterEditMode} hidden={editMode} />
      </Tooltip>

      {editMode && (
        <>
          <Tooltip title="Save">
            <Button type="text" size="small" icon={<SaveOutlined />} onClick={save} />
          </Tooltip>
          <Tooltip title="Cancel">
            <Button type="text" size="small" icon={<CloseOutlined />} onClick={cancel} />
          </Tooltip>
        </>
      )}
    </div>
  );
}