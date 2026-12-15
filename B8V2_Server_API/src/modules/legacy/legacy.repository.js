const {getPool,sql}=require('../../config/db');

function canViewLegacy(user) {
  return (user?.roles||[]).includes('ADMIN') || (user?.permissions||[]).includes('LEGACY_DOCUMENT_VIEW');
}
function mergeSearch(current,legacy,limit) {
  return [...current.map(row=>({...row,Source:'CURRENT'})),...legacy.map(row=>({...row,Source:'LEGACY'}))]
    .sort((a,b)=>(b.Score||0)-(a.Score||0) || Number(a.Source==='LEGACY')-Number(b.Source==='LEGACY') || String(a.Code).localeCompare(String(b.Code),'vi')).slice(0,limit);
}
function parseKey(value) {
  const match=/^(PROCESS|PRODUCT|GUIDE|FORM)[:-]([1-9]\d*)$/.exec(String(value));
  if(!match||!Number.isSafeInteger(Number(match[2]))||Number(match[2])>2147483647) {
    const error=new Error('ID tài liệu cũ không hợp lệ.'); error.status=400; throw error;
  }
  return {type:match[1],id:Number(match[2])};
}
// All reads use the current connection/database. No legacy account or receipt joins.
const sourceRows=`
  SELECT CONCAT('PROCESS:',p.Id) EntityId,CAST('PROCESS' AS VARCHAR(20)) EntityType,
    CAST(p.MaSo AS NVARCHAR(255)) Code,CAST(p.TenQuyTrinh AS NVARCHAR(1000)) Name,
    CAST(NULL AS NVARCHAR(255)) ProcessCode,CAST(NULL AS NVARCHAR(1000)) ProcessName,
    CAST(NULL AS NVARCHAR(255)) Customer,CAST(NULL AS NVARCHAR(1000)) ProductName
  FROM dbo.B8_QuyTrinh p WHERE p.B8V2DeletedAt IS NULL
  UNION ALL
  SELECT CONCAT('PRODUCT:',MIN(v.Id)),'PRODUCT',
    CAST(COALESCE(NULLIF(v.MaSanPham,N''),CONCAT('SP-CU-',v.SanPhamId)) AS NVARCHAR(255)),
    CAST(v.TenTaiLieu AS NVARCHAR(1000)),NULL,NULL,
    CAST(p.KhachHang AS NVARCHAR(255)),CAST(p.TenSanPham AS NVARCHAR(1000))
  FROM dbo.B8_TaiLieuKyThuatSanPham v LEFT JOIN dbo.B8_SanPham p ON p.Id=v.SanPhamId
  WHERE v.B8V2DeletedAt IS NULL
  GROUP BY v.SanPhamId,v.TenTaiLieu,v.MuaSanPham,v.MaSanPham,p.KhachHang,p.TenSanPham
  UNION ALL
  SELECT CONCAT(CASE WHEN h.Type=N'Biểu mẫu' THEN 'FORM:' ELSE 'GUIDE:' END,MIN(h.Id)),
    CASE WHEN h.Type=N'Biểu mẫu' THEN 'FORM' ELSE 'GUIDE' END,
    CAST(h.MaHuongDan AS NVARCHAR(255)),CAST(h.TenHuongDan AS NVARCHAR(1000)),
    CAST(p.MaSo AS NVARCHAR(255)),CAST(p.TenQuyTrinh AS NVARCHAR(1000)),NULL,NULL
  FROM dbo.B8_QuyTrinh_HuongDan h LEFT JOIN dbo.B8_QuyTrinh p ON p.Id=h.QuyTrinhId
  WHERE h.B8V2DeletedAt IS NULL AND (p.Id IS NULL OR p.B8V2DeletedAt IS NULL)
  GROUP BY h.QuyTrinhId,h.Type,h.MaHuongDan,h.TenHuongDan,p.MaSo,p.TenQuyTrinh`;
