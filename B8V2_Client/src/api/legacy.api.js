import api from './axios';
import { toLegacyUrlKey } from '../utils/legacyKey';
export const getLegacyDocuments = async params => (await api.get('/legacy-documents', { params })).data;
export const getLegacyDetail = async id => (await api.get(`/legacy-documents/${toLegacyUrlKey(id)}`)).data.data;
export const getLegacyPdf = async id => (await api.get(`/legacy-documents/versions/${toLegacyUrlKey(id)}/view`, { responseType: 'blob' })).data;
export const deleteLegacyDocument = async id => (await api.delete(`/legacy-documents/${toLegacyUrlKey(id)}`)).data.data;
export const deleteLegacyVersion = async id => (await api.delete(`/legacy-documents/versions/${toLegacyUrlKey(id)}`)).data.data;
