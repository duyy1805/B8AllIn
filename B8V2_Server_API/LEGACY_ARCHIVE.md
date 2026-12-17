# Tra cứu trực tiếp tài liệu hệ thống cũ

API dùng chung connection và database hiện tại, đọc các bảng trong dbo:
B8_QuyTrinh, B8_QuyTrinhVersion, B8_SanPham, B8_TaiLieuKyThuatSanPham,
B8_QuyTrinh_HuongDan. Không cần database riêng, không nhập metadata hoặc sao chép
PDF, không cần các bảng B8V2.LegacyDocument/LegacyDocumentVersion. Dữ liệu nguồn
thay đổi được phản ánh ở lần truy vấn tiếp theo (gợi ý tìm kiếm cache tối đa 30 giây).
Không join người nhận, không tạo receipt, đào tạo, email hoặc phát hành.

## Triển khai

1. Tài khoản DB của API phải có SELECT trên năm bảng dbo nêu trên.
2. Chạy thủ công database/migrations/20261214_01_legacy_archive.sql. File này hiện
   chỉ tạo quyền LEGACY_DOCUMENT_VIEW và cấp cho các role đang có khi quyền được
   tạo lần đầu; không tạo bảng kho lưu trữ. Role mới cần được cấp quyền chủ động.
   Nếu đã chạy bản cũ, các bảng kho cũ có thể để nguyên; API không dùng đến chúng.
   Không chạy lại import/export của phương án cũ. Không tự động DROP bảng nào.
3. Đăng nhập lại để menu và bộ lọc nguồn cập nhật quyền. Có thể thu hồi quyền trên
   màn hình phân quyền; API vẫn kiểm tra quyền hiện tại cho mỗi request.
4. Máy chạy API phải đọc được PDF theo FilePath của hệ thống cũ. Mặc định cho phép
   C:/QLQT (gồm HD) và C:/QLTL. Nếu cùng máy và đường dẫn đúng, không cần cấu hình.
   Nếu PDF ở nơi khác, cấu hình LEGACY_FILE_MAPPINGS bằng JSON một dòng, ví dụ:

    LEGACY_FILE_MAPPINGS=[{"source":"C:/QLQT","target":"D:/OldDocuments/QLQT"},{"source":"C:/QLTL","target":"D:/OldDocuments/QLTL"}]

   source là tiền tố đường dẫn đã lưu trong DB, target là thư mục tuyệt đối API
   đọc được (có thể là UNC share đã cấp quyền cho tài khoản dịch vụ). Mỗi đường
   dẫn phải nằm trong một mapping, sau khi resolve symlink cũng phải ở trong
   target. Không public thư mục qua IIS/Nginx/static. Không cho frontend gửi path.
   Không dùng LEGACY_ARCHIVE_DIR hoặc LEGACY_DB_NAME nữa.
5. Restart API và triển khai client. Migration và dữ liệu cũ không bị API tự sửa.

## Tra cứu và hiển thị

Trang Quy trình tìm đồng thời tài liệu hiện tại và dbo, có nhãn Hệ thống cũ và
bộ lọc nguồn. Khi điểm khớp bằng nhau ưu tiên hiện tại. Trang Sản phẩm dùng cùng
keyword để hiển thị kết quả lịch sử riêng; không tự map sản phẩm cũ sang ItemCode.
Kho Tài liệu cũ dùng để duyệt toàn bộ. Bấm kết quả mở panel phiên bản/PDF ngay
trên trang, không yêu cầu audience. Phiên bản lịch sử chỉ phục vụ tham khảo.

Khóa API có dạng PROCESS:123, PRODUCT:123, GUIDE:123, FORM:123. Id giống nhau ở
khác bảng hoặc nguồn không bị nhầm. PROCESS dùng Id quy trình, PRODUCT dùng Id
bản ghi tài liệu đại diện. Nhóm phiên bản sản phẩm dựa trên SanPhamId + TenTaiLieu
+ MuaSanPham + MaSanPham; hướng dẫn/biểu mẫu dựa trên QuyTrinhId + Type + mã + tên.
Không gộp mùa/mã khác nhau hoặc suy diễn quan hệ giữa hệ thống cũ và mới.
Metadata trả AVAILABLE chỉ có nghĩa DB có FilePath; khi mở sẽ kiểm tra file vật
lý, thư mục và chữ ký PDF. File mất trả 404, ngoài thư mục cho phép trả 403,
nội dung không phải PDF trả 415; không thể suy ra file còn chỉ từ database.
Không trả đường dẫn vật lý cho frontend.

