const { getPool, sql } = require('../../config/db');
const env = require('../../config/env');
const { safeIdentifier: I } = require('../../utils/sqlName');

function departmentTable() {
  const master=env.master;
  return `${I(master.database)}.${I(master.depSchema)}.${I(master.depTable)}`;
}

function paymentName(alias) {
  return `NULLIF(LTRIM(RTRIM(${alias}.${I(env.master.depPaymentName)})),N'')`;
}

function canViewAll(user) {
  const managementPermissions=[
    'DOCUMENT_VIEW_ALL','PROCESS_EDIT','PROCESS_DELETE','PROCESS_VERSION_EDIT','PROCESS_VERSION_DELETE',
    'PRODUCT_EDIT','PRODUCT_DELETE','PRODUCT_DOCUMENT_EDIT','PRODUCT_DOCUMENT_DELETE',
    'PRODUCT_DOCUMENT_VERSION_EDIT','PRODUCT_DOCUMENT_VERSION_DELETE'
  ];
  return user?.roles?.includes('ADMIN') || managementPermissions.some(permission=>user?.permissions?.includes(permission));
}

async function canViewProcessVersion(user, versionId) {
  if (canViewAll(user)) return true;
  return isProcessVersionAssignedToDepartment(user, versionId);
}

async function isProcessVersionAssignedToDepartment(user, versionId, effectiveOnly=false) {
  if (!user?.departmentId) return false;
  const pool = await getPool();
  const result = await pool.request()
    .input('VersionId', sql.Int, Number(versionId))
    .input('DepartmentId', sql.Int, Number(user.departmentId))
    .input('EffectiveOnly', sql.Bit, effectiveOnly)
    .query(`
      SELECT TOP (1) 1 AS Allowed
      FROM [B8V2].[ProcessVersion] version
      JOIN [B8V2].[ProcessVersionAudience] audience
        ON audience.ProcessVersionId = version.Id
       AND audience.IsActive = 1
      JOIN ${departmentTable()} audienceDepartment
        ON audienceDepartment.${I(env.master.depId)} = audience.DepartmentId
      JOIN ${departmentTable()} userDepartment
        ON userDepartment.${I(env.master.depId)} = @DepartmentId
       AND ${paymentName('userDepartment')} = ${paymentName('audienceDepartment')}
      JOIN [B8V2].[ProcessMaster] process ON process.Id=version.ProcessId AND process.DeletedAt IS NULL
      WHERE version.Id = @VersionId AND version.PublishedAt IS NOT NULL AND version.DeletedAt IS NULL
        AND (@EffectiveOnly=0 OR version.Status='EFFECTIVE')
    `);
  return Boolean(result.recordset[0]);
}

async function canViewProductDocumentVersion(user, versionId) {
  if (canViewAll(user)) return true;
  return isProductDocumentVersionAssignedToDepartment(user, versionId, true);
}

async function isProductDocumentVersionAssignedToDepartment(user, versionId, effectiveOnly=false) {
  if (!user?.departmentId) return false;
  const pool = await getPool();
  const result = await pool.request()
    .input('VersionId', sql.Int, Number(versionId))
    .input('DepartmentId', sql.Int, Number(user.departmentId))
    .input('EffectiveOnly', sql.Bit, effectiveOnly)
    .query(`
      SELECT TOP (1) 1 AS Allowed
      FROM [B8V2].[ProductDocumentVersion] version
      JOIN [B8V2].[ProductDocumentVersionAudience] audience
        ON audience.DocumentVersionId = version.Id
       AND audience.IsActive = 1
      JOIN ${departmentTable()} audienceDepartment
        ON audienceDepartment.${I(env.master.depId)} = audience.DepartmentId
      JOIN ${departmentTable()} userDepartment
        ON userDepartment.${I(env.master.depId)} = @DepartmentId
       AND ${paymentName('userDepartment')} = ${paymentName('audienceDepartment')}
      JOIN [B8V2].[ProductDocument] document ON document.Id=version.DocumentId AND document.DeletedAt IS NULL
      JOIN [B8V2].[ProductDocumentMap] mapRow ON mapRow.DocumentId=document.Id AND mapRow.IsActive=1
      JOIN [B8V2].[Product] productRow ON productRow.Id=mapRow.ProductId AND productRow.IsActive=1 AND productRow.DeletedAt IS NULL
      WHERE version.Id = @VersionId AND version.DeletedAt IS NULL
        AND (@EffectiveOnly=0 OR version.Status='EFFECTIVE')
    `);
  return Boolean(result.recordset[0]);
}

