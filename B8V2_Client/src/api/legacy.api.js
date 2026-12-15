import api from './axios';
export const getLegacyDocuments = async params => (await api.get('/legacy-documents', { params })).data;
export const getLegacyDetail = async id => (await api.get(`/legacy-documents/${encodeURIComponent(id)}`)).data.data;
export const getLegacyPdf = async id => (await api.get(`/legacy-documents/versions/${encodeURIComponent(id)}/view`, { responseType: 'blob' })).data;
export const deleteLegacyDocument = async id => (await api.delete(`/legacy-documents/${encodeURIComponent(id)}`)).data.data;
export const deleteLegacyVersion = async id => (await api.delete(`/legacy-documents/versions/${encodeURIComponent(id)}`)).data.data;
