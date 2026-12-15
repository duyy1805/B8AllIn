const router=require('express').Router();
const {execProc}=require('../../utils/proc');
const asyncHandler=require('../../utils/asyncHandler');
const {authRequired,requirePermissions,requireAnyPermission,requireRoles}=require('../../middleware/auth');
const assignedProcess=require('./assignedProcess.repository');
const {getUsersByIds}=require('../master/master.repository');
const {positiveId,deletedMode,assertVersionDates}=require('../../utils/validation');
const {canViewProcessResources,canViewAll}=require('../auth/authorization.service');
const {mapGuideResult,mapGuideDetail}=require('../guides/guide.mapper');
const legacy=require('../legacy/legacy.repository');

router.use(authRequired);

router.get('/',requireAnyPermission('DOCUMENT_VIEW_ALL','PROCESS_EDIT','PROCESS_DELETE','PROCESS_VERSION_EDIT','PROCESS_VERSION_DELETE'),asyncHandler(async(req,res)=>{
  const mode=deletedMode(req.query.deletedMode,req.user);
  const r=await execProc('B8V2.sp_Process_GetList',{
    Keyword:{type:'nvarchar',value:req.query.keyword||null},
    Status:{type:'varchar',value:req.query.status||null},
    OwnerDepartmentId:{type:'int',value:req.query.departmentId?Number(req.query.departmentId):null},
    Page:{type:'int',value:Number(req.query.page||1)},
    PageSize:{type:'int',value:Number(req.query.pageSize||50)},
    DeletedMode:{type:'varchar',value:mode}
  });
  res.json({success:true,data:r.recordset});
}));

router.post('/',requirePermissions('DOCUMENT_CREATE'),asyncHandler(async(req,res)=>{
  const b=req.body;
  const r=await execProc('B8V2.sp_Process_Create',{
    ProcessCode:{type:'nvarchar',value:b.processCode},
    ProcessName:{type:'nvarchar',value:b.processName},
    OwnerDepartmentId:{type:'int',value:b.ownerDepartmentId},
    CreatedBy:{type:'int',value:req.user.userId}
  });
  res.status(201).json({success:true,data:r.recordset[0]});
}));

router.get('/search',asyncHandler(async(req,res)=>{
  const keyword=String(req.query.q||'').trim();
  if(keyword.length<2) return res.json({success:true,data:[]});
  const entityType=String(req.query.type||'ALL').trim().toUpperCase();
  if(!['ALL','PROCESS','GUIDE','FORM'].includes(entityType)) return res.status(400).json({success:false,message:'Loại tìm kiếm không hợp lệ.'});
  const source=String(req.query.source||'ALL').toUpperCase();
  if(!['ALL','CURRENT','LEGACY'].includes(source)) return res.status(400).json({success:false,message:'Nguồn tìm kiếm không hợp lệ.'});
  if(source==='LEGACY'&&!legacy.canViewLegacy(req.user)) return res.status(403).json({success:false,message:'Bạn không có quyền xem tài liệu cũ.'});
  const limit=Math.min(30,Math.max(1,Number.parseInt(req.query.limit,10)||15));
  const [r,oldRows]=await Promise.all([source==='LEGACY'?{recordset:[]}:execProc('B8V2.sp_Process_Search',{
    Keyword:{type:'nvarchar',value:keyword},EntityType:{type:'varchar',value:entityType},
    CanViewAll:{type:'bit',value:canViewAll(req.user)},DepartmentId:{type:'int',value:req.user.departmentId||null},
    Limit:{type:'int',value:limit}
  }),source!=='CURRENT'&&legacy.canViewLegacy(req.user)?legacy.search({keyword,type:entityType,scope:'PROCESS',limit}):[]]);
  res.json({success:true,data:legacy.mergeSearch(r.recordset||[],oldRows,limit)});
}));

router.get('/my-documents',requirePermissions('DOCUMENT_ASSIGNED_VIEW'),asyncHandler(async(req,res)=>{
  const r=await execProc('B8V2.sp_Process_GetMyDocuments',{
    UserId:{type:'int',value:req.user.userId},
    DepartmentId:{type:'int',value:req.user.departmentId||null},
    Page:{type:'int',value:Number(req.query.page||1)},
    PageSize:{type:'int',value:Number(req.query.pageSize||50)}
  });
  const normalizeSearch=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').toLocaleLowerCase('vi');
  const keyword=normalizeSearch(req.query.keyword).trim();
  const guideMatches=keyword ? await execProc('B8V2.sp_ProcessGuide_SearchProcessIds',{
    Keyword:{type:'nvarchar',value:String(req.query.keyword||'').trim()}
  }) : null;
  const guideProcessIds=new Set((guideMatches?.recordset||[]).map(item=>Number(item.ProcessId)));
  const receiptStatus=['PENDING','VIEWED','TRAINED'].includes(req.query.receiptStatus)?req.query.receiptStatus:null;
  const data=(r.recordset||[]).filter(item=>{
    const matchesKeyword=!keyword||[item.ProcessCode,item.ProcessName,item.VersionCode]
      .some(value=>normalizeSearch(value).includes(keyword))||guideProcessIds.has(Number(item.ProcessId));
    return matchesKeyword&&(!receiptStatus||item.DeliveryStatus===receiptStatus);
  });
  res.json({success:true,data});
}));