async function canViewProcessResources(user, processId) {
  if (canViewAll(user)) return true;
  if (!user?.departmentId) return false;
  const pool = await getPool();
  const result = await pool.request()
    .input('ProcessId', sql.Int, Number(processId))
    .input('DepartmentId', sql.Int, Number(user.departmentId))
    .query(`
      SELECT TOP (1) 1 AS Allowed
      FROM [B8V2].[ProcessVersion] version
      JOIN [B8V2].[ProcessMaster] process ON process.Id=version.ProcessId AND process.DeletedAt IS NULL
      JOIN [B8V2].[ProcessVersionAudience] audience ON audience.ProcessVersionId=version.Id AND audience.IsActive=1
      JOIN ${departmentTable()} audienceDepartment ON audienceDepartment.${I(env.master.depId)}=audience.DepartmentId
      JOIN ${departmentTable()} userDepartment ON userDepartment.${I(env.master.depId)}=@DepartmentId
        AND ${paymentName('userDepartment')}=${paymentName('audienceDepartment')}
      WHERE version.ProcessId=@ProcessId AND version.Status='EFFECTIVE' AND version.DeletedAt IS NULL
    `);
  return Boolean(result.recordset[0]);
}

async function canViewGuide(user, guideId, effectiveOnly=false) {
  if (canViewAll(user)) return true;
  if (!user?.departmentId) return false;
  const pool = await getPool();
  const result = await pool.request()
    .input('GuideId', sql.Int, Number(guideId))
    .input('DepartmentId', sql.Int, Number(user.departmentId))
    .input('EffectiveOnly', sql.Bit, effectiveOnly)
    .query(`
      SELECT TOP (1) 1 AS Allowed
      FROM [B8V2].[Guide] guide
      JOIN [B8V2].[ProcessGuide] link ON link.GuideId=guide.Id
      JOIN [B8V2].[ProcessMaster] process ON process.Id=link.ProcessId AND process.DeletedAt IS NULL
      JOIN [B8V2].[ProcessVersion] processVersion ON processVersion.ProcessId=process.Id AND processVersion.Status='EFFECTIVE' AND processVersion.DeletedAt IS NULL
      JOIN [B8V2].[ProcessVersionAudience] audience ON audience.ProcessVersionId=processVersion.Id AND audience.IsActive=1
      JOIN ${departmentTable()} audienceDepartment ON audienceDepartment.${I(env.master.depId)}=audience.DepartmentId
      JOIN ${departmentTable()} userDepartment ON userDepartment.${I(env.master.depId)}=@DepartmentId
        AND ${paymentName('userDepartment')}=${paymentName('audienceDepartment')}
      WHERE guide.Id=@GuideId AND guide.DeletedAt IS NULL
        AND (@EffectiveOnly=0 OR EXISTS(SELECT 1 FROM [B8V2].[GuideVersion] version WHERE version.GuideId=guide.Id AND version.Status='EFFECTIVE' AND version.DeletedAt IS NULL))
    `);
  return Boolean(result.recordset[0]);
}

async function canViewGuideVersion(user, versionId) {
  if (canViewAll(user)) return true;
  if (!user?.departmentId) return false;
  const pool = await getPool();
  const result = await pool.request().input('VersionId',sql.Int,Number(versionId)).query(`
    SELECT TOP(1) GuideId FROM [B8V2].[GuideVersion]
    WHERE Id=@VersionId AND Status='EFFECTIVE' AND DeletedAt IS NULL
  `);
  return result.recordset[0] ? canViewGuide(user,result.recordset[0].GuideId,true) : false;
}