async function search({keyword='',type='ALL',scope='ALL',limit=30,offset=0}) {
  const pool=await getPool();
  const result=await pool.request().input('Keyword',sql.NVarChar(255),keyword.slice(0,255))
    .input('Type',sql.VarChar(20),type).input('Scope',sql.VarChar(20),scope)
    .input('Limit',sql.Int,limit).input('Offset',sql.Int,offset).query(`
    ;WITH SourceRows AS (${sourceRows})
    SELECT *, 'LEGACY' Source,COUNT(*) OVER() TotalCount,
      CASE WHEN Code COLLATE Vietnamese_CI_AI=@Keyword COLLATE Vietnamese_CI_AI THEN 100
        WHEN Code COLLATE Vietnamese_CI_AI LIKE @Keyword+N'%' COLLATE Vietnamese_CI_AI THEN 80
        WHEN Name COLLATE Vietnamese_CI_AI LIKE @Keyword+N'%' COLLATE Vietnamese_CI_AI THEN 60
        WHEN Code COLLATE Vietnamese_CI_AI LIKE N'%'+@Keyword+N'%' COLLATE Vietnamese_CI_AI THEN 50 ELSE 40 END Score
    FROM SourceRows
    WHERE (@Type='ALL' OR EntityType=@Type)
      AND (@Scope='ALL' OR (@Scope='PROCESS' AND EntityType<>'PRODUCT') OR (@Scope='PRODUCT' AND EntityType='PRODUCT'))
      AND (@Keyword=N'' OR Code COLLATE Vietnamese_CI_AI LIKE N'%'+@Keyword+N'%' COLLATE Vietnamese_CI_AI
        OR Name COLLATE Vietnamese_CI_AI LIKE N'%'+@Keyword+N'%' COLLATE Vietnamese_CI_AI
        OR ProductName COLLATE Vietnamese_CI_AI LIKE N'%'+@Keyword+N'%' COLLATE Vietnamese_CI_AI
        OR Customer COLLATE Vietnamese_CI_AI LIKE N'%'+@Keyword+N'%' COLLATE Vietnamese_CI_AI)
    ORDER BY Score DESC,Code,EntityId OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;`);
  return result.recordset||[];
}
const versionProjection=`CONVERT(NVARCHAR(100),v.PhienBan) VersionCode,v.NgayHieuLuc EffectiveDate,v.Comment ChangeSummary,
  CASE WHEN NULLIF(v.FilePath,N'') IS NULL THEN 'MISSING' ELSE 'AVAILABLE' END FileStatus`;
const productMatch=`v.SanPhamId=anchor.SanPhamId AND (v.TenTaiLieu=anchor.TenTaiLieu OR (v.TenTaiLieu IS NULL AND anchor.TenTaiLieu IS NULL))
  AND (v.MuaSanPham=anchor.MuaSanPham OR (v.MuaSanPham IS NULL AND anchor.MuaSanPham IS NULL))
  AND (v.MaSanPham=anchor.MaSanPham OR (v.MaSanPham IS NULL AND anchor.MaSanPham IS NULL))`;
const guideMatch=`(v.QuyTrinhId=anchor.QuyTrinhId OR (v.QuyTrinhId IS NULL AND anchor.QuyTrinhId IS NULL))
  AND (v.TenHuongDan=anchor.TenHuongDan OR (v.TenHuongDan IS NULL AND anchor.TenHuongDan IS NULL))
  AND (v.MaHuongDan=anchor.MaHuongDan OR (v.MaHuongDan IS NULL AND anchor.MaHuongDan IS NULL))
  AND (v.Type=anchor.Type OR (v.Type IS NULL AND anchor.Type IS NULL))`;
