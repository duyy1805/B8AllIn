import { useEffect, useMemo, useState } from 'react';
import { Button, DatePicker, Empty, Form, Input, Modal, Popconfirm, Select, Skeleton, Space, Tabs, message } from 'antd';
import { ArrowLeft, Edit3, FilePlus2, FileText, History, Plus, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import {
  createGuideVersion, createProcessGuide, deleteGuide, deleteGuideVersion, getProcessGuides,
  permanentDeleteGuide, permanentDeleteGuideVersion, restoreGuide, restoreGuideVersion, updateGuide, updateGuideVersion
} from '../api/guide.api';
import { useAuth } from '../auth/AuthProvider';
import FileDownloadButton from './FileDownloadButton';
import FileUploader from './FileUploader';
import FileViewerButton from './FileViewerButton';
import StatusBadge from './StatusBadge';

const formatDate = value => value ? dayjs(value).format('DD/MM/YYYY') : '—';
const isPreviewable = file => {
  const mime=String(file?.MimeType||'').toLowerCase();
  const extension=String(file?.Extension||file?.OriginalName?.split('.').pop()||'').toLowerCase();
  return mime==='application/pdf' || mime.startsWith('image/') || ['pdf','png','jpg','jpeg','gif','webp','bmp'].includes(extension);
};

function VersionFields({ includeExpiry=false }) {
  return <>
    <Form.Item name="versionCode" label="Mã phiên bản" rules={[{required:true,whitespace:true,message:'Vui lòng nhập mã phiên bản'}]}><Input maxLength={50} /></Form.Item>
    <Form.Item name="title" label="Tiêu đề"><Input maxLength={255} /></Form.Item>
    <div className="form-grid-2">
      <Form.Item name="issueDate" label="Ngày phê duyệt"><DatePicker format="DD/MM/YYYY" style={{width:'100%'}} /></Form.Item>
      <Form.Item name="effectiveDate" label="Ngày hiệu lực" rules={[{required:true,message:'Vui lòng chọn ngày hiệu lực'}]}><DatePicker format="DD/MM/YYYY" style={{width:'100%'}} /></Form.Item>
    </div>
    {includeExpiry && <Form.Item name="expiryDate" label="Ngày hết hiệu lực"><DatePicker format="DD/MM/YYYY" style={{width:'100%'}} /></Form.Item>}
    <Form.Item name="changeSummary" label="Nội dung thay đổi"><Input.TextArea rows={3} maxLength={1000} showCount /></Form.Item>
  </>;
}

function FileActions({ file, compact=false }) {
  if(!file) return null;
  const props=compact?{type:'link',size:'small'}:{size:'small'};
  return <Space size={4} wrap>
    {isPreviewable(file) && <FileViewerButton file={file} label="Xem" buttonProps={props} />}
    <FileDownloadButton file={file} label="Tải" buttonProps={props} />
  </Space>;
}

export default function ProcessResourcesTab({
  processId, relationType, active=true, readOnly=false,
  selectedGuideId: controlledGuideId=null, initialVersionId=null, detailOnly=false, onSelectGuide, onBack, onClose
}) {
  const label=relationType==='FORM'?'biểu mẫu':'hướng dẫn';
  const title=relationType==='FORM'?'Biểu mẫu':'Hướng dẫn';
  const qc=useQueryClient();
  const {hasPermission,hasRole}=useAuth();
  const [createOpen,setCreateOpen]=useState(false);
  const [editingGuide,setEditingGuide]=useState(null);
  const [versionGuide,setVersionGuide]=useState(null);
  const [editingVersion,setEditingVersion]=useState(null);
  const [internalGuideId,setInternalGuideId]=useState(null);
  const [selectedVersionId,setSelectedVersionId]=useState(null);
  const [createForm]=Form.useForm();
  const [editForm]=Form.useForm();
  const [versionForm]=Form.useForm();
  const [versionEditForm]=Form.useForm();
  const queryKey=['process-guides',processId,relationType];
  const query=useQuery({queryKey,queryFn:()=>getProcessGuides(processId,relationType),enabled:Boolean(processId&&active)});
  const rows=query.data||[];
  const canCreate=!readOnly&&hasPermission('DOCUMENT_CREATE');
  const canCreateVersion=!readOnly&&hasPermission('DOCUMENT_VERSION_CREATE');
  const canUpload=!readOnly&&hasPermission('DOCUMENT_FILE_UPLOAD');
  const canEdit=!readOnly&&hasPermission('PROCESS_EDIT');
  const canDelete=!readOnly&&hasPermission('PROCESS_DELETE');
  const canEditVersion=!readOnly&&hasPermission('PROCESS_VERSION_EDIT');
  const canDeleteVersion=!readOnly&&hasPermission('PROCESS_VERSION_DELETE');
  const isAdmin=hasRole('ADMIN');
  const invalidate=()=>qc.invalidateQueries({queryKey});
  const onError=e=>message.error(e.response?.data?.message||e.message);

  const selectGuide=(id,versionId=null)=>{if(onSelectGuide) onSelectGuide(id,versionId); else setInternalGuideId(id);setSelectedVersionId(versionId);};
  const selectedGuideId=detailOnly?controlledGuideId:internalGuideId;
  const createMutation=useMutation({mutationFn:values=>createProcessGuide(processId,{...values,relationType}),onSuccess:async data=>{message.success(`Đã tạo ${label}`);setCreateOpen(false);createForm.resetFields();await invalidate();selectGuide(data?.guide?.Id||null);},onError});
  const updateMutation=useMutation({mutationFn:values=>updateGuide(editingGuide.Id,values),onSuccess:()=>{message.success(`Đã cập nhật ${label}`);setEditingGuide(null);invalidate();},onError});
  const deleteMutation=useMutation({mutationFn:deleteGuide,onSuccess:()=>{message.success(`Đã xóa ${label}`);invalidate();},onError});
  const restoreMutation=useMutation({mutationFn:restoreGuide,onSuccess:()=>{message.success(`Đã khôi phục ${label}`);invalidate();},onError});
  const createVersionMutation=useMutation({mutationFn:values=>createGuideVersion(versionGuide.Id,{...values,issueDate:values.issueDate?.format('YYYY-MM-DD')||null,effectiveDate:values.effectiveDate?.format('YYYY-MM-DD')}),onSuccess:async data=>{const guideId=versionGuide.Id;message.success('Đã tạo phiên bản');setVersionGuide(null);versionForm.resetFields();await invalidate();selectGuide(guideId,data?.Id||null);},onError});
  const updateVersionMutation=useMutation({mutationFn:values=>updateGuideVersion(editingVersion.Id,{...values,issueDate:values.issueDate?.format('YYYY-MM-DD')||null,effectiveDate:values.effectiveDate?.format('YYYY-MM-DD'),expiryDate:values.expiryDate?.format('YYYY-MM-DD')||null}),onSuccess:()=>{message.success('Đã cập nhật phiên bản');setEditingVersion(null);invalidate();},onError});
  const deleteVersionMutation=useMutation({mutationFn:deleteGuideVersion,onSuccess:()=>{message.success('Đã xóa phiên bản');invalidate();},onError});
  const restoreVersionMutation=useMutation({mutationFn:restoreGuideVersion,onSuccess:()=>{message.success('Đã khôi phục phiên bản');invalidate();},onError});
  const purgeGuideMutation=useMutation({mutationFn:permanentDeleteGuide,onSuccess:async data=>{const failed=(data?.fileCleanup?.failed?.length||0)+(data?.fileCleanup?.skipped?.length||0);if(failed)message.warning(`Đã xóa vĩnh viễn ${label}, nhưng còn ${failed} file chưa thể dọn khỏi server.`);else message.success(`Đã xóa vĩnh viễn ${label} và dọn các file không còn được sử dụng`);await invalidate();setInternalGuideId(null);onBack?.();},onError});
  const purgeVersionMutation=useMutation({mutationFn:permanentDeleteGuideVersion,onSuccess:async(data,id)=>{const failed=(data?.fileCleanup?.failed?.length||0)+(data?.fileCleanup?.skipped?.length||0);if(failed)message.warning(`Đã xóa vĩnh viễn phiên bản, nhưng còn ${failed} file chưa thể dọn khỏi server.`);else message.success('Đã xóa vĩnh viễn phiên bản và dọn các file không còn được sử dụng');if(selectedVersionId===id)setSelectedVersionId(null);await invalidate();},onError});

  const openEditGuide=guide=>{editForm.setFieldsValue({guideName:guide.GuideName,status:guide.Status});setEditingGuide(guide);};
  const openCreateVersion=guide=>{versionForm.resetFields();versionForm.setFieldsValue({issueDate:dayjs(),effectiveDate:dayjs()});setVersionGuide(guide);};
  const openEditVersion=version=>{setSelectedVersionId(version.Id);versionEditForm.setFieldsValue({versionCode:version.VersionCode,title:version.Title||'',issueDate:version.IssueDate?dayjs(version.IssueDate):null,effectiveDate:version.EffectiveDate?dayjs(version.EffectiveDate):null,expiryDate:version.ExpiryDate?dayjs(version.ExpiryDate):null,changeSummary:version.ChangeSummary||''});setEditingVersion(version);};
  const sortedRows=useMemo(()=>[...rows].sort((a,b)=>Number(a.IsDeleted)-Number(b.IsDeleted)||String(a.GuideCode).localeCompare(String(b.GuideCode))),[rows]);
  const selectedGuide=rows.find(item=>item.Id===selectedGuideId)||null;
  const selectedVersions=selectedGuide?.versions||[];
  const currentVersion=selectedVersions.find(item=>item.Id===selectedVersionId)
    ||selectedVersions.find(item=>!item.IsDeleted&&item.Status==='EFFECTIVE')
    ||selectedVersions.find(item=>!item.IsDeleted)
    ||selectedVersions[0]
    ||null;

  useEffect(()=>{setInternalGuideId(null);setSelectedVersionId(null);},[processId,relationType]);
  useEffect(()=>{if(detailOnly)setSelectedVersionId(initialVersionId);},[detailOnly,initialVersionId,controlledGuideId]);

  if(query.isLoading) return <div className="resource-tab-loading"><Skeleton active paragraph={{rows:7}} /></div>;
  const listView=<>
    <div className="linked-document-list product-document-cards">
    {!sortedRows.length?<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={`Chưa có ${label}`} />:sortedRows.map(guide=>{
      const versions=guide.versions||[];
      const effective=versions.find(item=>!item.IsDeleted&&item.Status==='EFFECTIVE');
      const draft=versions.find(item=>!item.IsDeleted&&item.Status==='DRAFT');
      return <div className={`linked-document-card product-document-card ${guide.IsDeleted?'is-deleted':''}`} key={guide.Id}
        onClick={()=>selectGuide(guide.Id)} role="button" tabIndex={0}
        onKeyDown={event=>{if(event.key==='Enter')selectGuide(guide.Id);}}>
        <FileText size={17}/><div><strong>{guide.GuideName}</strong><span>{guide.GuideCode} · Phiên bản {effective?.VersionCode||draft?.VersionCode||'chưa có'} · {formatDate(effective?.EffectiveDate||draft?.EffectiveDate)}</span></div>
        <div className="product-document-card-actions" onClick={event=>event.stopPropagation()}><StatusBadge status={guide.IsDeleted?'DELETED':effective?.Status||draft?.Status||guide.Status}/>{!guide.IsDeleted&&canCreateVersion&&<Button size="small" type="link" onClick={()=>openCreateVersion(guide)}>Thêm phiên bản</Button>}</div>
      </div>;
    })}
    {canCreate&&<Button block icon={<FilePlus2 size={16}/>} onClick={()=>setCreateOpen(true)}>Thêm {label} cho quy trình</Button>}
    </div>
  </>;

  const overview=selectedGuide?<>
    <div className="drawer-section product-info-list">
      <div className="product-info-row"><span>Mã tài liệu</span><strong>{selectedGuide.GuideCode}</strong></div>
      <div className="product-info-row"><span>Tên tài liệu</span><strong>{selectedGuide.GuideName}</strong></div>
      <div className="product-info-row"><span>Số phiên bản</span><strong>{selectedVersions.length}</strong></div>
      <div className="product-info-row"><span>Trạng thái</span><strong><StatusBadge status={selectedGuide.IsDeleted?'DELETED':selectedGuide.Status}/></strong></div>
    </div>
    {!readOnly&&<div className="drawer-actions">{selectedGuide.IsDeleted?isAdmin&&<><Button type="primary" icon={<RotateCcw size={16}/>} onClick={()=>restoreMutation.mutate(selectedGuide.Id)}>Khôi phục {label}</Button><Popconfirm title={`Xóa vĩnh viễn ${label}?`} description="Thao tác này không thể khôi phục. Các phiên bản và file không còn được sử dụng ở nơi khác sẽ bị xóa." okText="Xóa vĩnh viễn" cancelText="Hủy" okButtonProps={{danger:true,loading:purgeGuideMutation.isPending}} onConfirm={()=>purgeGuideMutation.mutate(selectedGuide.Id)}><Button danger icon={<Trash2 size={16}/>}>Xóa vĩnh viễn</Button></Popconfirm></>:<>
      {canEdit&&<Button icon={<Edit3 size={16}/>} onClick={()=>openEditGuide(selectedGuide)}>Sửa {label}</Button>}
      {canDelete&&<Popconfirm title={`Xóa ${label} này?`} okText="Xóa" cancelText="Hủy" onConfirm={()=>deleteMutation.mutate(selectedGuide.Id)}><Button danger icon={<Trash2 size={16}/>}>Xóa {label}</Button></Popconfirm>}
    </>}</div>}
  </>:null;

  const versionView=selectedGuide?<div className="version-timeline">
    {selectedVersions.length?selectedVersions.map(version=><div className={`version-card ${version.Id===currentVersion?.Id?'is-active':''} ${version.IsDeleted?'is-deleted':''}`} key={version.Id} onClick={()=>setSelectedVersionId(version.Id)}>
      <span className="version-dot"/><span><strong>Phiên bản {version.VersionCode}</strong><small>{formatDate(version.EffectiveDate)}</small></span>
      <span><StatusBadge status={version.IsDeleted?'DELETED':version.Status}/><span className="version-card-actions" onClick={event=>event.stopPropagation()}>
        {!selectedGuide.IsDeleted&&!version.IsDeleted&&canEditVersion&&<Button type="link" size="small" onClick={()=>openEditVersion(version)}>Sửa</Button>}
        {!selectedGuide.IsDeleted&&!version.IsDeleted&&canDeleteVersion&&<Popconfirm title="Xóa mềm phiên bản?" onConfirm={()=>deleteVersionMutation.mutate(version.Id)}><Button type="link" size="small" danger>Xóa</Button></Popconfirm>}
        {!selectedGuide.IsDeleted&&version.IsDeleted&&isAdmin&&<><Button type="link" size="small" onClick={()=>restoreVersionMutation.mutate(version.Id)}>Khôi phục</Button><Popconfirm title="Xóa vĩnh viễn phiên bản?" description="Thao tác này không thể khôi phục. File không còn được sử dụng ở nơi khác sẽ bị xóa." okText="Xóa vĩnh viễn" cancelText="Hủy" okButtonProps={{danger:true}} onConfirm={()=>purgeVersionMutation.mutate(version.Id)}><Button type="link" size="small" danger loading={purgeVersionMutation.isPending&&purgeVersionMutation.variables===version.Id}>Xóa vĩnh viễn</Button></Popconfirm></>}
      </span></span>
    </div>):<Empty description="Chưa có phiên bản"/>}
    {!readOnly&&!selectedGuide.IsDeleted&&canCreateVersion&&<Button block icon={<FilePlus2 size={16}/>} onClick={()=>openCreateVersion(selectedGuide)}>Thêm phiên bản</Button>}
    {currentVersion&&!currentVersion.IsDeleted&&<div className="product-version-files">
      {(currentVersion.files||[]).map(file=><div className="drawer-file-row" key={file.FileId}><div><strong>{file.OriginalName}</strong><span>{file.FileRole||'OFFICIAL'}</span></div><FileActions file={file}/></div>)}
      {!readOnly&&currentVersion.Status==='DRAFT'&&canUpload&&<div className="drawer-upload resource-official-upload"><Upload size={16}/><div><strong>Tải file chính thức để phát hành</strong><small>Hỗ trợ mọi định dạng trong giới hạn dung lượng hệ thống.</small><FileUploader guideVersionId={currentVersion.Id} onUploaded={invalidate}/></div></div>}
    </div>}
  </div>:null;

  const detailView=selectedGuide?<div className={`process-resource-detail ${detailOnly?'process-resource-detail--panel':''}`}>
    <div className={detailOnly?'drawer-header product-document-panel-header':'resource-detail-header'}><Button className={detailOnly?'product-panel-back-button':undefined} type="text" icon={<ArrowLeft size={18}/>} onClick={()=>{setInternalGuideId(null);setSelectedVersionId(null);onBack?.();}} aria-label={`Quay lại danh sách ${label}`}/><div className={detailOnly?'drawer-header-copy':undefined}><span>{title.toUpperCase()} / {selectedGuide.GuideCode}</span><strong>{selectedGuide.GuideName}</strong></div>{detailOnly&&<Button type="text" icon={<X size={20}/>} onClick={onClose}/>}</div>
    <Tabs className={detailOnly?'drawer-tabs':'resource-detail-tabs'} defaultActiveKey="versions" items={[{key:'overview',label:'Tổng quan',children:overview},{key:'versions',label:<span><History size={15}/> Phiên bản</span>,children:versionView}]}/>
  </div>:null;

  return <div className={`process-resource-tab ${detailOnly?'process-resource-tab--panel':''}`}>
    {selectedGuide?detailView:listView}

    <Modal title={`Thêm ${title}`} open={createOpen} onCancel={()=>setCreateOpen(false)} onOk={()=>createForm.submit()} confirmLoading={createMutation.isPending} okText="Tạo" cancelText="Hủy"><Form form={createForm} layout="vertical" onFinish={createMutation.mutate}><Form.Item name="guideCode" label="Mã tài liệu" rules={[{required:true,whitespace:true,message:'Vui lòng nhập mã'}]}><Input maxLength={100}/></Form.Item><Form.Item name="guideName" label="Tên tài liệu" rules={[{required:true,whitespace:true,message:'Vui lòng nhập tên'}]}><Input maxLength={255}/></Form.Item></Form></Modal>
    <Modal title={`Sửa ${title}`} open={Boolean(editingGuide)} onCancel={()=>setEditingGuide(null)} onOk={()=>editForm.submit()} confirmLoading={updateMutation.isPending} okText="Lưu" cancelText="Hủy"><Form form={editForm} layout="vertical" onFinish={updateMutation.mutate}><Form.Item label="Mã tài liệu"><Input value={editingGuide?.GuideCode} disabled/></Form.Item><Form.Item name="guideName" label="Tên tài liệu" rules={[{required:true,whitespace:true}]}><Input maxLength={255}/></Form.Item><Form.Item name="status" label="Trạng thái" rules={[{required:true}]}><Select options={[{value:'ACTIVE',label:'Đang hoạt động'},{value:'INACTIVE',label:'Ngừng hoạt động'},{value:'ARCHIVED',label:'Đã lưu trữ'}]}/></Form.Item></Form></Modal>
    <Modal title={`Tạo phiên bản · ${versionGuide?.GuideCode||''}`} open={Boolean(versionGuide)} onCancel={()=>setVersionGuide(null)} onOk={()=>versionForm.submit()} confirmLoading={createVersionMutation.isPending} okText="Tạo phiên bản" cancelText="Hủy"><Form form={versionForm} layout="vertical" onFinish={createVersionMutation.mutate}><VersionFields/></Form></Modal>
    <Modal title={`Sửa phiên bản · ${editingVersion?.VersionCode||''}`} open={Boolean(editingVersion)} onCancel={()=>setEditingVersion(null)} onOk={()=>versionEditForm.submit()} confirmLoading={updateVersionMutation.isPending} okText="Lưu" cancelText="Hủy"><Form form={versionEditForm} layout="vertical" onFinish={updateVersionMutation.mutate}><VersionFields includeExpiry/></Form></Modal>
  </div>;
}
