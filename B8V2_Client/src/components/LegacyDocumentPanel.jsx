import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Empty, Modal, Popconfirm, Skeleton, Tabs, Tag, message } from 'antd';
import { Eye, FileText, History, Trash2, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { deleteLegacyDocument, deleteLegacyVersion, getLegacyDetail, getLegacyPdf } from '../api/legacy.api';
import { useAuth } from '../auth/AuthProvider';

const labels = { PROCESS: 'Quy trình', GUIDE: 'Hướng dẫn', FORM: 'Biểu mẫu', PRODUCT: 'Tài liệu sản phẩm' };
const formatDate = value => value ? dayjs(value).format('DD/MM/YYYY') : 'Chưa rõ ngày hiệu lực';
function InfoRow({ label, children }) {
  return <div className="product-info-row"><span>{label}</span><strong>{children || '—'}</strong></div>;
}

export default function LegacyDocumentPanel({ id, onClose }) {
  const qc = useQueryClient();
  const { hasPermission } = useAuth();
  const canDelete = hasPermission('LEGACY_DOCUMENT_DELETE');
  const query = useQuery({ queryKey: ['legacy-document', id], queryFn: () => getLegacyDetail(id), enabled: Boolean(id) });
  const [pdf, setPdf] = useState(null);
  const [loading, setLoading] = useState(null);
  const [selectedVersionId, setSelectedVersionId] = useState(null);
  const [tab, setTab] = useState('overview');
  const request = useRef(0);
  const deletion = useMutation({
    mutationFn: ({ versionId }) => versionId ? deleteLegacyVersion(versionId) : deleteLegacyDocument(id),
    onSuccess: () => {
      request.current++;
      setPdf(null);
      qc.invalidateQueries({ predicate: query => ['legacy-document', 'legacy-documents', 'legacy-product-search', 'process-unified-search'].includes(query.queryKey[0]) });
      message.success('Đã xóa vĩnh viễn dữ liệu tài liệu cũ khỏi database.');
      onClose();
    },
    onError: error => message.error(error.response?.data?.message || 'Không thể xóa tài liệu cũ.')
  });
  useEffect(() => { request.current++; setPdf(null); setLoading(null); setSelectedVersionId(null); setTab('overview'); return () => { request.current++; }; }, [id]);
  useEffect(() => () => { if (pdf) URL.revokeObjectURL(pdf.url); }, [pdf]);
  const document = query.data?.document;
  const versions = query.data?.versions || [];
  const selectedVersion = versions.find(version => version.Id === selectedVersionId) || versions[0];
  const view = async version => {
    const ticket = ++request.current;
    setLoading(version.Id);
    try {
      const blob = await getLegacyPdf(version.Id);
      if (ticket === request.current) setPdf({ url: URL.createObjectURL(blob), name: version.OriginalName || [document?.Code, 'Phiên bản ' + (version.VersionCode || 'không xác định')].filter(Boolean).join(' · ') });
    } catch { if (ticket === request.current) message.error('Không thể mở PDF hệ thống cũ. File có thể không còn tồn tại.'); }
    finally { if (ticket === request.current) setLoading(null); }
  };
  const viewButton = (version, compact = false) => <Button
    className="file-viewer-button" type={compact ? 'link' : 'primary'} size={compact ? 'small' : 'middle'} block={!compact}
    icon={<Eye size={compact ? 14 : 16} />} loading={loading === version.Id}
    disabled={deletion.isPending || version.FileStatus !== 'AVAILABLE' || (loading !== null && loading !== version.Id)}
    onClick={event => { event.stopPropagation(); view(version); }}>Xem PDF</Button>;
  const overview = <>
    <div className="drawer-section legacy-panel-notice"><Alert type="info" showIcon message="Tài liệu lịch sử — chỉ tham khảo" /></div>
    <div className="drawer-section product-info-list">
      <InfoRow label="Loại tài liệu">{labels[document?.EntityType]}</InfoRow>
      <InfoRow label="Tên tài liệu">{document?.Name}</InfoRow>
      {document?.ParentCode && <InfoRow label="Quy trình liên quan">{[document.ParentCode, document.ParentName].filter(Boolean).join(' · ')}</InfoRow>}
      {document?.ProductName && <InfoRow label="Sản phẩm">{document.ProductName}</InfoRow>}
      {document?.Customer && <InfoRow label="Khách hàng">{document.Customer}</InfoRow>}
      <InfoRow label="Số phiên bản">{versions.length}</InfoRow>
      <InfoRow label="Phiên bản đang chọn">{selectedVersion?.VersionCode}</InfoRow>
      <InfoRow label="Ngày hiệu lực cũ">{selectedVersion && formatDate(selectedVersion.EffectiveDate)}</InfoRow>
    </div>
    {selectedVersion && <div className="drawer-section legacy-panel-actions">{viewButton(selectedVersion)}<Button block icon={<History size={16} />} onClick={() => setTab('history')}>Lịch sử phiên bản</Button></div>}
    {canDelete && <div className="drawer-section legacy-panel-actions"><Popconfirm
      title="Xóa vĩnh viễn toàn bộ tài liệu cũ này?"
      description={document?.EntityType === 'PROCESS' ? 'Xóa hẳn quy trình, mọi phiên bản, hướng dẫn, biểu mẫu và dữ liệu phụ thuộc khỏi database. Không thể khôi phục từ giao diện. File vật lý được giữ.' : 'Xóa hẳn mọi phiên bản và dữ liệu phụ thuộc của hồ sơ khỏi database. Không thể khôi phục từ giao diện. File vật lý được giữ.'}
      okText="Xóa vĩnh viễn" cancelText="Hủy" okButtonProps={{ danger: true, loading: deletion.isPending }}
      onConfirm={() => deletion.mutateAsync({})}>
      <Button block danger icon={<Trash2 size={16} />} loading={deletion.isPending} disabled={loading !== null}>Xóa vĩnh viễn tài liệu cũ</Button>
    </Popconfirm></div>}
  </>;
  const history = versions.length ? <div className="version-timeline">
    {versions.map(version => <div key={version.Id} className={'version-card' + (version.Id === selectedVersion?.Id ? ' is-active' : '')}
      role="button" tabIndex={0} aria-pressed={version.Id === selectedVersion?.Id} aria-label={'Chọn phiên bản ' + (version.VersionCode || 'không xác định')}
      onClick={() => setSelectedVersionId(version.Id)} onKeyDown={event => { if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) { event.preventDefault(); setSelectedVersionId(version.Id); } }}>
      <span className="version-dot" /><span><strong>Phiên bản {version.VersionCode || 'Không xác định'}</strong><small>{formatDate(version.EffectiveDate)}</small></span>
      <span>{viewButton(version, true)}</span>
    </div>)}
    {selectedVersion && <section className="legacy-version-detail">
      <h3>Phiên bản {selectedVersion.VersionCode || 'Không xác định'}</h3>
      <InfoRow label="Ngày hiệu lực cũ">{formatDate(selectedVersion.EffectiveDate)}</InfoRow>
      {selectedVersion.Season && <InfoRow label="Mùa sản phẩm">{selectedVersion.Season}</InfoRow>}
      <InfoRow label="Nội dung sửa đổi">{selectedVersion.ChangeSummary}</InfoRow>
      {selectedVersion.FileStatus !== 'AVAILABLE' && <Alert type="warning" showIcon message="Phiên bản chưa có đường dẫn PDF" />}
      {viewButton(selectedVersion)}
      {canDelete && <Popconfirm title={`Xóa vĩnh viễn phiên bản ${selectedVersion.VersionCode || 'này'}?`} description="Xóa hẳn phiên bản đang chọn cùng trạng thái xem và phản hồi liên quan. Không thể khôi phục từ giao diện. Giữ các phiên bản khác và file vật lý."
        okText="Xóa vĩnh viễn" cancelText="Hủy" okButtonProps={{ danger: true, loading: deletion.isPending }} onConfirm={() => deletion.mutateAsync({ versionId: selectedVersion.Id })}>
        <Button block danger icon={<Trash2 size={16} />} loading={deletion.isPending} disabled={loading !== null}>Xóa vĩnh viễn phiên bản này</Button>
      </Popconfirm>}
    </section>}
  </div> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có phiên bản" />;
  return <>
    <aside className="process-drawer product-document-panel legacy-document-panel" aria-label="Chi tiết tài liệu hệ thống cũ">
      <div className="drawer-header"><div className="drawer-header-copy"><span>Chi tiết tài liệu <Tag color="gold">Hệ thống cũ</Tag></span><strong>{document?.Code || 'Tài liệu cũ'}</strong><small className="drawer-product-name">{document?.Name}</small></div><Button type="text" aria-label="Đóng chi tiết tài liệu cũ" icon={<X size={20} />} onClick={onClose} /></div>
      {query.isLoading ? <div className="drawer-loading"><Skeleton active paragraph={{ rows: 8 }} /></div>
        : query.isError ? <div className="drawer-loading"><Alert type="error" message="Không tải được tài liệu cũ" action={<Button onClick={() => query.refetch()}>Thử lại</Button>} /></div>
          : document ? <Tabs className="drawer-tabs" activeKey={tab} onChange={setTab} items={[
            { key: 'overview', label: <span><FileText size={15} /> Tổng quan</span>, children: overview },
            { key: 'history', label: <span><History size={15} /> Phiên bản ({versions.length})</span>, children: history }
          ]} /> : <Empty description="Không tìm thấy tài liệu" />}
    </aside>
    <Modal title={pdf?.name || 'PDF hệ thống cũ'} open={Boolean(pdf)} onCancel={() => { request.current++; setPdf(null); }} footer={null} width="min(1100px, 94vw)" destroyOnClose className="pdf-viewer-modal">
      {pdf && <iframe title={pdf.name || 'PDF hệ thống cũ'} src={pdf.url} />}
    </Modal>
  </>;
}