async function detail(key) {
  const {type,id}=parseKey(key); const pool=await getPool();
  let query;
  if(type==='PROCESS') query=`
    SELECT p.Id,p.MaSo Code,p.TenQuyTrinh Name,'PROCESS' EntityType FROM dbo.B8_QuyTrinh p WHERE p.Id=@Id AND p.B8V2DeletedAt IS NULL;
    SELECT CONCAT('PROCESS:',v.Id) Id,${versionProjection},CAST(NULL AS NVARCHAR(255)) Season
    FROM dbo.B8_QuyTrinhVersion v JOIN dbo.B8_QuyTrinh p ON p.Id=v.QuyTrinhId
    WHERE v.QuyTrinhId=@Id AND v.B8V2DeletedAt IS NULL AND p.B8V2DeletedAt IS NULL ORDER BY v.NgayHieuLuc DESC,v.PhienBan DESC,v.Id DESC;`;
  else if(type==='PRODUCT') query=`
    SELECT v.Id,COALESCE(NULLIF(v.MaSanPham,N''),CONCAT('SP-CU-',v.SanPhamId)) Code,v.TenTaiLieu Name,
      p.TenSanPham ProductName,p.KhachHang Customer,'PRODUCT' EntityType
    FROM dbo.B8_TaiLieuKyThuatSanPham v LEFT JOIN dbo.B8_SanPham p ON p.Id=v.SanPhamId WHERE v.Id=@Id AND v.B8V2DeletedAt IS NULL;
    SELECT CONCAT('PRODUCT:',v.Id) Id,${versionProjection},v.MuaSanPham Season
    FROM dbo.B8_TaiLieuKyThuatSanPham anchor JOIN dbo.B8_TaiLieuKyThuatSanPham v ON ${productMatch}
    WHERE anchor.Id=@Id AND anchor.B8V2DeletedAt IS NULL AND v.B8V2DeletedAt IS NULL ORDER BY v.NgayHieuLuc DESC,v.PhienBan DESC,v.Id DESC;`;
  else query=`
    SELECT h.Id,h.MaHuongDan Code,h.TenHuongDan Name,p.MaSo ParentCode,p.TenQuyTrinh ParentName,@Type EntityType
    FROM dbo.B8_QuyTrinh_HuongDan h LEFT JOIN dbo.B8_QuyTrinh p ON p.Id=h.QuyTrinhId
    WHERE h.Id=@Id AND h.B8V2DeletedAt IS NULL AND (p.Id IS NULL OR p.B8V2DeletedAt IS NULL) AND CASE WHEN h.Type=N'Biểu mẫu' THEN 'FORM' ELSE 'GUIDE' END=@Type;
    SELECT CONCAT(@Type,':',v.Id) Id,CONVERT(NVARCHAR(100),v.PhienBan) VersionCode,v.NgayHieuLuc EffectiveDate,
      v.NoiDungChinhSua ChangeSummary,CASE WHEN NULLIF(v.FilePath,N'') IS NULL THEN 'MISSING' ELSE 'AVAILABLE' END FileStatus
    FROM dbo.B8_QuyTrinh_HuongDan anchor JOIN dbo.B8_QuyTrinh_HuongDan v ON ${guideMatch}
    WHERE anchor.Id=@Id AND anchor.B8V2DeletedAt IS NULL AND v.B8V2DeletedAt IS NULL
      AND NOT EXISTS(SELECT 1 FROM dbo.B8_QuyTrinh p WHERE p.Id=anchor.QuyTrinhId AND p.B8V2DeletedAt IS NOT NULL) AND CASE WHEN anchor.Type=N'Biểu mẫu' THEN 'FORM' ELSE 'GUIDE' END=@Type
    ORDER BY v.NgayHieuLuc DESC,v.PhienBan DESC,v.Id DESC;`;
  const result=await pool.request().input('Id',sql.Int,id).input('Type',sql.VarChar(20),type).query(query);
  return {document:result.recordsets[0]?.[0]||null,versions:result.recordsets[1]||[]};
}
async function file(key) {
  const {type,id}=parseKey(key); const pool=await getPool();
  const table={PROCESS:'B8_QuyTrinhVersion',PRODUCT:'B8_TaiLieuKyThuatSanPham',GUIDE:'B8_QuyTrinh_HuongDan',FORM:'B8_QuyTrinh_HuongDan'}[type];
  const result=await pool.request().input('Id',sql.Int,id).input('Type',sql.VarChar(20),type).query(`
    SELECT FilePath FROM dbo.[${table}] v WHERE Id=@Id AND v.B8V2DeletedAt IS NULL
    ${type==='PROCESS'?'AND EXISTS(SELECT 1 FROM dbo.B8_QuyTrinh p WHERE p.Id=v.QuyTrinhId AND p.B8V2DeletedAt IS NULL)':''}
    ${['GUIDE','FORM'].includes(type)?'AND NOT EXISTS(SELECT 1 FROM dbo.B8_QuyTrinh p WHERE p.Id=v.QuyTrinhId AND p.B8V2DeletedAt IS NOT NULL)':''}
    ${['GUIDE','FORM'].includes(type)?"AND CASE WHEN Type=N'Biểu mẫu' THEN 'FORM' ELSE 'GUIDE' END=@Type":''};`);
  return result.recordset[0];
}
module.exports={search,detail,file,canViewLegacy,mergeSearch,parseKey};
