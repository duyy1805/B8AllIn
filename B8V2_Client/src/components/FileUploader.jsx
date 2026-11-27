import { useState } from 'react';
import { Button, Spin, Upload, message } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import { uploadFile, attachProcessFile, attachProductDocumentFile, attachGuideFile } from '../api/file.api';
import { showMailNotification } from '../utils/mailNotification';

export default function FileUploader({ processVersionId, productDocumentVersionId, guideVersionId, onUploaded }) {
  const [isProcessing, setIsProcessing] = useState(false);

  const customRequest = async ({ file, onSuccess, onError }) => {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      const uploaded = await uploadFile(file);
      let attached;
      if (processVersionId) attached = await attachProcessFile(processVersionId, uploaded.Id, 'PDF');
      else if (productDocumentVersionId) attached = await attachProductDocumentFile(productDocumentVersionId, uploaded.Id, 'PDF');
      else if (guideVersionId) attached = await attachGuideFile(guideVersionId, uploaded.Id, 'OFFICIAL');
      else throw new Error('Không xác định phiên bản cần gắn file.');
      message.success(guideVersionId ? 'Đã tải file chính thức và đưa phiên bản vào hiệu lực' : 'Đã tải PDF lên và đưa phiên bản vào hiệu lực');
      showMailNotification(attached?.mailSummary);
      onSuccess(uploaded);
      onUploaded?.(uploaded);
    } catch (e) {
      message.error(e.response?.data?.message || e.message);
      onError(e);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <>
      <Upload customRequest={customRequest} showUploadList={false} accept={guideVersionId ? undefined : '.pdf'} disabled={isProcessing}>
        <Button icon={<UploadOutlined />} loading={isProcessing} disabled={isProcessing}>
          {isProcessing ? 'Đang xử lý...' : (guideVersionId ? 'Tải file chính thức' : 'Upload PDF')}
        </Button>
      </Upload>
      {isProcessing && <Spin fullscreen size="large" tip={guideVersionId ? 'Đang tải và phát hành tài liệu...' : 'Đang tải tài liệu và gửi email thông báo...'} />}
    </>
  );
}
