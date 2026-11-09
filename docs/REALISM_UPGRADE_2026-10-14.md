# Nâng cấp map, nhân vật và item theo ảnh thật

Đặc tả ban đầu: 14/10/2026. Đã triển khai một phần; trạng thái hiện hành ở [báo cáo 17/10](../realism-upgrade/04-verification/STATUS-2026-10-17.md). Các nhận xét checkout bên dưới là mốc trước nâng cấp.

## Phạm vi đã chốt với chủ dự án

- Ưu tiên sát ảnh thật, chấp nhận game nặng hơn.
- Nâng cấp toàn bộ vùng chơi hiện tại; không thu hẹp thành một tuyến demo quanh Cầu Rồng.
- Map, nhân vật và vật phẩm phải cùng một chất lượng hình ảnh.
- Giữ bối cảnh kinh dị Đà Nẵng, địa lý 1:1 và gameplay hiện hành.

## Kết quả đọc checkout hiện tại

Đây là nhận xét từ mã nguồn và tài liệu local, chưa phải một lượt đánh giá hình ảnh trong trình duyệt.

| Nhóm | Căn cứ hiện tại | Vấn đề cần giải quyết |
|---|---|---|
| Hình khối nhà | `src/building-massing.js`: thiếu height thì dùng hash ID để chọn chiều cao; hotel fallback 35 m | Cùng vị trí địa lý chưa có nghĩa cùng kiến trúc ngoài đời |
| Mật độ phố | `src/map-data.js` ghép `streets.buildings` với `streets.infill`; tài liệu 11/10 ghi 6.636 nhà bổ sung | Dãy nhà procedural lấp kín phố không chứng minh đúng các nhà thật |
| Mặt tiền | `src/frontages.js`, `src/textures.js` | Cần dữ liệu riêng về tầng, nhịp cửa, mái, ban công, vật liệu và hướng mặt tiền |
| Landmark | `src/landmarks.js`, `src/skyline-landmarks.js`, `src/dragon*.js` | Có model chuyên biệt nhưng nhiều kích thước và chi tiết vẫn ước lượng |
| Người chơi | `src/characters.js`: human.fbx, palette 32×32, thay material toàn mesh | Đổi màu áo không cải thiện giải phẫu, khuôn mặt và chất liệu trang phục |
| Ma | Cùng human.fbx; thêm váy cylinder, tóc bằng plane và mặt canvas | Cần model riêng có khuôn mặt, tóc, áo dài và biến dạng phù hợp ở cự ly gần |
| Đồ nhặt | `src/drops.js`: nước cylinder, tiền box, bản đồ box và ba vạch | Silhouette và chi tiết chưa đủ để nhận biết bằng chính vật thể |
| Đồ nhiệm vụ | `src/quest-props.js`: túi sphere + nắp box, vé plane, kẹp tóc hình đơn giản | Cần mesh và vật liệu có cấu tạo vật thể rõ ràng |

Checkout chứa nhiều WIP đã có trước phiên này trên `codex/party-scaling`.
Không dùng trạng thái nhánh này để kết luận bản production đang chạy giống local.

## 1. Dựng lại kiến trúc toàn vùng chơi

Lập danh mục theo ID công trình và tọa độ, không suy kiến trúc từ seed. Mỗi mục cần:

- ID OSM hoặc ID công trình ổn định; footprint, hướng mặt đường và khu vực.
- Nguồn ảnh, tác giả/quyền sử dụng, ngày ảnh, hướng chụp.
- Số tầng; chiều cao đo được hoặc khoảng ước lượng; mái, khoảng lùi, nhịp cửa.
- Mặt chính/mặt hông có ảnh; phần khuất chưa xác minh phải được ghi riêng.
- Asset/model/material và các mức chi tiết; collider dùng chung tọa độ.
- Mức tin cậy: đo được / đối chiếu nhiều ảnh / ước lượng / chưa có nguồn.

Khảo sát bao phủ hai bờ và các phố bên trong vùng chơi, không chỉ các landmark.
Chia khu để quản lý dữ liệu và tải theo khoảng cách, nhưng tất cả các khu đều nằm
trong phạm vi bàn giao. Scenery bên ngoài vùng chơi được xử lý ở chất lượng phù hợp
với khoảng cách nhìn, không mở rộng phạm vi địa lý ngầm.

Thứ tự trong từng khu: footprint và khoảng trống → số tầng/mái → mặt tiền →
vỉa hè/cây/cột đèn → vật liệu → ánh sáng đêm. Thay nhà infill chỉ khi có căn cứ;
không xóa hàng loạt tạo phố trống hoặc bổ sung chi tiết tưởng tượng rồi gọi là sát thật.

Giữ mốc địa lý OSM. Một ảnh phối cảnh không đủ để suy ra chiều sâu, mặt sau hoặc
cao độ chính xác. Thời điểm ảnh khác nhau cần được ghi nhận để tránh trộn các
phiên bản công trình. Thay collider cần bake lại layout, kiểm tra navigation và
cập nhật phiên bản map nếu ảnh hưởng đồng bộ multiplayer.

## 2. Nhân vật

- Thay model nền bằng người có tỷ lệ tự nhiên, khuôn mặt và trang phục đời thường.
- Skin, tóc, vải và giày có vật liệu riêng; không phủ một bảng màu lên toàn thân.
- Ma nữ có model riêng, tóc có khối, áo dài có tà và cổ áo, bàn tay và khuôn mặt
  chịu được camera jumpscare. Chuyển động bất thường phải có chủ đích.
