# API endpoints

## Auth
POST /api/auth/login
GET /api/auth/me

## Master
GET /api/master/departments
GET /api/master/document-types
GET /api/master/users

## Roles
GET /api/roles
GET /api/roles/users/:userId
POST /api/roles/users/:userId
DELETE /api/roles/users/:userId/:roleCode

## Processes
GET /api/processes
GET /api/processes/search?q=...&type=ALL|PROCESS|GUIDE|FORM&limit=15
POST /api/processes
GET /api/processes/my-documents
GET /api/processes/:id/my-versions
GET /api/processes/:id
PUT /api/processes/:id
DELETE /api/processes/:id
POST /api/processes/:id/restore (ADMIN)
POST /api/processes/:id/versions
GET /api/processes/:id/guides?relationType=GUIDE|FORM
POST /api/processes/:id/guides

## Process versions
GET /api/process-versions/:id
PUT /api/process-versions/:id
DELETE /api/process-versions/:id
POST /api/process-versions/:id/restore (ADMIN)
POST /api/process-versions/:id/audiences
DELETE /api/process-versions/:id/audiences/:departmentId
POST /api/process-versions/:id/view
POST /api/process-versions/:id/acknowledge (deprecated, trả 410)
GET /api/process-versions/:id/training-confirmation
POST /api/process-versions/:id/training-confirmations
GET /api/process-versions/:id/department-progress

## Process training evidence
DELETE /api/process-training-evidence/:evidenceId

## Products
GET /api/products
POST /api/products/upsert
GET /api/products/:id/detail
PUT /api/products/:id
DELETE /api/products/:id
POST /api/products/:id/restore (ADMIN)
GET /api/products/:itemCode

## Product documents
GET /api/product-documents
POST /api/product-documents
GET /api/product-documents/my/list
GET /api/product-documents/:id
PUT /api/product-documents/:id
DELETE /api/product-documents/:id
POST /api/product-documents/:id/restore (ADMIN)
POST /api/product-documents/:id/itemcodes
DELETE /api/product-documents/:id/itemcodes/:itemCode
POST /api/product-documents/:id/versions

## Product document versions
GET /api/product-document-versions/:id
PUT /api/product-document-versions/:id
DELETE /api/product-document-versions/:id
POST /api/product-document-versions/:id/restore (ADMIN)
POST /api/product-document-versions/:id/audiences
POST /api/product-document-versions/:id/view

## Hướng dẫn và biểu mẫu
GET /api/guides/:id
PUT /api/guides/:id
DELETE /api/guides/:id
POST /api/guides/:id/restore (ADMIN)
DELETE /api/guides/:id/permanent (ADMIN, chỉ sau xóa mềm)
POST /api/guides/:id/versions
GET /api/guide-versions/:id
PUT /api/guide-versions/:id
DELETE /api/guide-versions/:id
POST /api/guide-versions/:id/restore (ADMIN)
DELETE /api/guide-versions/:id/permanent (ADMIN, chỉ sau xóa mềm)

## File
POST /api/files/upload
POST /api/files/process-version/:versionId/:fileId
GET /api/files/:fileId/view
GET /api/files/:fileId/download
POST /api/files/product-document-version/:versionId/:fileId
POST /api/files/guide-version/:versionId/:fileId

Gắn file PDF/SIGNED sẽ tự đưa phiên bản quy trình/tài liệu sản phẩm vào hiệu lực. Với Hướng dẫn/Biểu mẫu, file `OFFICIAL` có thể thuộc bất kỳ định dạng nào và sẽ tự đưa phiên bản vào hiệu lực. Các endpoint submit/review/publish cũ vẫn được giữ trong server để tương thích ngược nhưng không còn thuộc luồng giao diện chính.

## Feedback
POST /api/feedback/process/:versionId
POST /api/feedback/process/:feedbackId/resolve
POST /api/feedback/product/:versionId

## Dashboard
GET /api/dashboard

## Tài liệu hệ thống cũ (đọc trực tiếp dbo)

JWT + `LEGACY_DOCUMENT_VIEW`: `GET /api/legacy-documents?q=&type=ALL&scope=ALL&page=1`,
`GET /api/legacy-documents/:key`, `GET /api/legacy-documents/versions/:key/view`.
Khóa phải kèm loại, ví dụ `PROCESS:123` (trên URL dùng PROCESS-123).
Process search nhận thêm `source=ALL|CURRENT|LEGACY`, kết quả trả `Source`.
Không trả đường dẫn vật lý. Xem [hướng dẫn](LEGACY_ARCHIVE.md).

### Xóa tài liệu cũ

Cần JWT + `LEGACY_DOCUMENT_VIEW` + `LEGACY_DOCUMENT_DELETE`:
- `DELETE /api/legacy-documents/:key`: xóa hẳn hồ sơ, mọi phiên bản và dữ liệu phụ thuộc.
- `DELETE /api/legacy-documents/versions/:key`: xóa hẳn một phiên bản và dữ liệu phụ thuộc.
Khóa trên URL kèm loại như `PRODUCT-123`, `PROCESS-123`. Trả `Deleted`,
`Permanent=true`, `Scope`, `AffectedRows`; ID đã xóa/không tồn tại trả 404. Không xóa PDF vật lý.

### URL tài liệu cũ qua IIS

Trên URL dùng khóa `PRODUCT-123`, `PROCESS-123`, `GUIDE-123`, `FORM-123` cho
GET chi tiết, GET PDF và DELETE. Khóa nội bộ `PRODUCT:123` vẫn giữ nguyên; backend
nhận cả hai dạng. Tránh `%3A` trong path vì IIS có thể trả 400 trước middleware CORS.
