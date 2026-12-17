import api from './axios';

export const getDepartmentMailRecipients = async departmentId => {
  const { data } = await api.get(`/notifications/departments/${departmentId}/recipients`);
  return data.data;
};
export const setDepartmentMailRecipients = async ({ departmentId, userId, entityType, enabled }) => {
  const { data } = await api.patch(`/notifications/departments/${departmentId}/recipients/${userId}`, { entityType, enabled });
  return data.data;
};
export const getMailDeliveries = async (params = {}) => {
  const { data } = await api.get('/notifications/deliveries', { params });
  return data.data;
};
export const resendMailDelivery = async deliveryId => {
  const { data } = await api.post(`/notifications/deliveries/${deliveryId}/resend`);
  return data.data;
};
