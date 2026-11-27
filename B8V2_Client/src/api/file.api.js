import api from './axios';

export const uploadFile = async (file) => {
  const form = new FormData();
  form.append('file', file);

  const { data } = await api.post('/files/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  return data.data;
};

export const attachProcessFile = async (versionId, fileId, fileRole = 'PDF') => {
  const { data } = await api.post(
    `/files/process-version/${versionId}/${fileId}`,
    { fileRole }
  );
  return { ...data.data, mailSummary: data.mailSummary };
};

export const attachProductDocumentFile = async (versionId, fileId, fileRole = 'PDF') => {
  const { data } = await api.post(`/files/product-document-version/${versionId}/${fileId}`, { fileRole });
  return { ...data.data, mailSummary: data.mailSummary };
};

export const attachGuideFile = async (versionId, fileId, fileRole = 'OFFICIAL') => {
  const { data } = await api.post(`/files/guide-version/${versionId}/${fileId}`, { fileRole });
  return data.data;
};

export const getFileBlob = async (fileId) => {
  const { data } = await api.get(`/files/${fileId}/view`, { responseType: 'blob' });
  return data;
};

export const downloadFileBlob = async (fileId) => {
  const { data } = await api.get(`/files/${fileId}/download`, { responseType: 'blob' });
  return data;
};
