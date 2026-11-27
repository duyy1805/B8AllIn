const router=require('express').Router();
const {execProc}=require('../../utils/proc');
const asyncHandler=require('../../utils/asyncHandler');
const {authRequired,requirePermissions,requireAnyPermission,requireRoles}=require('../../middleware/auth');
const {positiveId,deletedMode,versionCode}=require('../../utils/validation');
const {getUsersByIds}=require('../master/master.repository');
const management=require('./productManagement.service');
const permanentDelete=require('./productPermanentDelete.service');

router.use(authRequired);

router.post('/wizard',requirePermissions('DOCUMENT_CREATE'),asyncHandler(async(req,res)=>{
  const data=await management.createDocumentWizard(req.body,req.user);
  res.status(201).json({success:true,data});
}));

router.get('/',requireAnyPermission('DOCUMENT_VIEW_ALL','DOCUMENT_CREATE','PRODUCT_DOCUMENT_EDIT','PRODUCT_DOCUMENT_DELETE','PRODUCT_DOCUMENT_VERSION_EDIT','PRODUCT_DOCUMENT_VERSION_DELETE'),asyncHandler(async(req,res)=>{
  const r=await execProc('B8V2.sp_ProductDocument_GetList',{
    Keyword:{type:'nvarchar',value:req.query.keyword||null},
    DocumentTypeId:{type:'int',value:req.query.documentTypeId?Number(req.query.documentTypeId):null},
    Page:{type:'int',value:Number(req.query.page||1)},
    PageSize:{type:'int',value:Number(req.query.pageSize||50)},
    DeletedMode:{type:'varchar',value:deletedMode(req.query.deletedMode,req.user)}
  });
  res.json({success:true,data:r.recordset});
}));

router.post('/',requirePermissions('DOCUMENT_CREATE'),asyncHandler(async(req,res)=>{
  res.status(405).json({success:false,message:'Hãy tạo tài liệu bằng wizard để hệ thống tự sinh mã kỹ thuật và kiểm tra ItemCode.'});
}));

router.post('/:id/itemcodes',requirePermissions('PRODUCT_MANAGE'),asyncHandler(async(req,res)=>{
  const r=await execProc('B8V2.sp_ProductDocument_MapItemCode',{
    DocumentId:{type:'int',value:Number(req.params.id)},ItemCode:{type:'nvarchar',value:req.body.itemCode},
    ApplicableFrom:{type:'date',value:req.body.applicableFrom||null},CreatedBy:{type:'int',value:req.user.userId}
  });
  res.json({success:true,data:r.recordset[0]});
}));

router.delete('/:id/itemcodes/:itemCode',requirePermissions('PRODUCT_MANAGE'),asyncHandler(async(req,res)=>{
  const r=await execProc('B8V2.sp_ProductDocument_UnmapItemCode',{
    DocumentId:{type:'int',value:positiveId(req.params.id,'DocumentId')},ItemCode:{type:'nvarchar',value:req.params.itemCode},
    EndedBy:{type:'int',value:req.user.userId}
  });
  res.json({success:true,data:r.recordset?.[0]});
}));

router.post('/:id/versions',requirePermissions('DOCUMENT_VERSION_CREATE'),asyncHandler(async(req,res)=>{
  const b=req.body;
  const departmentIds=Array.isArray(b.departmentIds)?[...new Set(b.departmentIds.map(Number))]:null;
  if(departmentIds?.some(id=>!Number.isSafeInteger(id)||id<1)) return res.status(400).json({success:false,message:'Danh sách bộ phận nhận không hợp lệ.'});
  const r=await execProc('B8V2.sp_ProductDocumentVersion_Create',{
    DocumentId:{type:'int',value:Number(req.params.id)},VersionCode:{type:'nvarchar',value:versionCode(b.versionCode)},IssueDate:{type:'date',value:b.issueDate||null},
    EffectiveDate:{type:'date',value:b.effectiveDate||null},ChangeSummary:{type:'nvarchar',value:b.changeSummary||null},
    CreatedBy:{type:'int',value:req.user.userId},
    DepartmentIds:{type:'nvarchar',value:departmentIds===null?null:JSON.stringify(departmentIds)}
  });
  res.status(201).json({success:true,data:r.recordset[0]});
}));

