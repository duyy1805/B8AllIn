const router=require('express').Router();
const {execProc}=require('../../utils/proc');
const asyncHandler=require('../../utils/asyncHandler');
const {authRequired,requirePermissions,requireRoles}=require('../../middleware/auth');
const {canViewGuide,canViewAll}=require('../auth/authorization.service');
const {positiveId,assertVersionDates}=require('../../utils/validation');
const {mapGuideDetail}=require('./guide.mapper');
const permanentDelete=require('./guidePermanentDelete.service');

router.use(authRequired);

router.get('/:id',asyncHandler(async(req,res)=>{
  const guideId=positiveId(req.params.id,'GuideId');
  const manager=canViewAll(req.user);
  if(!await canViewGuide(req.user,guideId,!manager)) return res.status(403).json({success:false,message:'Bạn không được xem tài liệu này.'});
  const r=await execProc('B8V2.sp_Guide_GetDetail',{GuideId:{type:'int',value:guideId},IncludeDeleted:{type:'bit',value:manager},IncludeHistory:{type:'bit',value:manager}});
  res.json({success:true,data:mapGuideDetail(r)});
}));

router.put('/:id',requirePermissions('PROCESS_EDIT'),asyncHandler(async(req,res)=>{
  const b=req.body;
  const r=await execProc('B8V2.sp_Guide_Update',{
    GuideId:{type:'int',value:positiveId(req.params.id,'GuideId')},GuideName:{type:'nvarchar',value:b.guideName},
    OwnerDepartmentId:{type:'int',value:b.ownerDepartmentId||null},Status:{type:'varchar',value:b.status},UpdatedBy:{type:'int',value:req.user.userId}
  });
  res.json({success:true,data:mapGuideDetail(r)});
}));

router.delete('/:id',requirePermissions('PROCESS_DELETE'),asyncHandler(async(req,res)=>{
  const r=await execProc('B8V2.sp_Guide_SoftDelete',{GuideId:{type:'int',value:positiveId(req.params.id,'GuideId')},DeletedBy:{type:'int',value:req.user.userId}});
  res.json({success:true,data:r.recordset?.[0]});
}));

router.post('/:id/restore',requireRoles('ADMIN'),asyncHandler(async(req,res)=>{
  const r=await execProc('B8V2.sp_Guide_Restore',{GuideId:{type:'int',value:positiveId(req.params.id,'GuideId')},RestoredBy:{type:'int',value:req.user.userId}});
  res.json({success:true,data:mapGuideDetail(r)});
}));

router.delete('/:id/permanent',requireRoles('ADMIN'),asyncHandler(async(req,res)=>{
  const data=await permanentDelete.permanentDeleteGuide(positiveId(req.params.id,'GuideId'),req.user.userId);
  res.json({success:true,data});
}));

router.post('/:id/versions',requirePermissions('DOCUMENT_VERSION_CREATE'),asyncHandler(async(req,res)=>{
  const b=req.body; assertVersionDates({issueDate:b.issueDate,effectiveDate:b.effectiveDate});
  const r=await execProc('B8V2.sp_GuideVersion_Create',{
    GuideId:{type:'int',value:positiveId(req.params.id,'GuideId')},VersionCode:{type:'nvarchar',value:b.versionCode},Title:{type:'nvarchar',value:b.title||null},
    IssueDate:{type:'date',value:b.issueDate||null},EffectiveDate:{type:'date',value:b.effectiveDate},ChangeSummary:{type:'nvarchar',value:b.changeSummary||null},CreatedBy:{type:'int',value:req.user.userId}
  });
  res.status(201).json({success:true,data:r.recordset?.[0]});
}));

router.use((error,req,res,next)=>{
  const number=Number(error?.number||error?.originalError?.info?.number);
  if([58201,58202].includes(number)) error.status=409;
  next(error);
});

module.exports=router;
