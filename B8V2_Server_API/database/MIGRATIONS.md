# Thứ tự cài migration thủ công

Không thêm các file migration vào `99_install_all.sql`. Người quản trị cơ sở dữ liệu chạy thủ công theo thứ tự và kiểm tra trên môi trường thử nghiệm trước:

1. `migrations/20260825_03_role_permission_rbac.sql`
2. `migrations/20260825_04_rbac_role_crud_user_permissions.sql`
3. `migrations/20260825_05_department_payment_name_grouping.sql`
4. `migrations/20260826_01_process_department_training.sql`
5. `migrations/20260826_02_entity_crud_soft_delete.sql`
6. `migrations/20260826_03_product_document_management.sql`

Sau migration cuối, chạy `tests/08_test_product_document_management.sql`. Script test tự mở transaction và luôn `ROLLBACK`; không để lại Product, tài liệu, receipt hay file metadata test.

Có thể kiểm tra riêng cú pháp migration trước khi cài bằng SQLCMD mode với `tests/00_parse_product_document_migration.sql`; file này bật `PARSEONLY` nên không thực thi DDL/DML.

Module Sản phẩm không tạo SQL Agent job, cron, scheduler hoặc trigger đồng bộ nguồn. `TAG_QTKD.dbo.DM_SanPham` chỉ được đọc khi người có quyền `PRODUCT_SYNC` chủ động bấm “Đồng bộ ItemCode”.

## Hướng dẫn và biểu mẫu theo quy trình

Chạy lần lượt `migrations/20261127_01_process_guides_forms.sql` và
`migrations/20261127_02_guide_permanent_delete.sql`, sau đó chạy
`migrations/20261127_03_process_search_guides_forms.sql` và
`migrations/20261127_04_unified_process_search.sql`, rồi chạy
`tests/11_test_process_guides_forms.sql`, `tests/12_test_guide_permanent_delete.sql`,
`tests/13_test_process_search_guides_forms.sql` và `tests/14_test_unified_process_search.sql`.
Các script test luôn `ROLLBACK` và không để lại hướng dẫn, phiên bản hoặc file metadata thử nghiệm.

## Tổng quan sản phẩm cho người nhận

Sau migration nhóm sản phẩm, chạy `migrations/20261128_01_product_user_overview.sql`
để API tài liệu được phân phối trả thêm tên sản phẩm, khách hàng, nhóm, chủng loại,
thị trường, màu/cỡ, thời điểm đồng bộ và trạng thái nguồn.

## Quyền xem thời gian tải tài liệu

Chạy `migrations/20261202_01_document_upload_time_permission.sql` để thêm quyền
`DOCUMENT_UPLOAD_TIME_VIEW` và trả `UploadedAt` trong chi tiết phiên bản Quy trình /
Tài liệu sản phẩm. Migration tự cấp quyền này cho `ADMIN`; các vai trò khác được
cấu hình trên màn hình phân quyền.

## Tra cứu trực tiếp tài liệu cũ trong dbo

`migrations/20261214_01_legacy_archive.sql` chỉ tạo quyền `LEGACY_DOCUMENT_VIEW`.
Không tạo bảng kho hoặc nhập dữ liệu. API đọc trực tiếp năm bảng `dbo.B8_*` cùng
database. Kiểm tra bằng `tests/15_test_legacy_archive.sql`; cấu hình thư mục PDF
theo [LEGACY_ARCHIVE.md](../LEGACY_ARCHIVE.md).

## Xóa mềm tài liệu cũ

Sau `20261214_01_legacy_archive.sql`, chạy thủ công `20261215_01_legacy_soft_delete.sql`
trong thư mục migrations trước khi triển khai API/client. Kiểm tra bằng
`tests/16_test_legacy_soft_delete.sql` (ROLLBACK). Quyền mới `LEGACY_DOCUMENT_DELETE`
mặc định chỉ cấp ADMIN; không tự xóa dữ liệu hay file vật lý.

## Xóa hẳn tài liệu cũ khỏi database (thay thế xóa mềm)

Sau migration `20261215_01_legacy_soft_delete.sql`, chạy thủ công
`migrations/20261215_02_legacy_permanent_delete.sql`. API hiện tại chỉ gọi
`sp_LegacyDocument_PermanentDelete`. Giữ quyền `LEGACY_DOCUMENT_DELETE`; không
xóa hồ sơ nào khi chạy migration. Test hiện hành: `tests/17_test_legacy_permanent_delete.sql`
(fixture và ROLLBACK). Các cột/procedure soft-delete trước đó được giữ để tương thích.
