import { useEffect, useMemo, useState } from 'react';
import { AutoComplete, Input, Select, Space, Spin, Tag } from 'antd';
import { FileText, Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { searchProcessEntities } from '../api/process.api';
import { useLegacyPanel } from './LegacyPanelProvider';
import { useAuth } from '../auth/AuthProvider';

const typeMeta = {
  PROCESS: { label: 'Quy trình', group: 'Quy trình' },
  GUIDE: { label: 'Hướng dẫn', group: 'Hướng dẫn' },
  FORM: { label: 'Biểu mẫu', group: 'Biểu mẫu' }
};

const typeOptions = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'PROCESS', label: 'Quy trình' },
  { value: 'GUIDE', label: 'Hướng dẫn' },
  { value: 'FORM', label: 'Biểu mẫu' }
];

const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function Highlight({ children, keyword }) {
  const text = String(children || '');
  const term = keyword.trim();
  if (!term) return text;
  const parts = text.split(new RegExp(`(${escapeRegExp(term)})`, 'ig'));
  return parts.map((part, index) => part.toLocaleLowerCase('vi') === term.toLocaleLowerCase('vi')
    ? <mark key={index}>{part}</mark>
    : part);
}

function ResultOption({ item, keyword }) {
  const meta = typeMeta[item.EntityType] || typeMeta.PROCESS;
  return <div className="process-search-result">
    <span className={`process-search-result__icon is-${item.EntityType?.toLowerCase()}`}><FileText size={15} /></span>
    <div className="process-search-result__copy">
      <div><span className="process-search-result__type">{meta.label}</span><strong><Highlight keyword={keyword}>{item.Code}</Highlight></strong>{item.Source === 'LEGACY' && <Tag color="gold">Hệ thống cũ</Tag>}</div>
      <span><Highlight keyword={keyword}>{item.Name}</Highlight></span>
      {item.EntityType !== 'PROCESS' && item.ProcessCode && <small>Thuộc {item.ProcessCode} · {item.ProcessName}</small>}
    </div>
  </div>;
}

export default function ProcessSearchBox({ value, onChange, onSelectResult, placeholder = 'Mã hoặc tên quy trình, hướng dẫn, biểu mẫu...' }) {
  const [entityType, setEntityType] = useState('ALL');
  const { hasPermission } = useAuth();
  const canViewLegacy = hasPermission('LEGACY_DOCUMENT_VIEW');
  const [source, setSource] = useState('ALL');
  const legacyPanel = useLegacyPanel();
  const [debouncedKeyword, setDebouncedKeyword] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedKeyword(String(value || '').trim()), 250);
    return () => clearTimeout(timer);
  }, [value]);

  const query = useQuery({
    queryKey: ['process-unified-search', debouncedKeyword, entityType, source],
    queryFn: () => searchProcessEntities({ q: debouncedKeyword, type: entityType, source, limit: 15 }),
    enabled: debouncedKeyword.length >= 2,
    staleTime: 30000
  });

  const currentKeyword = String(value || '').trim();
  const isWaitingForDebounce = currentKeyword.length >= 2 && currentKeyword !== debouncedKeyword;
  const options = useMemo(() => isWaitingForDebounce ? [] : ['PROCESS', 'GUIDE', 'FORM'].map(type => {
    const rows = (query.data || []).filter(item => item.EntityType === type);
    return rows.length ? {
      label: <span className="process-search-group">{typeMeta[type].group}<em>{rows.length}</em></span>,
      options: rows.map(item => ({
        value: `${item.Source || 'CURRENT'}:${item.EntityType}:${item.EntityId}`,
        label: <ResultOption item={item} keyword={debouncedKeyword} />,
        result: item
      }))
    } : null;
  }).filter(Boolean), [query.data, debouncedKeyword, isWaitingForDebounce]);

  const emptyText = currentKeyword.length < 2
    ? 'Nhập ít nhất 2 ký tự để tìm kiếm'
    : isWaitingForDebounce || query.isFetching ? <span className="process-search-loading"><Spin size="small" /> Đang tìm kiếm...</span>
      : query.isError ? 'Không thể tìm kiếm. Vui lòng thử lại.' : 'Không tìm thấy kết quả phù hợp';

  return <><Space.Compact block className="process-search-box">
    <Select aria-label="Loại nội dung tìm kiếm" value={entityType} options={typeOptions} onChange={setEntityType} popupMatchSelectWidth={150} />
    {canViewLegacy && <Select aria-label="Nguồn tài liệu" value={source} onChange={setSource} options={[{ value: 'ALL', label: 'Mọi nguồn' }, { value: 'CURRENT', label: 'Hiện tại' }, { value: 'LEGACY', label: 'Hệ thống cũ' }]} popupMatchSelectWidth={150} />}
    <AutoComplete
      value={value}
      options={options}
      onChange={onChange}
      onSelect={(_, option) => {
        onChange?.(option.result.Code);
        if (option.result.Source === 'LEGACY') legacyPanel.open(option.result.EntityId);
        else { legacyPanel.close(); onSelectResult?.(option.result); }
      }}
      filterOption={false}
      notFoundContent={emptyText}
      popupMatchSelectWidth={520}
      className="process-search-autocomplete"
    >
      <Input allowClear prefix={<Search size={17} />} placeholder={placeholder} />
    </AutoComplete>
  </Space.Compact></>;
}