- Giữ các trạng thái idle/walk/run/death/attack; bổ sung hoặc retarget crouch,
  cầm đèn và đạp xe đúng các hook đang dùng. Không đổi tốc độ/AI để bù animation.
- Kiểm tra bàn chân chạm đất, tay vào ghi đông và đèn pin, đầu không xuyên áo/tóc.
- Asset tải mới cần nguồn và quyền sử dụng rõ ràng. Chưa chọn được model cuối cùng;
  model low-poly miễn phí khác không mặc nhiên đáp ứng yêu cầu sát ảnh thật.

## 3. Vật phẩm và đạo cụ

| Asset | Cấu tạo cần thấy được |
|---|---|
| Chai nước | Thân và vai chai, cổ/nắp, gân nhựa, nhãn, mức nước; xử lý độ trong ổn định |
| Tiền | Tờ mỏng, nếp gấp, mệnh giá đọc được; kích thước và chất liệu khác giấy thường |
| Bản đồ | Giấy gấp thành nếp, đường và sông được in, góc giấy cong; tránh khối hộp dày |
| Túi ướt | Thân có đường may, quai, khóa/nắp, vải ẩm và đáy tiếp xúc đất |
| Vé | Giấy có nội dung liên quan câu chuyện, nếp gấp và mép giấy |
| Kẹp tóc | Kẹp có cơ cấu và hoa trang trí rõ silhouette, phản xạ kim loại có kiểm soát |
| Nhang/đèn hoa đăng | Thân, chân đỡ/cánh, vật liệu và điểm cháy đúng cấu tạo |
| Xe/máy nước/trạm thuê | Tỷ lệ người, tay nắm/nút/khe nhận tiền, cấu tạo bánh/yên/giỏ rõ ràng |

Icon chỉ hỗ trợ tìm đồ; ở khoảng cách tương tác phải nhận biết được vật thể mà
không cần đọc icon. Không thay đổi ID, giá, hiệu ứng, quyền nhặt hoặc snapshot mạng.

## 4. Nguồn tham khảo và asset

- Google Maps/Street View: cần kiểm tra độ phủ và ngày ảnh cho từng tuyến. Phiên này
  chưa khảo sát trực tiếp một hành trình Street View và chưa xác nhận độ phủ.
- Không mặc định ảnh Google có thể tải hàng loạt, cắt thành texture hoặc trích model.
  Hướng dẫn chính thức: https://about.google/brand-resource-center/products-and-services/geo-guidelines/
- Ảnh tự chụp/video do chủ dự án có quyền sử dụng phù hợp cho việc dựng và bake texture.
- Wikimedia Commons có danh mục ảnh phố và công trình Đà Nẵng; cần đọc giấy phép,
  ngày chụp và tác giả của từng ảnh trước khi sử dụng:
  https://commons.wikimedia.org/wiki/Category:Streets_in_Da_Nang
  https://commons.wikimedia.org/wiki/Category:Buildings_in_Da_Nang
- Cổng thông tin Đà Nẵng là đầu mối đối chiếu kiến trúc/quy hoạch, không phải giấy phép
  tự động tái sử dụng ảnh: https://cttdt.danangportal.gov.vn/vi/w/duong-bach-dang-con-duong-noi-lien-qua-khu-va-hien-tai-i

Các đường dẫn trên là đầu mối khảo sát, chưa phải bộ ảnh bao phủ toàn map hoặc bộ
texture đã được cấp phép. Không khẳng định có thể dựng chính xác mọi nhà từ chúng.

## 5. Tiêu chí bàn giao

- Có bảng phủ nguồn ảnh cho mọi khu trong vùng chơi; công trình thiếu nguồn được
  ghi rõ, không dùng số lượng polygon hoặc texture làm thước đo độ giống.
- Ảnh so sánh game/thực tế cùng hướng nhìn tại các góc phố và landmark đại diện
  của từng khu; kiểm tra ban ngày trung tính trước, rồi dưới ánh sáng đêm của game.
- Người/ma: ảnh trước-sau chính diện, bên, sau và clip các động tác, jumpscare.
- Item: cận cảnh và góc nhìn gameplay ban đêm; tương tác thật vẫn hoạt động.
- Chạy build, verify:streets, verify:map, quest-logic sau thay đổi có liên quan;
  đi bộ/đạp xe xuyên toàn vùng, kiểm tra nhặt đồ, replay và co-op.
- Đo dung lượng tải, thời gian vào game, draw calls, triangles, bộ nhớ và thời gian
  khung p50/p95 cùng tuyến/camera/seed. Chốt ngân sách dựa trên baseline đo thực tế.
- Giữ mức đồ họa thấp; chấp nhận nặng hơn không đồng nghĩa bỏ tối ưu hoặc chấp nhận
  crash. Kiểm thử trình duyệt giả lập không thay thế điện thoại thật.

## Đã làm và còn thiếu ở checkpoint này

Đã đọc code map/nhân vật/item, đối chiếu tài liệu layout hiện hành, xác định nguyên
nhân, ghi nhận hai lựa chọn của chủ dự án và tìm đầu mối ảnh tham khảo.

Chưa có bộ ảnh phủ toàn vùng chơi, chưa chọn/rig model người và ma mới, chưa tạo
texture/model thay thế, chưa sửa runtime hoặc kiểm chứng hình ảnh mới. Đây là đặc
tả triển khai, không phải báo cáo nâng cấp hoàn tất.
