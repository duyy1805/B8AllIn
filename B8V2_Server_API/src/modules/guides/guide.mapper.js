function mapGuideResult(result) {
  const guides=result.recordsets?.[0] || [];
  const versions=result.recordsets?.[1] || [];
  const files=result.recordsets?.[2] || [];
  const filesByVersion=new Map();
  for(const file of files) {
    if(!filesByVersion.has(file.GuideVersionId)) filesByVersion.set(file.GuideVersionId,[]);
    filesByVersion.get(file.GuideVersionId).push(file);
  }
  const versionsByGuide=new Map();
  for(const version of versions) {
    const item={...version,files:filesByVersion.get(version.Id)||[]};
    if(!versionsByGuide.has(version.GuideId)) versionsByGuide.set(version.GuideId,[]);
    versionsByGuide.get(version.GuideId).push(item);
  }
  return guides.map(guide=>({...guide,versions:versionsByGuide.get(guide.Id)||[]}));
}

function mapGuideDetail(result) {
  const guide=result.recordsets?.[0]?.[0] || null;
  if(!guide) return {guide:null,versions:[]};
  const mapped=mapGuideResult({recordsets:[[guide],result.recordsets?.[1]||[],result.recordsets?.[2]||[]]});
  return {guide:mapped[0],versions:mapped[0]?.versions||[]};
}

module.exports={mapGuideResult,mapGuideDetail};
