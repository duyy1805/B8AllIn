import { useEffect, useMemo, useState } from 'react';
import { Button, DatePicker, Empty, Form, Input, Modal, Pagination, Popconfirm, Progress, Select, Skeleton, Table, Tabs, Tooltip, message } from 'antd';
import { BookOpen, ChevronRight, CircleEllipsis, ClipboardList, Clock3, Edit3, Eye, FileCheck2, FileClock, FilePlus2, FileText, GraduationCap, History, Layers3, MessageSquareText, Paperclip, RotateCcw, ShieldCheck, Trash2, Upload, UsersRound, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { assignProcessAudience, createProcess, createProcessVersion, deleteProcess, deleteProcessTrainingEvidence, deleteProcessVersion, getProcessDepartmentProgress, getProcessDetail, getProcesses, getProcessVersionDetail, publishProcessVersion, removeProcessAudience, restoreProcess, restoreProcessVersion, updateProcess, updateProcessVersion } from '../../api/process.api';
import DepartmentSelect from '../../components/DepartmentSelect';
import FileUploader from '../../components/FileUploader';
import FileViewerButton from '../../components/FileViewerButton';
import FileDownloadButton from '../../components/FileDownloadButton';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../auth/AuthProvider';
import MyDocumentsPage from '../MyDocuments/MyDocumentsPage';
import { showMailNotification } from '../../utils/mailNotification';
import ProcessResourcesTab from '../../components/ProcessResourcesTab';
import ProcessSearchBox from '../../components/ProcessSearchBox';

const PAGE_SIZE = 10;
const statusOptions = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'INACTIVE', label: 'Ngừng hoạt động' },
  { value: 'ARCHIVED', label: 'Đã lưu trữ' }
];
const formatDate = value => value ? dayjs(value).format('DD/MM/YYYY') : '—';
const formatDateTime = value => value ? dayjs(value).format('DD/MM/YYYY HH:mm') : '—';
const versionLabel = version => version?.VersionCode || version?.VersionNo || '—';

function MetricCard({ icon: Icon, tone, label, value, note }) {
  return <div className="process-metric-card"><div className={`metric-icon metric-icon--${tone}`}><Icon size={23} /></div><div className="metric-copy"><span>{label}</span><strong>{value}</strong><small>{note}</small></div></div>;
}

function DetailItem({ icon: Icon, label, children }) {
  return <div className="drawer-detail-item"><Icon size={16} /><span>{label}</span><div>{children || '—'}</div></div>;
}

function ComplianceItem({ icon: Icon, label, name, time, emptyText }) {
  return <div className={`compliance-item ${time ? 'is-complete' : 'is-pending'}`}>
    <span className="compliance-item-icon"><Icon size={15} /></span>
    <div><span>{label}</span><strong>{time ? (name || 'Không xác định') : emptyText}</strong>{time && <small>{formatDateTime(time)}</small>}</div>
  </div>;
}

function DepartmentProgressCard({ item, canDeleteEvidence, deleting, onDeleteEvidence }) {
  const waitDays = item.AssignedAt ? Math.max(0, dayjs().diff(dayjs(item.AssignedAt), 'day')) : null;
  return <div className="department-progress-card">
    <div className="department-progress-heading">
      <div><strong>{item.DepartmentNameSnapshot}</strong><small>{item.DeliveryStatus === 'PENDING' && waitDays !== null ? `Đang chờ tiếp nhận ${waitDays} ngày` : `Được gửi lúc ${formatDateTime(item.AssignedAt)}`}</small></div>
      <StatusBadge status={item.DeliveryStatus} />
    </div>
    <div className="compliance-timeline">
      <ComplianceItem icon={Eye} label="Xem lần đầu" name={item.FirstViewedByName} time={item.FirstViewedAt} emptyText="Chưa có người xem" />
      {item.LastViewedAt && item.LastViewedAt !== item.FirstViewedAt && <ComplianceItem icon={Clock3} label="Xem gần nhất" name={item.LastViewedByName} time={item.LastViewedAt} />}
      <ComplianceItem icon={GraduationCap} label="Xác nhận đào tạo" name={item.TrainingConfirmedByName} time={item.TrainingConfirmedAt} emptyText="Chưa xác nhận đào tạo" />
    </div>
    {item.Comment && <div className="compliance-comment"><FileCheck2 size={14} /><div><span>Ghi chú xác nhận</span><p>{item.Comment}</p></div></div>}
    <div className="compliance-evidence">
      <div className="compliance-evidence-title"><span><Paperclip size={15} /> Minh chứng đào tạo</span><strong>{item.evidence?.length || 0} file</strong></div>
      {item.evidence?.length ? item.evidence.map(file => <div className="drawer-file-row" key={file.EvidenceId}>
        <div><strong>{file.OriginalName}</strong><span>{Math.ceil((file.FileSize || 0) / 1024)} KB · {file.UploadedByName || 'Không xác định'} · {formatDateTime(file.UploadedAt)}</span></div>
        <div className="evidence-actions">
          <FileViewerButton file={file} label="Xem" buttonProps={{ size: 'small' }} />
          <FileDownloadButton file={file} label="Tải" buttonProps={{ size: 'small' }} />
          {canDeleteEvidence && <Popconfirm title="Xóa minh chứng này?" description={item.evidence.length === 1 ? 'Đây là file cuối cùng; trạng thái sẽ trở về Đã xem.' : undefined} okText="Xóa" cancelText="Hủy" onConfirm={() => onDeleteEvidence(file.EvidenceId)}><Button className="file-delete-button" size="small" danger loading={deleting}>Xóa</Button></Popconfirm>}
        </div>
      </div>) : <span className="compliance-evidence-empty">Chưa có tài liệu minh chứng.</span>}
    </div>
  </div>;
}