API cần JWT và LEGACY_DOCUMENT_VIEW (ADMIN luôn có quyền):
- GET /api/legacy-documents?q=&type=ALL&scope=ALL&page=1 (30 dòng/trang).
- GET /api/legacy-documents/PROCESS-123.
- GET /api/legacy-documents/versions/PROCESS-456/view (Id phiên bản).
Process search thêm source=ALL|CURRENT|LEGACY và trả Source=CURRENT|LEGACY.

## Kiểm tra

Chạy node --test tests/legacy.test.js và database/tests/15_test_legacy_archive.sql
(script SQL chỉ SELECT, có transaction và ROLLBACK). Kiểm tra database thật trước
triển khai vì mã nguồn cũ không kèm DDL đầy đủ. Riêng Trung tâm đo lường có API
nguồn riêng, chưa được chứng minh nằm trong năm bảng dbo này.

## Xóa vĩnh viễn dữ liệu tài liệu cũ

Sau migration 20261215_01_legacy_soft_delete.sql, chạy thủ công migration
20261215_02_legacy_permanent_delete.sql trước khi triển khai API/client hiện tại.
Migration mới chỉ cài procedure và cập nhật mô tả quyền, không xóa tài liệu sẵn có.
Không gọi procedure SoftDelete trong API nữa. Các cột soft-delete cũ được giữ
để tương thích; không tự quét hoặc xóa các hồ sơ đã ẩn trước đây.

Quyền LEGACY_DOCUMENT_DELETE được giữ nguyên (mặc định ADMIN), cần đồng thời
LEGACY_DOCUMENT_VIEW. DELETE /api/legacy-documents/:key xóa toàn bộ hồ sơ;
DELETE /api/legacy-documents/versions/:key chỉ xóa phiên bản. Kết quả có
Deleted=true, Permanent=true, Scope và AffectedRows (gồm các dòng phụ thuộc).

Với PROCESS, khóa hồ sơ là Id quy trình; khóa phiên bản là Id trong
B8_QuyTrinhVersion. Xóa cả quy trình bao gồm mọi phiên bản, hướng dẫn và biểu mẫu.
Với PRODUCT, chỉ xóa nhóm phiên bản cùng sản phẩm/tên/mùa/mã; không xóa
B8_SanPham hoặc tài liệu khác. Với GUIDE/FORM, giữ quy trình cha.
Trạng thái xem, phản hồi và xác nhận phụ thuộc được DELETE trước bản ghi cha.
Chỉ áp dụng các bảng B8 gốc, không ảnh hưởng các bảng _T hoặc dữ liệu B8V2 mới.
Tất cả nằm trong một transaction có audit ID bảng/dòng; khi lỗi FK/audit,
rollback toàn bộ. Ràng buộc lạ trả 409; không tắt FK để ép xóa.
Dữ liệu bị xóa khỏi cả ứng dụng cũ vì đã DELETE trong dbo. Không khôi phục từ
UI được. Các PDF/DOCX vật lý vẫn giữ nguyên, kể cả file đang dùng chung.
Không có thao tác tự xóa tài liệu thực tế khi deploy hoặc chạy migration.

Script kiểm thử dùng fixture và luôn ROLLBACK:
database/tests/17_test_legacy_permanent_delete.sql. Script 16 là kiểm thử lịch sử
cho phương án soft-delete trước đây; không dùng để nghiệm thu API hiện hành.

## URL qua IIS/proxy

Client chuyển khóa nội bộ PRODUCT:123 thành PRODUCT-123 trên URL cho detail/PDF/DELETE.
Backend nhận cả dấu gạch ngang và dấu hai chấm để tương thích. Không đổi ID
nguồn hoặc database. IIS có thể chặn %3A trước Node.js, gây 400 HTML thiếu header
CORS dù middleware CORS đúng. Triển khai cả API và client mới, tải lại trình duyệt
để tránh bundle cũ tiếp tục gọi URL có %3A. Không cần nới request filtering/IIS.
