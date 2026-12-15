import { useEffect, useState } from 'react';
import { Alert, Button, List, Tag } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { getLegacyDocuments } from '../api/legacy.api';
import { useAuth } from '../auth/AuthProvider';
import { useLegacyPanel } from './LegacyPanelProvider';

export default function LegacyProductResults({ keyword }) {
  const { hasPermission } = useAuth();
  const [q, setQ] = useState('');
  const legacyPanel = useLegacyPanel();
  useEffect(() => { const timer = setTimeout(() => setQ(keyword.trim()), 250); return () => clearTimeout(timer); }, [keyword]);
  const enabled = hasPermission('LEGACY_DOCUMENT_VIEW') && q.length >= 2;
  const query = useQuery({ queryKey: ['legacy-product-search', q], queryFn: () => getLegacyDocuments({ q, scope: 'PRODUCT' }), enabled });
  return <>{enabled && q === keyword.trim() && <>
    {query.isError && <Alert type="error" message="Không thể tìm tài liệu sản phẩm cũ" />}
    {query.data?.data?.length > 0 && <List header={<strong>Tài liệu sản phẩm · Hệ thống cũ</strong>} loading={query.isFetching} dataSource={query.data.data} renderItem={row => <List.Item actions={[<Button key="view" onClick={() => legacyPanel.open(row.EntityId)}>Chi tiết</Button>]}><List.Item.Meta title={<>{row.Name} <Tag color="gold">Hệ thống cũ</Tag></>} description={[row.Code, row.ProductName, row.Customer].filter(Boolean).join(' · ')} /></List.Item>} />}
  </>}</>;
}
