const router=require('express').Router();
const path=require('path');
const {authRequired,requirePermissions}=require('../../middleware/auth');
const asyncHandler=require('../../utils/asyncHandler');
const env=require('../../config/env');
const repository=require('./legacy.repository');
const {resolveLegacyPdf}=require('./legacyFile.service');
const {deleteLegacy}=require('./legacyDelete.service');

router.use(authRequired,requirePermissions('LEGACY_DOCUMENT_VIEW'));
router.delete('/versions/:id',requirePermissions('LEGACY_DOCUMENT_DELETE'),asyncHandler(async(req,res)=>{
  const data=await deleteLegacy(req.params.id,'VERSION',req.user.userId);
  res.json({success:true,data});
}));
router.delete('/:id',requirePermissions('LEGACY_DOCUMENT_DELETE'),asyncHandler(async(req,res)=>{
  const data=await deleteLegacy(req.params.id,'DOCUMENT',req.user.userId);
  res.json({success:true,data});
}));
router.get('/',asyncHandler(async(req,res)=>{
  const type=String(req.query.type||'ALL').toUpperCase();
  const scope=String(req.query.scope||'ALL').toUpperCase();
  if(!['ALL','PROCESS','GUIDE','FORM','PRODUCT'].includes(type)||!['ALL','PROCESS','PRODUCT'].includes(scope))
    return res.status(400).json({success:false,message:'Bộ lọc không hợp lệ.'});
  const page=Math.max(1,Number.parseInt(req.query.page,10)||1);
  const rows=await repository.search({keyword:String(req.query.q||'').trim(),type,scope,limit:30,offset:(page-1)*30});
  res.json({success:true,data:rows,total:rows[0]?.TotalCount||0});
}));
router.get('/versions/:id/view',asyncHandler(async(req,res)=>{
  const row=await repository.file(req.params.id);
  if(!row) return res.status(404).json({success:false,message:'Không tìm thấy phiên bản tài liệu cũ.'});
  const filename=await resolveLegacyPdf(row.FilePath,env.legacyFileMappings);
  res.setHeader('Content-Type','application/pdf');
  res.setHeader('Content-Disposition',`inline; filename*=UTF-8''${encodeURIComponent(path.basename(filename))}`);
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.sendFile(filename);
}));
router.get('/:id',asyncHandler(async(req,res)=>{
  const data=await repository.detail(req.params.id);
  if(!data.document) return res.status(404).json({success:false,message:'Không tìm thấy tài liệu cũ.'});
  res.json({success:true,data});
}));
module.exports=router;
