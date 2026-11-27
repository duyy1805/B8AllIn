const router=require('express').Router();
const {execProc}=require('../../utils/proc');
const asyncHandler=require('../../utils/asyncHandler');
const {authRequired,requirePermissions,requireRoles}=require('../../middleware/auth');
const {canViewGuideVersion,canViewAll}=require('../auth/authorization.service');
const {positiveId,assertVersionDates}=require('../../utils/validation');
const {assertGuideVersionActive,assertGuideVersionParentActive}=require('../../utils/entityState');
const permanentDelete=require('./guidePermanentDelete.service');

router.use(authRequired);

router.get('/:id',asyncHandler(async(req,res)=>{
  const id=positiveId(req.params.id,'GuideVersionId');
  if(!await canViewGuideVersion(req.user,id)) return res.status(403).json({success:false,message:'Bạn không được xem phiên bản này.'});
  const manager=canViewAll(req.user);
  const r=await execProc('B8V2.sp_GuideVersion_GetDetail',{GuideVersionId:{type:'int',value:id},IncludeDeleted:{type:'bit',value:manager}});
  res.json({success:true,data:{version:r.recordsets?.[0]?.[0]||null,files:r.recordsets?.[1]||[]}});
}));

router.put('/:id',requirePermissions('PROCESS_VERSION_EDIT'),asyncHandler(async(req,res)=>{
  const b=req.body; assertVersionDates({issueDate:b.issueDate,effectiveDate:b.effectiveDate,expiryDate:b.expiryDate});
  const id=await assertGuideVersionActive(req.params.id);
  const r=await execProc('B8V2.sp_GuideVersion_Update',{
    GuideVersionId:{type:'int',value:id},VersionCode:{type:'nvarchar',value:b.versionCode},Title:{type:'nvarchar',value:b.title||null},
    IssueDate:{type:'date',value:b.issueDate||null},EffectiveDate:{type:'date',value:b.effectiveDate},ExpiryDate:{type:'date',value:b.expiryDate||null},
    ChangeSummary:{type:'nvarchar',value:b.changeSummary||null},UpdatedBy:{type:'int',value:req.user.userId}
  });
  res.json({success:true,data:r.recordset?.[0]});
}));

router.delete('/:id',requirePermissions('PROCESS_VERSION_DELETE'),asyncHandler(async(req,res)=>{
  const id=await assertGuideVersionActive(req.params.id);
  const r=await execProc('B8V2.sp_GuideVersion_SoftDelete',{GuideVersionId:{type:'int',value:id},DeletedBy:{type:'int',value:req.user.userId}});
  res.json({success:true,data:r.recordset?.[0]});
}));

router.post('/:id/restore',requireRoles('ADMIN'),asyncHandler(async(req,res)=>{
  const id=await assertGuideVersionParentActive(req.params.id);
  const r=await execProc('B8V2.sp_GuideVersion_Restore',{GuideVersionId:{type:'int',value:id},RestoredBy:{type:'int',value:req.user.userId}});
  res.json({success:true,data:r.recordset?.[0]});
}));

router.delete('/:id/permanent',requireRoles('ADMIN'),asyncHandler(async(req,res)=>{
  const data=await permanentDelete.permanentDeleteVersion(positiveId(req.params.id,'GuideVersionId'),req.user.userId);
  res.json({success:true,data});
}));

router.use((error,req,res,next)=>{
  const number=Number(error?.number||error?.originalError?.info?.number);
  if([58201,58202].includes(number)) error.status=409;
  next(error);
});

module.exports=router;
