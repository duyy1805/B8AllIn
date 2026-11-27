const fs=require('fs/promises');
const path=require('path');
const env=require('../../config/env');
const {execProc}=require('../../utils/proc');

function resolveSafeUploadPath(storagePath) {
  if(!storagePath) return null;
  const uploadRoot=path.resolve(env.uploadDir);
  const absolutePath=path.resolve(storagePath);
  const isInsideUploadRoot=absolutePath===uploadRoot || absolutePath.startsWith(`${uploadRoot}${path.sep}`);
  return isInsideUploadRoot?absolutePath:null;
}

async function cleanupPhysicalFiles(files=[]) {
  const deleted=[];
  const skipped=[];
  const failed=[];

  for(const file of files) {
    const absolutePath=resolveSafeUploadPath(file.StoragePath);
    if(!absolutePath) {
      skipped.push({fileId:file.FileId,name:file.OriginalName,reason:'Đường dẫn file nằm ngoài thư mục upload.'});
      continue;
    }
    try {
      await fs.unlink(absolutePath);
      deleted.push({fileId:file.FileId,name:file.OriginalName});
    } catch(error) {
      if(error.code==='ENOENT') {
        deleted.push({fileId:file.FileId,name:file.OriginalName,alreadyMissing:true});
      } else {
        failed.push({fileId:file.FileId,name:file.OriginalName,error:error.message});
        console.error('Permanent file cleanup failed',file.FileId,error);
      }
    }
  }

  return {deleted,skipped,failed};
}

async function purge(procName,idName,id,userId) {
  const result=await execProc(procName,{
    [idName]:{type:'int',value:id},
    DeletedBy:{type:'int',value:userId}
  });
  const orphanFiles=result.recordset||[];
  const fileCleanup=await cleanupPhysicalFiles(orphanFiles);
  return {purged:true,orphanFileCount:orphanFiles.length,fileCleanup};
}

async function permanentDeleteDocument(documentId,userId) {
  return purge('B8V2.sp_ProductDocument_PermanentDelete','DocumentId',documentId,userId);
}

async function permanentDeleteVersion(documentVersionId,userId) {
  return purge('B8V2.sp_ProductDocumentVersion_PermanentDelete','DocumentVersionId',documentVersionId,userId);
}

module.exports={permanentDeleteDocument,permanentDeleteVersion,resolveSafeUploadPath};
