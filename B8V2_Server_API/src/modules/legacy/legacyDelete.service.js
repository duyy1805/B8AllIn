const {execProc}=require('../../utils/proc');
const {parseKey}=require('./legacy.repository');

async function deleteLegacy(key,scope,userId) {
  const {type,id}=parseKey(key);
  try {
    const result=await execProc('B8V2.sp_LegacyDocument_PermanentDelete',{
      EntityType:{type:'varchar',value:type},Id:{type:'int',value:id},
      Scope:{type:'varchar',value:scope},DeletedBy:{type:'int',value:userId}
    });
    return result.recordset?.[0];
  } catch(error) {
    const number=Number(error.number||error.originalError?.info?.number);
    if(number===59104) error.status=404;
    if(number===59103) error.status=400;
    if(number===547) {
      error.status=409;
      error.message='Tài liệu còn dữ liệu tham chiếu chưa được xử lý. Thao tác xóa đã được hoàn tác.';
      if(error.originalError?.info) error.originalError.info.message=error.message;
    }
    throw error;
  }
}
module.exports={deleteLegacy};
