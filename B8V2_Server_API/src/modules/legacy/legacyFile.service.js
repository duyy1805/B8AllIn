const fs=require('fs/promises');
const path=require('path');

function isInside(root,target) {
  const relative=path.relative(root,target);
  return relative!==''&&relative!=='..'&&!relative.startsWith(`..${path.sep}`)&&!path.isAbsolute(relative);
}
function fail(status,message) { const error=new Error(message); error.status=status; throw error; }

async function resolveLegacyPdf(filePath,mappings) {
  if(!filePath) fail(404,'Phiên bản chưa có đường dẫn PDF.');
  // Match stored Windows paths case-insensitively, with a directory boundary.
  const normalized=String(filePath).replace(/\\/g,'/');
  const candidates=mappings.map(mapping=>({...mapping,source:mapping.source.replace(/\\/g,'/').replace(/\/+$/,'')}))
    .filter(mapping=>normalized.toLowerCase().startsWith(`${mapping.source.toLowerCase()}/`))
    .sort((a,b)=>b.source.length-a.source.length);
  const mapping=candidates[0];
  if(!mapping) fail(403,'Đường dẫn PDF nằm ngoài thư mục tài liệu cũ được cấu hình.');
  const relative=normalized.slice(mapping.source.length+1);
  if(relative.split('/').some(part=>part==='..'||part==='.'||part.includes(':'))) fail(403,'Đường dẫn PDF không hợp lệ.');
  let root,filename;
  try {
    root=await fs.realpath(path.resolve(mapping.target));
    filename=await fs.realpath(path.resolve(root,relative));
  } catch(error) {
    if(['ENOENT','ENOTDIR'].includes(error.code)) fail(404,'Không tìm thấy PDF trên máy chủ cũ.');
    throw error;
  }
  if(!isInside(root,filename)) fail(403,'Đường dẫn PDF không hợp lệ.');
  if(path.extname(filename).toLowerCase()!=='.pdf') fail(415,'Tài liệu không phải PDF.');
  const handle=await fs.open(filename,'r');
  try {
    if(!(await handle.stat()).isFile()) fail(404,'Không tìm thấy PDF.');
    const header=Buffer.alloc(1024);
    const {bytesRead}=await handle.read(header,0,header.length,0);
    if(!header.subarray(0,bytesRead).includes(Buffer.from('%PDF-'))) fail(415,'Nội dung file không phải PDF hợp lệ.');
  } finally { await handle.close(); }
  return filename;
}
module.exports={resolveLegacyPdf,isInside};