function AdminProcessListPage() {
  const qc = useQueryClient();
  const { hasPermission, hasRole } = useAuth();
  const canViewProgress = hasRole('ADMIN', 'DOCUMENT_CONTROLLER');
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [deletedMode, setDeletedMode] = useState('ACTIVE');
  const [departmentId, setDepartmentId] = useState();
  const [page, setPage] = useState(1);
  const [selectedProcessId, setSelectedProcessId] = useState(null);
  const [selectedVersionId, setSelectedVersionId] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [versionOpen, setVersionOpen] = useState(false);
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [processEditOpen, setProcessEditOpen] = useState(false);
  const [versionEditOpen, setVersionEditOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('overview');
  const [selectedResource, setSelectedResource] = useState(null);
  const [createForm] = Form.useForm();
  const [versionForm] = Form.useForm();
  const [audienceForm] = Form.useForm();
  const [processEditForm] = Form.useForm();
  const [versionEditForm] = Form.useForm();

  useEffect(() => { const timer = setTimeout(() => setDebouncedKeyword(keyword.trim()), 350); return () => clearTimeout(timer); }, [keyword]);
  useEffect(() => setPage(1), [debouncedKeyword, status, departmentId, deletedMode]);

  const listQuery = useQuery({
    queryKey: ['processes', debouncedKeyword, status, departmentId, deletedMode],
    queryFn: () => getProcesses({ keyword: debouncedKeyword || undefined, status: status || undefined, departmentId, deletedMode, page: 1, pageSize: 500 })
  });
  const detailQuery = useQuery({ queryKey: ['process', selectedProcessId], queryFn: () => getProcessDetail(selectedProcessId), enabled: Boolean(selectedProcessId) });
  const detail = detailQuery.data || {};
  const process = detail.process;
  const versions = detail.versions || [];
  const currentVersion = useMemo(() => versions.find(v => v.Id === selectedVersionId) || versions.find(v => !v.IsDeleted && v.Status === 'EFFECTIVE') || versions.find(v => !v.IsDeleted) || versions[0] || null, [versions, selectedVersionId]);
  useEffect(() => { if (currentVersion?.Id && !selectedVersionId) setSelectedVersionId(currentVersion.Id); }, [currentVersion, selectedVersionId]);
  const versionDetailQuery = useQuery({ queryKey: ['process-version', currentVersion?.Id], queryFn: () => getProcessVersionDetail(currentVersion.Id), enabled: Boolean(currentVersion?.Id) });
  const progressQuery = useQuery({ queryKey: ['process-department-progress', currentVersion?.Id], queryFn: () => getProcessDepartmentProgress(currentVersion.Id), enabled: Boolean(currentVersion?.Id && !currentVersion?.IsDeleted && canViewProgress) });
  const vDetail = versionDetailQuery.data || {};
  const version = vDetail.version || currentVersion;
  const files = vDetail.files || [];
  const audiences = vDetail.audiences || [];
  const activeAudiences = audiences.filter(item => item.IsActive);

  const allRows = listQuery.data || [];
  const pagedRows = allRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const counts = useMemo(() => ({
    total: allRows.length,
    effective: allRows.filter(r => r.EffectiveVersionNo || r.EffectiveVersionId || r.VersionStatus === 'EFFECTIVE').length,
    processing: allRows.filter(r => ['DRAFT', 'REVIEWING', 'APPROVED'].includes(r.LatestVersionStatus || r.VersionStatus)).length,
    inactive: allRows.filter(r => ['INACTIVE', 'ARCHIVED'].includes(r.Status)).length
  }), [allRows]);

  const invalidateSelected = () => {
    qc.invalidateQueries({ queryKey: ['process', selectedProcessId] });
    if (currentVersion?.Id) qc.invalidateQueries({ queryKey: ['process-version', currentVersion.Id] });
    if (currentVersion?.Id) qc.invalidateQueries({ queryKey: ['process-department-progress', currentVersion.Id] });
    qc.invalidateQueries({ queryKey: ['processes'] });
  };
  const createMutation = useMutation({
    mutationFn: createProcess,
    onSuccess: data => { message.success('Đã tạo quy trình mới'); setCreateOpen(false); createForm.resetFields(); qc.invalidateQueries({ queryKey: ['processes'] }); setSelectedProcessId(data.Id); setSelectedVersionId(null); },
    onError: e => message.error(e.response?.data?.message || e.message)
  });
  const createVersionMutation = useMutation({
    mutationFn: values => createProcessVersion(selectedProcessId, { ...values, issueDate: values.issueDate?.format('YYYY-MM-DD') || null, effectiveDate: values.effectiveDate?.format('YYYY-MM-DD') || null }),
    onSuccess: data => { message.success('Đã tạo phiên bản mới'); setVersionOpen(false); versionForm.resetFields(); setSelectedVersionId(data.Id); invalidateSelected(); },
    onError: e => message.error(e.response?.data?.message || e.message)
  });
  const audienceMutation = useMutation({
    mutationFn: async ({ departmentIds = [] }) => {
      const selectedIds = new Set(departmentIds);
      const activeByDepartment = new Map(activeAudiences.map(item => [item.DepartmentId, item]));
      const removedIds = activeAudiences.filter(item => !selectedIds.has(item.DepartmentId)).map(item => item.DepartmentId);
      const upsertedIds = departmentIds.filter(departmentId => {
        const current = activeByDepartment.get(departmentId);
        return !current || !current.RequiredRead || !current.RequiredAcknowledge || !current.RequiredTraining;
      });

      // Các thay đổi cùng một phiên bản phải chạy tuần tự vì trigger đồng bộ receipt
      // khóa cùng tập bản ghi; gửi song song dễ tạo SQL Server deadlock 1205.
      const results = [];
      for (const departmentId of removedIds) {
        await removeProcessAudience(currentVersion.Id, departmentId);
      }
      for (const departmentId of upsertedIds) {
        results.push(await assignProcessAudience(currentVersion.Id, {
          departmentId,
          requiredRead: true,
          requiredAcknowledge: true,
          requiredTraining: true
        }));
      }
      return results;
    },
    onSuccess: results => { message.success('Đã cập nhật danh sách bộ phận nhận'); showMailNotification(results); setAudienceOpen(false); audienceForm.resetFields(); invalidateSelected(); },
    onError: e => message.error(e.response?.data?.message || e.message)
  });
  const deleteEvidenceMutation = useMutation({
    mutationFn: deleteProcessTrainingEvidence,
    onSuccess: () => { message.success('Đã xóa minh chứng'); invalidateSelected(); },
    onError: e => message.error(e.response?.data?.message || e.message)
  });
  const updateProcessMutation = useMutation({
    mutationFn: values => updateProcess(selectedProcessId, values),
    onSuccess: () => { message.success('Đã cập nhật quy trình'); setProcessEditOpen(false); invalidateSelected(); },
    onError: e => message.error(e.response?.data?.message || e.message)
  });
  const deleteProcessMutation = useMutation({
    mutationFn: () => deleteProcess(selectedProcessId),
    onSuccess: () => { message.success('Đã chuyển quy trình vào dữ liệu đã xóa'); setSelectedProcessId(null); setSelectedVersionId(null); qc.invalidateQueries({ queryKey: ['processes'] }); },
    onError: e => message.error(e.response?.data?.message || e.message)
  });
  const restoreProcessMutation = useMutation({
    mutationFn: () => restoreProcess(selectedProcessId),
    onSuccess: () => { message.success('Đã khôi phục quy trình'); invalidateSelected(); },
    onError: e => message.error(e.response?.data?.message || e.message)
  });
  const updateVersionMutation = useMutation({
    mutationFn: values => updateProcessVersion(currentVersion.Id, {
      ...values,issueDate:values.issueDate?.format('YYYY-MM-DD')||null,
      effectiveDate:values.effectiveDate?.format('YYYY-MM-DD'),expiryDate:values.expiryDate?.format('YYYY-MM-DD')||null
    }),
    onSuccess: () => { message.success('Đã cập nhật phiên bản'); setVersionEditOpen(false); invalidateSelected(); },
    onError: e => message.error(e.response?.data?.message || e.message)
  });
  const deleteVersionMutation = useMutation({
    mutationFn: versionId => deleteProcessVersion(versionId),
    onSuccess: () => { message.success('Đã xóa mềm phiên bản'); setSelectedVersionId(null); invalidateSelected(); },
    onError: e => message.error(e.response?.data?.message || e.message)
  });
  const restoreVersionMutation = useMutation({
    mutationFn: versionId => restoreProcessVersion(versionId),
    onSuccess: data => { message.success(data?.Status==='EXPIRED'?'Đã khôi phục phiên bản dưới trạng thái hết hiệu lực':'Đã khôi phục phiên bản'); invalidateSelected(); },
    onError: e => message.error(e.response?.data?.message || e.message)
  });

  const columns = [
    { title: 'Mã', dataIndex: 'ProcessCode', width: 112, render: value => <span className="process-code">{value}</span> },
    { title: 'Tên quy trình', dataIndex: 'ProcessName', render: value => <span className="process-name">{value}</span> },
    { title: 'Bộ phận ban hành', dataIndex: 'OwnerDepartmentName', width: 190, render: v => v || '—' },
    { title: 'Phiên bản', dataIndex: 'EffectiveVersionCode', width: 110, align: 'center', render: (v, row) => v || row.EffectiveVersionNo || row.LatestVersionCode || row.LatestVersionNo || '—' },
    { title: 'Ngày hiệu lực', dataIndex: 'EffectiveDate', width: 130, render: formatDate },
    { title: 'Trạng thái', dataIndex: 'Status', width: 126, render: (value, row) => <StatusBadge status={row.IsDeleted ? 'DELETED' : row.VersionStatus || value} /> },
    { title: '', key: 'action', width: 52, align: 'center', render: () => <Button className="row-action" type="text" icon={<ChevronRight size={17} />} /> }
  ];

  const canCreate = hasPermission('DOCUMENT_CREATE');
  const canCreateVersion = hasPermission('DOCUMENT_VERSION_CREATE');
  const canUpload = hasPermission('DOCUMENT_FILE_UPLOAD');
  const canManageAudience = hasPermission('DOCUMENT_AUDIENCE_MANAGE');
  const canPublish = hasPermission('DOCUMENT_STATUS_MANAGE');
  const publishMutation = useMutation({
    mutationFn: () => publishProcessVersion(version.Id),
    onSuccess: data => { message.success('Đã phát hành phiên bản quy trình'); showMailNotification(data.mailSummary); invalidateSelected(); },
    onError: error => message.error(error.response?.data?.message || error.message)
  });
  const canEditProcess = hasPermission('PROCESS_EDIT');
  const canDeleteProcess = hasPermission('PROCESS_DELETE');
  const canEditVersion = hasPermission('PROCESS_VERSION_EDIT');
  const canDeleteVersion = hasPermission('PROCESS_VERSION_DELETE');
  const canViewUploadTime = hasPermission('DOCUMENT_UPLOAD_TIME_VIEW');
  const isAdmin = hasRole('ADMIN');
  const openProcessEdit = () => {
    processEditForm.setFieldsValue({ processCode:process?.ProcessCode,processName:process?.ProcessName,ownerDepartmentId:process?.OwnerDepartmentId,status:process?.Status });
    setProcessEditOpen(true);
  };
  const openVersionEdit = item => {
    setSelectedVersionId(item.Id);
    versionEditForm.setFieldsValue({
      versionCode:item.VersionCode,title:item.Title||'',issueDate:item.IssueDate?dayjs(item.IssueDate):null,
      effectiveDate:item.EffectiveDate?dayjs(item.EffectiveDate):null,expiryDate:item.ExpiryDate?dayjs(item.ExpiryDate):null,changeSummary:item.ChangeSummary||''
    });
    setVersionEditOpen(true);
  };
  const openAudienceModal = () => {
    audienceForm.setFieldsValue({ departmentIds: activeAudiences.map(item => item.DepartmentId) });
    setAudienceOpen(true);
  };
  const overviewTab = <>
    <div className="drawer-section">
      <DetailItem icon={FileText} label="Mã quy trình"><strong>{process?.ProcessCode}</strong></DetailItem>
      <DetailItem icon={Layers3} label="Tên quy trình">{process?.ProcessName}</DetailItem>
      <DetailItem icon={UsersRound} label="Bộ phận ban hành">{process?.OwnerDepartmentName || process?.OwnerDepartmentId}</DetailItem>
      <DetailItem icon={FileClock} label="Phiên bản hiện tại">{version ? versionLabel(version) : 'Chưa có'}</DetailItem>
      <DetailItem icon={Clock3} label="Ngày hiệu lực">{formatDate(version?.EffectiveDate)}</DetailItem>
      <DetailItem icon={ShieldCheck} label="Trạng thái"><StatusBadge status={process?.IsDeleted || version?.IsDeleted ? 'DELETED' : version?.Status || process?.Status} /></DetailItem>
    </div>
    {version && <div className="drawer-section drawer-progress-section"><div className="drawer-section-title"><Eye size={16} /> Tiến độ tiếp nhận</div>{progressQuery.data?.summary?.TotalDepartments ? <><div className="progress-label"><span>Đã xem</span><strong>{progressQuery.data.summary.ViewedDepartments || 0}/{progressQuery.data.summary.TotalDepartments}</strong></div><Progress percent={Math.round(((progressQuery.data.summary.ViewedDepartments || 0) / progressQuery.data.summary.TotalDepartments) * 100)} showInfo={false} size="small" /><div className="progress-label"><span>Đã đào tạo</span><strong>{progressQuery.data.summary.TrainedDepartments || 0}/{progressQuery.data.summary.TotalDepartments}</strong></div><Progress status="success" percent={Math.round(((progressQuery.data.summary.TrainedDepartments || 0) / progressQuery.data.summary.TotalDepartments) * 100)} showInfo={false} size="small" /></> : <span className="muted-note">Chưa có dữ liệu người nhận.</span>}</div>}
    {!process?.IsDeleted && !version?.IsDeleted && files.length > 0 && <div className="drawer-section drawer-file-section"><div className="drawer-section-title"><FileText size={16} /> Tài liệu đính kèm</div>{files.map(file => <div className="drawer-file-row" key={file.FileId}><div><strong>{file.OriginalName}</strong><span>{file.FileRole || 'PDF'}{canViewUploadTime && file.UploadedAt ? ` · Tải lên ${formatDateTime(file.UploadedAt)}` : ''}</span></div><FileViewerButton file={file} /></div>)}</div>}
    <div className="drawer-actions">
      {process?.IsDeleted ? isAdmin && <Button type="primary" icon={<RotateCcw size={17} />} loading={restoreProcessMutation.isPending} onClick={() => restoreProcessMutation.mutate()}>Khôi phục quy trình</Button> : <>
        {canEditProcess && <Button icon={<Edit3 size={17} />} onClick={openProcessEdit}>Sửa thông tin quy trình</Button>}
        {canDeleteProcess && <Popconfirm title="Xóa mềm quy trình này?" description="Quy trình và các phiên bản sẽ bị ẩn khỏi người dùng; toàn bộ lịch sử vẫn được giữ." okText="Xóa" cancelText="Hủy" onConfirm={() => deleteProcessMutation.mutate()}><Button danger icon={<Trash2 size={17} />} loading={deleteProcessMutation.isPending}>Xóa quy trình</Button></Popconfirm>}
        {version && !version.IsDeleted && canManageAudience && <Button icon={<UsersRound size={17} />} onClick={openAudienceModal}>Cập nhật bộ phận nhận</Button>}
        {version?.Status === 'DRAFT' && !version.IsDeleted && canUpload && <div className="drawer-upload"><Upload size={16} /><FileUploader processVersionId={Number(version.Id)} onUploaded={invalidateSelected} /></div>}
        {version?.Status === 'DRAFT' && !version.IsDeleted && files.length > 0 && canPublish && <Popconfirm title="Phát hành phiên bản này?" description="Hệ thống sẽ gửi mail đến các người nhận đã cấu hình cho bộ phận được phân phối." okText="Phát hành" cancelText="Hủy" onConfirm={() => publishMutation.mutate()}><Button type="primary" icon={<FileCheck2 size={17} />} loading={publishMutation.isPending}>Phát hành & gửi mail</Button></Popconfirm>}
      </>}
    </div>
  </>;

  const historyTab = versions.length ? <div className="version-timeline">{versions.map(item => <div role="button" tabIndex={0} key={item.Id} className={`version-card ${item.Id === version?.Id ? 'is-active' : ''} ${item.IsDeleted ? 'is-deleted' : ''}`} onClick={() => setSelectedVersionId(item.Id)} onKeyDown={event => { if (event.key === 'Enter') setSelectedVersionId(item.Id); }}>
    <span className="version-dot" />
    <span><strong>Phiên bản {versionLabel(item)}</strong><small>{item.IsDeleted ? `Đã xóa ${formatDate(item.DeletedAt)}${item.DeletedByName ? ` · ${item.DeletedByName}` : ''}` : item.Title || 'Không có tiêu đề'}</small></span>
    <span><StatusBadge status={item.IsDeleted ? 'DELETED' : item.Status} /><small>{formatDate(item.EffectiveDate)}</small><span className="version-card-actions" onClick={event => event.stopPropagation()}>
      {!item.IsDeleted && <FileViewerButton processVersionId={item.Id} label="Xem" buttonProps={{ type: 'link', size: 'small', className: 'version-quick-view' }} />}
      {!process?.IsDeleted && !item.IsDeleted && canEditVersion && <Button type="link" size="small" icon={<Edit3 size={13} />} onClick={() => openVersionEdit(item)}>Sửa</Button>}
      {!process?.IsDeleted && !item.IsDeleted && canDeleteVersion && <Popconfirm title="Xóa mềm phiên bản này?" description="File và lịch sử tiếp nhận được giữ nhưng phiên bản sẽ không còn hiển thị trong nghiệp vụ." okText="Xóa" cancelText="Hủy" onConfirm={() => deleteVersionMutation.mutate(item.Id)}><Button type="link" size="small" danger icon={<Trash2 size={13} />}>Xóa</Button></Popconfirm>}
      {!process?.IsDeleted && item.IsDeleted && isAdmin && <Button type="link" size="small" icon={<RotateCcw size={13} />} onClick={() => restoreVersionMutation.mutate(item.Id)}>Khôi phục</Button>}
    </span></span>
  </div>)}</div> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có phiên bản" />;
  const distributionTab = version ? <div className="distribution-list">{activeAudiences.length ? activeAudiences.map(item => <div className="distribution-card" key={item.Id || item.DepartmentId}><div className="distribution-icon"><UsersRound size={18} /></div><div><strong>{item.DepartmentName || `Bộ phận ${item.DepartmentId}`}</strong><span>Bắt buộc đọc, xác nhận và đào tạo</span></div><StatusBadge status="ACTIVE" /></div>) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có bộ phận nhận" />}{canManageAudience && <Button block icon={<UsersRound size={16} />} onClick={openAudienceModal}>Cập nhật bộ phận nhận</Button>}{files.length > 0 && <div className="file-summary"><FileText size={16} /> {files.length} file đã đính kèm</div>}</div> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Hãy tạo phiên bản trước" />;
  const progressTab = progressQuery.isLoading ? <Skeleton active paragraph={{ rows: 8 }} /> : progressQuery.data?.departments?.length ? <div className="department-progress-list">{progressQuery.data.departments.map(item => <DepartmentProgressCard key={item.Id} item={item} canDeleteEvidence={hasRole('ADMIN')} deleting={deleteEvidenceMutation.isPending} onDeleteEvidence={deleteEvidenceMutation.mutate} />)}</div> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu tiếp nhận" />;

  return <div className={`process-workspace ${selectedProcessId ? 'has-drawer' : ''}`}>
    <main className="process-main">
      <div className="process-titlebar"><div><h1>Quản lý quy trình</h1><p>Quản lý, phát hành và theo dõi toàn bộ quy trình nội bộ</p></div>{canCreate && <Button type="primary" size="large" icon={<FilePlus2 size={18} />} onClick={() => setCreateOpen(true)}>Tạo quy trình</Button>}</div>
      <section className="process-metrics">
        <MetricCard icon={Layers3} tone="blue" label="Tổng quy trình" value={counts.total} note="Theo bộ lọc hiện tại" />
        <MetricCard icon={ShieldCheck} tone="green" label="Đang hiệu lực" value={counts.effective} note="Có phiên bản hiệu lực" />
        <MetricCard icon={FileClock} tone="amber" label="Đang xử lý" value={counts.processing} note="Nháp, kiểm tra hoặc chờ duyệt" />
        <MetricCard icon={Clock3} tone="red" label="Ngừng hoạt động" value={counts.inactive} note="Ngừng hoặc đã lưu trữ" />
      </section>
      <section className="process-table-card">
        <div className="process-filters">
          <div className="filter-field filter-search"><label>Tìm kiếm</label><ProcessSearchBox value={keyword} onChange={setKeyword} onSelectResult={result => { setSelectedProcessId(Number(result.ProcessId)); setSelectedVersionId(null); setDrawerTab(result.EntityType === 'PROCESS' ? 'overview' : result.EntityType === 'GUIDE' ? 'guides' : 'forms'); setSelectedResource(result.EntityType === 'PROCESS' ? null : { guideId: Number(result.EntityId), relationType: result.EntityType }); }} /></div>
          <div className="filter-field"><label>Bộ phận</label><DepartmentSelect allowClear value={departmentId} onChange={setDepartmentId} placeholder="Tất cả bộ phận" /></div>
          <div className="filter-field"><label>Trạng thái</label><Select value={status} options={statusOptions} onChange={setStatus} /></div>
          {isAdmin && <div className="filter-field"><label>Dữ liệu</label><Select value={deletedMode} onChange={setDeletedMode} options={[{value:'ACTIVE',label:'Đang sử dụng'},{value:'DELETED',label:'Đã xóa'},{value:'ALL',label:'Tất cả'}]} /></div>}
        </div>
        <Table className="process-table" rowKey="Id" loading={listQuery.isLoading} dataSource={pagedRows} columns={columns} pagination={false} locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không tìm thấy quy trình phù hợp" /> }} rowClassName={record => record.Id === selectedProcessId ? 'selected-process-row' : ''} onRow={record => ({ onClick: () => { setSelectedProcessId(record.Id); setSelectedVersionId(null); setDrawerTab('overview'); setSelectedResource(null); }, style: { cursor: 'pointer' } })} />
        <div className="process-pagination"><span>Hiển thị {allRows.length ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, allRows.length)} trong {allRows.length} kết quả</span><Pagination current={page} pageSize={PAGE_SIZE} total={allRows.length} showSizeChanger={false} onChange={setPage} /></div>
      </section>
    </main>
    {selectedProcessId && (selectedResource ? <aside className="process-drawer product-document-panel" aria-label={`Chi tiết ${selectedResource.relationType==='FORM'?'biểu mẫu':'hướng dẫn'}`}>
      <ProcessResourcesTab processId={selectedProcessId} relationType={selectedResource.relationType} active selectedGuideId={selectedResource.guideId} initialVersionId={selectedResource.versionId} detailOnly onBack={()=>setSelectedResource(null)} onClose={()=>{setSelectedResource(null);setSelectedProcessId(null);setSelectedVersionId(null);setDrawerTab('overview');}} />
    </aside> : <aside className="process-drawer" aria-label="Chi tiết quy trình">
      <div className="drawer-header"><div className="drawer-header-copy"><span>Chi tiết quy trình</span><strong>{process?.ProcessCode || 'Đang tải...'}</strong></div><div className="drawer-header-actions">{canCreateVersion && process && !process.IsDeleted && <Button type="primary" size="small" icon={<FilePlus2 size={15} />} onClick={() => setVersionOpen(true)}>Phiên bản mới</Button>}<Tooltip title="Đóng bảng chi tiết"><Button type="text" icon={<X size={20} />} onClick={() => { setSelectedProcessId(null); setSelectedVersionId(null); setDrawerTab('overview'); setSelectedResource(null); }} /></Tooltip></div></div>
      {detailQuery.isLoading ? <div className="drawer-loading"><Skeleton active paragraph={{ rows: 10 }} /></div> : process ? <Tabs className="drawer-tabs" activeKey={drawerTab} onChange={setDrawerTab} items={[{ key: 'overview', label: 'Tổng quan', children: overviewTab }, { key: 'history', label: <span><History size={15} /> Phiên bản</span>, children: historyTab }, { key: 'guides', label: <span><BookOpen size={15} /> Hướng dẫn</span>, children: <ProcessResourcesTab processId={selectedProcessId} relationType="GUIDE" active={drawerTab==='guides'} onSelectGuide={(guideId,versionId)=>setSelectedResource({guideId,versionId,relationType:'GUIDE'})} /> }, { key: 'forms', label: <span><ClipboardList size={15} /> Biểu mẫu</span>, children: <ProcessResourcesTab processId={selectedProcessId} relationType="FORM" active={drawerTab==='forms'} onSelectGuide={(guideId,versionId)=>setSelectedResource({guideId,versionId,relationType:'FORM'})} /> }, { key: 'distribution', label: <span><UsersRound size={15} /> Phân phối</span>, children: distributionTab }, ...(canViewProgress ? [{ key: 'progress', label: <span><Eye size={15} /> Tiếp nhận</span>, children: progressTab }] : [])]} /> : <Empty description="Không tải được chi tiết quy trình" />}
      <div className="drawer-footer"><Button icon={<MessageSquareText size={16} />} disabled>Phản hồi</Button><Button icon={<CircleEllipsis size={16} />} disabled>Thao tác khác</Button></div>
    </aside>)}
    <Modal title={`Sửa quy trình · ${process?.ProcessCode || ''}`} open={processEditOpen} onCancel={() => setProcessEditOpen(false)} onOk={() => processEditForm.submit()} confirmLoading={updateProcessMutation.isPending} okText="Lưu thay đổi" cancelText="Hủy">
      <Form form={processEditForm} layout="vertical" onFinish={updateProcessMutation.mutate} requiredMark={false}>
        <Form.Item name="processCode" label="Mã quy trình"><Input disabled /></Form.Item>
        <Form.Item name="processName" label="Tên quy trình" rules={[{required:true,whitespace:true,message:'Vui lòng nhập tên quy trình'}]}><Input maxLength={255} /></Form.Item>
        <Form.Item name="ownerDepartmentId" label="Bộ phận ban hành" rules={[{required:true,message:'Vui lòng chọn bộ phận'}]}><DepartmentSelect /></Form.Item>
        <Form.Item name="status" label="Trạng thái" rules={[{required:true}]}><Select options={statusOptions.filter(item=>item.value)} /></Form.Item>
      </Form>
    </Modal>
    <Modal title={`Sửa phiên bản · ${currentVersion?.VersionCode || ''}`} open={versionEditOpen} onCancel={() => setVersionEditOpen(false)} onOk={() => versionEditForm.submit()} confirmLoading={updateVersionMutation.isPending} okText="Lưu thay đổi" cancelText="Hủy">
      <Form form={versionEditForm} layout="vertical" onFinish={updateVersionMutation.mutate} requiredMark={false}>
        <Form.Item name="versionCode" label="Mã phiên bản" rules={[{required:true,whitespace:true,message:'Vui lòng nhập mã phiên bản'}]}><Input maxLength={50} /></Form.Item>
        <Form.Item name="title" label="Tiêu đề"><Input maxLength={255} /></Form.Item>
        <div className="form-grid-2"><Form.Item name="issueDate" label="Ngày phê duyệt"><DatePicker format="DD/MM/YYYY" style={{width:'100%'}} /></Form.Item><Form.Item name="effectiveDate" label="Ngày hiệu lực" rules={[{required:true,message:'Vui lòng chọn ngày hiệu lực'}]}><DatePicker format="DD/MM/YYYY" style={{width:'100%'}} /></Form.Item></div>
        <Form.Item name="expiryDate" label="Ngày hết hạn" dependencies={['effectiveDate']} rules={[({getFieldValue})=>({validator(_,value){return !value||!getFieldValue('effectiveDate')||!value.isBefore(getFieldValue('effectiveDate'),'day')?Promise.resolve():Promise.reject(new Error('Ngày hết hạn không được trước ngày hiệu lực'));}})]}><DatePicker format="DD/MM/YYYY" style={{width:'100%'}} /></Form.Item>
        <Form.Item name="changeSummary" label="Nội dung thay đổi"><Input.TextArea rows={4} maxLength={1000} showCount /></Form.Item>
      </Form>
    </Modal>
    <Modal title="Tạo quy trình mới" open={createOpen} onCancel={() => setCreateOpen(false)} onOk={() => createForm.submit()} confirmLoading={createMutation.isPending} okText="Tạo quy trình" cancelText="Hủy"><Form form={createForm} layout="vertical" onFinish={createMutation.mutate} requiredMark={false}><Form.Item name="processCode" label="Mã quy trình" rules={[{ required: true, message: 'Vui lòng nhập mã quy trình' }]}><Input placeholder="Ví dụ: QT-015" /></Form.Item><Form.Item name="processName" label="Tên quy trình" rules={[{ required: true, message: 'Vui lòng nhập tên quy trình' }]}><Input placeholder="Nhập tên quy trình" /></Form.Item><Form.Item name="ownerDepartmentId" label="Bộ phận ban hành" rules={[{ required: true, message: 'Vui lòng chọn bộ phận' }]}><DepartmentSelect /></Form.Item></Form></Modal>
    <Modal title={`Tạo phiên bản mới · ${process?.ProcessCode || ''}`} open={versionOpen} onCancel={() => setVersionOpen(false)} onOk={() => versionForm.submit()} confirmLoading={createVersionMutation.isPending} okText="Tạo phiên bản" cancelText="Hủy"><Form form={versionForm} layout="vertical" onFinish={createVersionMutation.mutate} requiredMark={false} initialValues={{ issueDate: dayjs() }}><Form.Item name="versionCode" label="Phiên bản" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập phiên bản' }]}><Input maxLength={50} placeholder="Ví dụ: A, Rev.01, 2026-Q3..." /></Form.Item><Form.Item name="title" label="Tiêu đề phiên bản"><Input placeholder="Tiêu đề hoặc mục đích thay đổi" /></Form.Item><div className="form-grid-2"><Form.Item name="issueDate" label="Ngày phê duyệt"><DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} /></Form.Item><Form.Item name="effectiveDate" label="Ngày hiệu lực" dependencies={['issueDate']} rules={[{ required: true, message: 'Vui lòng chọn ngày hiệu lực' },({getFieldValue})=>({validator(_,value){return !value||!getFieldValue('issueDate')||!value.isBefore(getFieldValue('issueDate'),'day')?Promise.resolve():Promise.reject(new Error('Ngày hiệu lực không được trước Ngày phê duyệt'));}})]}><DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} /></Form.Item></div><Form.Item name="changeSummary" label="Nội dung thay đổi"><Input.TextArea rows={4} placeholder="Mô tả ngắn gọn nội dung thay đổi..." /></Form.Item><div className="inherited-audience-note"><UsersRound size={16} /><span>Bộ phận nhận và các yêu cầu tiếp nhận sẽ tự động kế thừa từ phiên bản trước.</span></div></Form></Modal>
    <Modal title="Cập nhật bộ phận nhận" open={audienceOpen} onCancel={() => setAudienceOpen(false)} onOk={() => audienceForm.submit()} confirmLoading={audienceMutation.isPending} okText="Lưu thay đổi" cancelText="Hủy"><Form form={audienceForm} layout="vertical" onFinish={audienceMutation.mutate} requiredMark={false}><Form.Item name="departmentIds" label="Bộ phận nhận"><DepartmentSelect mode="multiple" placeholder="Chọn các bộ phận nhận tài liệu" /></Form.Item><div className="audience-requirement-note"><ShieldCheck size={17} /><span>Tất cả bộ phận được chọn đều bắt buộc đọc, xác nhận và hoàn thành đào tạo.</span></div></Form></Modal>
  </div>;
}

export default function ProcessListPage() {
  const { hasPermission } = useAuth();
  const canManage = ['DOCUMENT_VIEW_ALL','PROCESS_EDIT','PROCESS_DELETE','PROCESS_VERSION_EDIT','PROCESS_VERSION_DELETE'].some(permission => hasPermission(permission));
  return canManage ? <AdminProcessListPage /> : <MyDocumentsPage />;
}