router.get('/my/list',requirePermissions('DOCUMENT_ASSIGNED_VIEW'),asyncHandler(async(req,res)=>{
  const r=await execProc('B8V2.sp_ProductDocument_GetMyDocuments',{
    UserId:{type:'int',value:req.user.userId},DepartmentId:{type:'int',value:req.user.departmentId||null},
    Page:{type:'int',value:Number(req.query.page||1)},PageSize:{type:'int',value:Number(req.query.pageSize||50)}
  });
  res.json({success:true,data:r.recordset});
}));

router.get('/:id',requireAnyPermission('DOCUMENT_VIEW_ALL','DOCUMENT_CREATE','PRODUCT_DOCUMENT_EDIT','PRODUCT_DOCUMENT_DELETE','PRODUCT_DOCUMENT_VERSION_EDIT','PRODUCT_DOCUMENT_VERSION_DELETE'),asyncHandler(async(req,res)=>{
  const includeDeleted=(req.user.roles||[]).includes('ADMIN') || (req.user.permissions||[]).some(code=>['PRODUCT_DOCUMENT_EDIT','PRODUCT_DOCUMENT_DELETE','PRODUCT_DOCUMENT_VERSION_EDIT','PRODUCT_DOCUMENT_VERSION_DELETE'].includes(code));
  const r=await execProc('B8V2.sp_ProductDocument_GetDetail',{
    DocumentId:{type:'int',value:positiveId(req.params.id,'DocumentId')},IncludeDeleted:{type:'bit',value:includeDeleted}
  });
  const versions=r.recordsets[1]||[];
  const users=await getUsersByIds(versions.map(item=>item.DeletedBy));
  const userNames=new Map(users.map(item=>[Number(item.UserId),item.FullName||item.Username]));
  res.json({success:true,data:{document:r.recordsets[0]?.[0]||null,versions:versions.map(item=>({...item,DeletedByName:userNames.get(Number(item.DeletedBy))||null})),products:r.recordsets[2]||[],groups:r.recordsets[3]||[]}});
}));

router.put('/:id',requirePermissions('PRODUCT_DOCUMENT_EDIT'),asyncHandler(async(req,res)=>{
  const b=req.body;
  const documentTypeId=positiveId(b.documentTypeId,'DocumentTypeId');
  const r=await execProc('B8V2.sp_ProductDocument_Update',{
    DocumentId:{type:'int',value:positiveId(req.params.id,'DocumentId')},DocumentName:{type:'nvarchar',value:await management.getDocumentTypeName(documentTypeId)},
    DocumentTypeId:{type:'int',value:documentTypeId},
    OwnerDepartmentId:{type:'int',value:b.ownerDepartmentId?positiveId(b.ownerDepartmentId,'OwnerDepartmentId'):null},
    Status:{type:'varchar',value:b.status},UpdatedBy:{type:'int',value:req.user.userId}
  });
  res.json({success:true,data:r.recordset?.[0]});
}));

router.delete('/:id',requirePermissions('PRODUCT_DOCUMENT_DELETE'),asyncHandler(async(req,res)=>{
  const r=await execProc('B8V2.sp_ProductDocument_SoftDelete',{
    DocumentId:{type:'int',value:positiveId(req.params.id,'DocumentId')},DeletedBy:{type:'int',value:req.user.userId}
  });
  res.json({success:true,data:r.recordset?.[0]});
}));

router.post('/:id/restore',requireRoles('ADMIN'),asyncHandler(async(req,res)=>{
  const r=await execProc('B8V2.sp_ProductDocument_Restore',{
    DocumentId:{type:'int',value:positiveId(req.params.id,'DocumentId')},RestoredBy:{type:'int',value:req.user.userId}
  });
  res.json({success:true,data:r.recordset?.[0]});
}));
router.delete('/:id/permanent',requireRoles('ADMIN'),asyncHandler(async(req,res)=>{
  const data=await permanentDelete.permanentDeleteDocument(
    positiveId(req.params.id,'DocumentId'),
    req.user.userId
  );
  res.json({success:true,data});
}));
router.use((error,req,res,next)=>{
  const number=Number(error?.number||error?.originalError?.info?.number);
  if([58008,58009,58010,58101,58102].includes(number)) error.status=409;
  next(error);
});
module.exports=router;
