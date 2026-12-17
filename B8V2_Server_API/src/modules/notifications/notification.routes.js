const router=require('express').Router(); const asyncHandler=require('../../utils/asyncHandler'); const {authRequired,requireRoles}=require('../../middleware/auth'); const {execProc}=require('../../utils/proc'); const master=require('../master/master.repository'); const mail=require('./notification.service');
router.use(authRequired,requireRoles('ADMIN'));
router.get('/departments/:departmentId/recipients',asyncHandler(async(req,res)=>{ const departmentId=Number(req.params.departmentId); const selected=(await execProc('B8V2.sp_DepartmentMailRecipient_Get',{DepartmentId:{type:'int',value:departmentId}})).recordset||[]; const selectedIds=new Map(selected.map(row=>[Number(row.UserId),row])); const users=await master.getEligibleMailUsers(departmentId); res.json({success:true,data:users.map(user=>({...user,isRecipient:selectedIds.has(Number(user.UserId)), ...selectedIds.get(Number(user.UserId))}))}); }));
router.patch('/departments/:departmentId/recipients/:userId',asyncHandler(async(req,res)=>{
  const departmentId=Number(req.params.departmentId);
  const userId=Number(req.params.userId);
  const {entityType,enabled}=req.body;
  if(!Number.isSafeInteger(userId)||!['PROCESS_VERSION','PRODUCT_DOCUMENT_VERSION'].includes(entityType)||typeof enabled!=='boolean')
    return res.status(400).json({success:false,message:'Cấu hình nhận mail không hợp lệ.'});
  if(!(await master.getEligibleMailUsers(departmentId,[userId])).length)
    return res.status(400).json({success:false,message:'Tài khoản không đủ điều kiện nhận mail.'});
  await execProc('B8V2.sp_DepartmentMailRecipient_Update',{
    DepartmentId:{type:'int',value:departmentId}, UserId:{type:'int',value:userId},
    EntityType:{type:'varchar',value:entityType}, Enabled:{type:'bit',value:enabled},
    UpdatedBy:{type:'int',value:req.user.userId}
  });
  res.json({success:true});
}));
router.put('/departments/:departmentId/recipients',asyncHandler(async(req,res)=>{ const departmentId=Number(req.params.departmentId); const userIds=[...new Set((req.body.userIds||[]).map(Number).filter(Number.isSafeInteger))]; const eligible=await master.getEligibleMailUsers(departmentId,userIds); if(eligible.length!==userIds.length) return res.status(400).json({success:false,message:'Chỉ có thể chọn tài khoản đang hoạt động, có email và thuộc đúng bộ phận.'}); const result=await execProc('B8V2.sp_DepartmentMailRecipient_Set',{DepartmentId:{type:'int',value:departmentId},UserIds:{type:'nvarchar',value:JSON.stringify(userIds)},UpdatedBy:{type:'int',value:req.user.userId}}); res.json({success:true,data:result.recordset||[]}); }));
router.get('/deliveries',asyncHandler(async(req,res)=>{ const result=await execProc('B8V2.sp_MailDelivery_GetList',{Status:{type:'varchar',value:req.query.status||null},EntityType:{type:'varchar',value:req.query.entityType||null},Page:{type:'int',value:Number(req.query.page||1)},PageSize:{type:'int',value:Number(req.query.pageSize||100)}}); res.json({success:true,data:result.recordset||[]}); }));
router.post('/deliveries/:deliveryId/resend',asyncHandler(async(req,res)=>res.json({success:true,data:await mail.resendDelivery(Number(req.params.deliveryId),req.user.userId)})));
module.exports=router;
