import { useEffect, useState } from 'react';
import { Alert, Button, Empty, Input, Pagination, Select, Table, Tag } from 'antd';
import { ChevronRight, Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { getLegacyDocuments } from '../../api/legacy.api';
import { useLegacyPanel } from '../../components/LegacyPanelProvider';

const PAGE_SIZE = 30;
const labels = { PROCESS: 'Quy trình', GUIDE: 'Hướng dẫn', FORM: 'Biểu mẫu', PRODUCT: 'Tài liệu sản phẩm' };
export default function LegacyDocumentsPage() {
  const [keyword, setKeyword] = useState('');
  const [q, setQ] = useState('');
  const [type, setType] = useState('ALL');
  const [page, setPage] = useState(1);
  const { id: selected, open: setSelected } = useLegacyPanel();
  useEffect(() => { const timer = setTimeout(() => { setQ(keyword.trim()); setPage(1); }, 250); return () => clearTimeout(timer); }, [keyword]);
  const query = useQuery({ queryKey: ['legacy-documents', q, type, page], queryFn: () => getLegacyDocuments({ q, type, page }) });
  const rows = query.data?.data || [];
  const total = query.data?.total || 0;
  useEffect(() => {
    if (query.isSuccess && !query.isFetching && rows.length === 0 && page > 1) setPage(1);
  }, [query.isSuccess, query.isFetching, rows.length, page]);
  const columns = [
    { title: 'Loại', dataIndex: 'EntityType', width: 165, render: value => labels[value] },
    { title: 'Mã', dataIndex: 'Code', width: 165, render: (value, row) => <Button type="link" className="process-code" onClick={event => { event.stopPropagation(); setSelected(row.EntityId); }}>{value || '—'}</Button> },
    { title: 'Tên tài liệu', dataIndex: 'Name', render: value => <span className="process-name">{value || '—'}</span> },
    { title: 'Sản phẩm', dataIndex: 'ProductName', width: 280, render: value => value || '—' },
    { title: 'Nguồn', width: 125, render: () => <Tag color="gold">Hệ thống cũ</Tag> },
    { title: '', width: 42, render: () => <ChevronRight size={16} className="row-action" /> }
  ];
  return <div className="process-workspace legacy-workspace">
    <main className="process-main">
      <div className="process-titlebar"><div><h1>Tài liệu hệ thống cũ</h1><p>Tra cứu quy trình, hướng dẫn, biểu mẫu và tài liệu sản phẩm lịch sử</p></div></div>
      <section className="process-table-card">
        <div className="process-filters legacy-filters">
          <div className="filter-field filter-search"><label htmlFor="legacy-keyword">Tìm kiếm</label><Input id="legacy-keyword" allowClear prefix={<Search size={17} />} placeholder="Mã, tên, sản phẩm, khách hàng..." value={keyword} onChange={event => setKeyword(event.target.value)} /></div>
          <div className="filter-field"><label htmlFor="legacy-type">Loại tài liệu</label><Select id="legacy-type" aria-label="Loại tài liệu cũ" value={type} onChange={value => { setType(value); setPage(1); }} options={[{ value: 'ALL', label: 'Tất cả loại' }, ...Object.entries(labels).map(([value, label]) => ({ value, label }))]} /></div>
        </div>
        {query.isError && <Alert type="error" message="Không tải được tài liệu cũ. Vui lòng thử lại." action={<Button size="small" onClick={() => query.refetch()}>Thử lại</Button>} />}
        <Table className="process-table" rowKey="EntityId" loading={query.isFetching} dataSource={rows} columns={columns} pagination={false} scroll={{ x: 1050 }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không tìm thấy tài liệu cũ phù hợp" /> }}
          rowClassName={row => row.EntityId === selected ? 'selected-process-row' : ''}
          onRow={row => ({ onClick: () => setSelected(row.EntityId), style: { cursor: 'pointer' } })} />
        <div className="process-pagination"><span>Hiển thị {rows.length ? (page - 1) * PAGE_SIZE + 1 : 0}–{rows.length ? (page - 1) * PAGE_SIZE + rows.length : 0} trong {total} kết quả</span><Pagination current={page} pageSize={PAGE_SIZE} total={total} showSizeChanger={false} onChange={setPage} /></div>
      </section>
    </main>
  </div>;
}