router.get('/:id/my-versions',requirePermissions('DOCUMENT_ASSIGNED_VIEW'),asyncHandler(async(req,res)=>{
  if(!req.user.departmentId) return res.status(403).json({success:false,message:'Tài khoản không thuộc bộ phận hợp lệ.'});
  const data=await assignedProcess.getAssignedProcessVersions({
    processId:Number(req.params.id),departmentId:Number(req.user.departmentId),
    canViewUploadTime:(req.user.roles||[]).includes('ADMIN') || (req.user.permissions||[]).includes('DOCUMENT_UPLOAD_TIME_VIEW')
  });
  if(!data.process) return res.status(403).json({success:false,message:'Quy trình không được phân phối cho bộ phận của bạn.'});
  res.json({success:true,data});
}));

router.get('/:id/guides',asyncHandler(async(req,res)=>{
  const processId=positiveId(req.params.id,'ProcessId');
  const relationType=String(req.query.relationType||'').toUpperCase();
  if(!['GUIDE','FORM'].includes(relationType)) return res.status(400).json({success:false,message:'RelationType phải là GUIDE hoặc FORM.'});
  if(!await canViewProcessResources(req.user,processId)) return res.status(403).json({success:false,message:'Bạn không được xem tài liệu của quy trình này.'});
  const manager=canViewAll(req.user);
  const r=await execProc('B8V2.sp_Guide_GetByProcess',{
    ProcessId:{type:'int',value:processId},RelationType:{type:'varchar',value:relationType},
    IncludeHistory:{type:'bit',value:manager},IncludeDeleted:{type:'bit',value:manager}
  });
  res.json({success:true,data:mapGuideResult(r)});
}));

router.post('/:id/guides',requirePermissions('DOCUMENT_CREATE'),asyncHandler(async(req,res)=>{
  const b=req.body; const relationType=String(b.relationType||'').toUpperCase();
  const r=await execProc('B8V2.sp_Guide_Create',{
    ProcessId:{type:'int',value:positiveId(req.params.id,'ProcessId')},RelationType:{type:'varchar',value:relationType},
    GuideCode:{type:'nvarchar',value:b.guideCode},GuideName:{type:'nvarchar',value:b.guideName},
    OwnerDepartmentId:{type:'int',value:b.ownerDepartmentId||null},CreatedBy:{type:'int',value:req.user.userId}
  });
  res.status(201).json({success:true,data:mapGuideDetail(r)});
}));

router.get('/:id',requireAnyPermission('DOCUMENT_VIEW_ALL','PROCESS_EDIT','PROCESS_DELETE','PROCESS_VERSION_EDIT','PROCESS_VERSION_DELETE'),asyncHandler(async(req,res)=>{
  const canSeeDeleted=(req.user.roles||[]).includes('ADMIN') || (req.user.permissions||[]).some(code=>['PROCESS_EDIT','PROCESS_DELETE','PROCESS_VERSION_EDIT','PROCESS_VERSION_DELETE'].includes(code));
  const r=await execProc('B8V2.sp_Process_GetDetail',{
    ProcessId:{type:'int',value:positiveId(req.params.id,'ProcessId')},IncludeDeleted:{type:'bit',value:canSeeDeleted}
  });
  const versions=r.recordsets[1]||[];
  const users=await getUsersByIds(versions.map(item=>item.DeletedBy));
  const userNames=new Map(users.map(item=>[Number(item.UserId),item.FullName||item.Username]));
  res.json({success:true,data:{process:r.recordsets[0]?.[0]||null,versions:versions.map(item=>({...item,DeletedByName:userNames.get(Number(item.DeletedBy))||null}))}});
}));

router.put('/:id',requirePermissions('PROCESS_EDIT'),asyncHandler(async(req,res)=>{
  const b=req.body;
  const r=await execProc('B8V2.sp_Process_Update',{
    ProcessId:{type:'int',value:positiveId(req.params.id,'ProcessId')},ProcessName:{type:'nvarchar',value:b.processName},
    OwnerDepartmentId:{type:'int',value:positiveId(b.ownerDepartmentId,'OwnerDepartmentId')},
    Status:{type:'varchar',value:b.status},UpdatedBy:{type:'int',value:req.user.userId}
  });
  res.json({success:true,data:r.recordsets?.[0]?.[0]||r.recordset?.[0]});
}));

router.delete('/:id',requirePermissions('PROCESS_DELETE'),asyncHandler(async(req,res)=>{
  const r=await execProc('B8V2.sp_Process_SoftDelete',{
    ProcessId:{type:'int',value:positiveId(req.params.id,'ProcessId')},DeletedBy:{type:'int',value:req.user.userId}
  });
  res.json({success:true,data:r.recordset?.[0]});
}));

router.post('/:id/restore',requireRoles('ADMIN'),asyncHandler(async(req,res)=>{
  const r=await execProc('B8V2.sp_Process_Restore',{
    ProcessId:{type:'int',value:positiveId(req.params.id,'ProcessId')},RestoredBy:{type:'int',value:req.user.userId}
  });
  res.json({success:true,data:r.recordset?.[0]});
}));

router.post('/:id/versions',requirePermissions('DOCUMENT_VERSION_CREATE'),asyncHandler(async(req,res)=>{
  const b=req.body;
  assertVersionDates({issueDate:b.issueDate,effectiveDate:b.effectiveDate});
  const r=await execProc('B8V2.sp_ProcessVersion_Create',{
    ProcessId:{type:'int',value:Number(req.params.id)},
    VersionCode:{type:'nvarchar',value:b.versionCode},
    Title:{type:'nvarchar',value:b.title||null},
    IssueDate:{type:'date',value:b.issueDate||null},
    EffectiveDate:{type:'date',value:b.effectiveDate||null},
    ChangeSummary:{type:'nvarchar',value:b.changeSummary||null},
    CreatedBy:{type:'int',value:req.user.userId}
  });
  res.status(201).json({success:true,data:r.recordset[0]});
}));

module.exports=router;
