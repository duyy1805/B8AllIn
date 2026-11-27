import api from './axios';

export const getProcessGuides = async (processId, relationType) => {
  const { data } = await api.get(`/processes/${processId}/guides`, { params: { relationType } });
  return data.data;
};

export const createProcessGuide = async (processId, payload) => {
  const { data } = await api.post(`/processes/${processId}/guides`, payload);
  return data.data;
};

export const updateGuide = async (id, payload) => {
  const { data } = await api.put(`/guides/${id}`, payload);
  return data.data;
};

export const deleteGuide = async id => {
  const { data } = await api.delete(`/guides/${id}`);
  return data.data;
};

export const restoreGuide = async id => {
  const { data } = await api.post(`/guides/${id}/restore`);
  return data.data;
};

export const permanentDeleteGuide = async id => {
  const { data } = await api.delete(`/guides/${id}/permanent`);
  return data.data;
};

export const createGuideVersion = async (guideId, payload) => {
  const { data } = await api.post(`/guides/${guideId}/versions`, payload);
  return data.data;
};

export const updateGuideVersion = async (id, payload) => {
  const { data } = await api.put(`/guide-versions/${id}`, payload);
  return data.data;
};

export const deleteGuideVersion = async id => {
  const { data } = await api.delete(`/guide-versions/${id}`);
  return data.data;
};

export const restoreGuideVersion = async id => {
  const { data } = await api.post(`/guide-versions/${id}/restore`);
  return data.data;
};

export const permanentDeleteGuideVersion = async id => {
  const { data } = await api.delete(`/guide-versions/${id}/permanent`);
  return data.data;
};