async function canViewFile(user, fileId) {
  const pool = await getPool();
  if (canViewAll(user)) {
    const managed = await pool.request().input('FileId', sql.BigInt, Number(fileId)).query(`
      SELECT TOP (1) 1 AS Allowed FROM
      (
        SELECT link.FileId FROM [B8V2].[ProcessVersionFile] link
        JOIN [B8V2].[ProcessVersion] version ON version.Id=link.ProcessVersionId AND version.DeletedAt IS NULL
        JOIN [B8V2].[ProcessMaster] process ON process.Id=version.ProcessId AND process.DeletedAt IS NULL
        WHERE link.FileId=@FileId
        UNION ALL
        SELECT link.FileId FROM [B8V2].[ProductDocumentVersionFile] link
        JOIN [B8V2].[ProductDocumentVersion] version ON version.Id=link.DocumentVersionId AND version.DeletedAt IS NULL
        JOIN [B8V2].[ProductDocument] document ON document.Id=version.DocumentId AND document.DeletedAt IS NULL
        WHERE link.FileId=@FileId
        UNION ALL
        SELECT link.FileId FROM [B8V2].[GuideVersionFile] link
        JOIN [B8V2].[GuideVersion] version ON version.Id=link.GuideVersionId AND version.DeletedAt IS NULL
        JOIN [B8V2].[Guide] guide ON guide.Id=version.GuideId AND guide.DeletedAt IS NULL
        JOIN [B8V2].[ProcessGuide] processGuide ON processGuide.GuideId=guide.Id
        JOIN [B8V2].[ProcessMaster] process ON process.Id=processGuide.ProcessId AND process.DeletedAt IS NULL
        WHERE link.FileId=@FileId
        UNION ALL
        SELECT evidence.FileId FROM [B8V2].[ProcessTrainingEvidence] evidence
        JOIN [B8V2].[ProcessVersionDepartmentReceipt] receipt ON receipt.Id=evidence.DepartmentReceiptId AND receipt.IsActive=1
        JOIN [B8V2].[ProcessVersion] version ON version.Id=receipt.ProcessVersionId AND version.DeletedAt IS NULL
        JOIN [B8V2].[ProcessMaster] process ON process.Id=version.ProcessId AND process.DeletedAt IS NULL
        WHERE evidence.FileId=@FileId AND evidence.IsActive=1
        UNION ALL
        SELECT evidence.FileId FROM [B8V2].[ProductDocumentTrainingEvidence] evidence
        JOIN [B8V2].[ProductDocumentVersionDepartmentReceipt] receipt ON receipt.Id=evidence.DepartmentReceiptId AND receipt.IsActive=1
        JOIN [B8V2].[ProductDocumentVersion] version ON version.Id=receipt.DocumentVersionId AND version.DeletedAt IS NULL
        JOIN [B8V2].[ProductDocument] document ON document.Id=version.DocumentId AND document.DeletedAt IS NULL
        WHERE evidence.FileId=@FileId AND evidence.IsActive=1
      ) source
    `);
    return Boolean(managed.recordset[0]);
  }
  if (!user?.departmentId) return false;
  const result = await pool.request()
    .input('FileId', sql.BigInt, Number(fileId))
    .input('DepartmentId', sql.Int, Number(user.departmentId))
    .query(`
      SELECT TOP (1) 1 AS Allowed
      FROM
      (
        SELECT processFile.FileId
        FROM [B8V2].[ProcessVersionFile] processFile
        JOIN [B8V2].[ProcessVersion] version ON version.Id = processFile.ProcessVersionId AND version.PublishedAt IS NOT NULL AND version.DeletedAt IS NULL
        JOIN [B8V2].[ProcessMaster] process ON process.Id=version.ProcessId AND process.DeletedAt IS NULL
        JOIN [B8V2].[ProcessVersionAudience] audience
          ON audience.ProcessVersionId = version.Id AND audience.IsActive = 1
        JOIN ${departmentTable()} audienceDepartment
          ON audienceDepartment.${I(env.master.depId)} = audience.DepartmentId
        JOIN ${departmentTable()} userDepartment
          ON userDepartment.${I(env.master.depId)} = @DepartmentId
         AND ${paymentName('userDepartment')} = ${paymentName('audienceDepartment')}
        WHERE processFile.FileId = @FileId

        UNION ALL

        SELECT documentFile.FileId
        FROM [B8V2].[ProductDocumentVersionFile] documentFile
        JOIN [B8V2].[ProductDocumentVersion] version ON version.Id = documentFile.DocumentVersionId AND version.Status = 'EFFECTIVE' AND version.DeletedAt IS NULL
        JOIN [B8V2].[ProductDocument] document ON document.Id=version.DocumentId AND document.DeletedAt IS NULL
        JOIN [B8V2].[ProductDocumentMap] mapRow ON mapRow.DocumentId=document.Id AND mapRow.IsActive=1
        JOIN [B8V2].[Product] productRow ON productRow.Id=mapRow.ProductId AND productRow.IsActive=1 AND productRow.DeletedAt IS NULL
        JOIN [B8V2].[ProductDocumentVersionAudience] audience
          ON audience.DocumentVersionId = version.Id AND audience.IsActive = 1
        JOIN ${departmentTable()} audienceDepartment
          ON audienceDepartment.${I(env.master.depId)} = audience.DepartmentId
        JOIN ${departmentTable()} userDepartment
          ON userDepartment.${I(env.master.depId)} = @DepartmentId
         AND ${paymentName('userDepartment')} = ${paymentName('audienceDepartment')}
        WHERE documentFile.FileId = @FileId

        UNION ALL

        SELECT guideFile.FileId
        FROM [B8V2].[GuideVersionFile] guideFile
        JOIN [B8V2].[GuideVersion] guideVersion ON guideVersion.Id=guideFile.GuideVersionId AND guideVersion.Status='EFFECTIVE' AND guideVersion.DeletedAt IS NULL
        JOIN [B8V2].[Guide] guide ON guide.Id=guideVersion.GuideId AND guide.DeletedAt IS NULL
        JOIN [B8V2].[ProcessGuide] guideLink ON guideLink.GuideId=guide.Id
        JOIN [B8V2].[ProcessMaster] guideProcess ON guideProcess.Id=guideLink.ProcessId AND guideProcess.DeletedAt IS NULL
        JOIN [B8V2].[ProcessVersion] guideProcessVersion ON guideProcessVersion.ProcessId=guideProcess.Id AND guideProcessVersion.Status='EFFECTIVE' AND guideProcessVersion.DeletedAt IS NULL
        JOIN [B8V2].[ProcessVersionAudience] guideAudience ON guideAudience.ProcessVersionId=guideProcessVersion.Id AND guideAudience.IsActive=1
        JOIN ${departmentTable()} guideAudienceDepartment ON guideAudienceDepartment.${I(env.master.depId)}=guideAudience.DepartmentId
        JOIN ${departmentTable()} userDepartment ON userDepartment.${I(env.master.depId)}=@DepartmentId
          AND ${paymentName('userDepartment')}=${paymentName('guideAudienceDepartment')}
        WHERE guideFile.FileId=@FileId AND guideFile.FileRole='OFFICIAL'

        UNION ALL

        SELECT evidence.FileId
        FROM [B8V2].[ProcessTrainingEvidence] evidence
        JOIN [B8V2].[ProcessVersionDepartmentReceipt] receipt
          ON receipt.Id = evidence.DepartmentReceiptId AND receipt.IsActive = 1
        JOIN [B8V2].[ProcessVersion] evidenceVersion
          ON evidenceVersion.Id = receipt.ProcessVersionId AND evidenceVersion.Status = 'EFFECTIVE' AND evidenceVersion.DeletedAt IS NULL
        JOIN [B8V2].[ProcessMaster] evidenceProcess ON evidenceProcess.Id=evidenceVersion.ProcessId AND evidenceProcess.DeletedAt IS NULL
        JOIN ${departmentTable()} evidenceDepartment
          ON evidenceDepartment.${I(env.master.depId)} = receipt.DepartmentId
        JOIN ${departmentTable()} userDepartment
          ON userDepartment.${I(env.master.depId)} = @DepartmentId
         AND ${paymentName('userDepartment')} = ${paymentName('evidenceDepartment')}
        WHERE evidence.FileId = @FileId AND evidence.IsActive = 1

        UNION ALL

        SELECT evidence.FileId
        FROM [B8V2].[ProductDocumentTrainingEvidence] evidence
        JOIN [B8V2].[ProductDocumentVersionDepartmentReceipt] receipt ON receipt.Id=evidence.DepartmentReceiptId AND receipt.IsActive=1
        JOIN [B8V2].[ProductDocumentVersion] evidenceVersion ON evidenceVersion.Id=receipt.DocumentVersionId AND evidenceVersion.Status='EFFECTIVE' AND evidenceVersion.DeletedAt IS NULL
        JOIN [B8V2].[ProductDocument] evidenceDocument ON evidenceDocument.Id=evidenceVersion.DocumentId AND evidenceDocument.DeletedAt IS NULL
        JOIN [B8V2].[ProductDocumentMap] evidenceMap ON evidenceMap.DocumentId=evidenceDocument.Id AND evidenceMap.IsActive=1
        JOIN [B8V2].[Product] evidenceProduct ON evidenceProduct.Id=evidenceMap.ProductId AND evidenceProduct.IsActive=1 AND evidenceProduct.DeletedAt IS NULL
        JOIN ${departmentTable()} evidenceDepartment ON evidenceDepartment.${I(env.master.depId)}=receipt.DepartmentId
        JOIN ${departmentTable()} userDepartment ON userDepartment.${I(env.master.depId)}=@DepartmentId
          AND ${paymentName('userDepartment')}=${paymentName('evidenceDepartment')}
        WHERE evidence.FileId=@FileId AND evidence.IsActive=1
      ) allowed
    `);
  return Boolean(result.recordset[0]);
}

module.exports = {
  canViewAll, canViewProcessVersion, isProcessVersionAssignedToDepartment,
  canViewProductDocumentVersion, isProductDocumentVersionAssignedToDepartment,
  canViewProcessResources, canViewGuide, canViewGuideVersion, canViewFile
};
