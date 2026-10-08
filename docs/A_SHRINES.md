# A — Kiến trúc nơi thờ tự và contract cho B

Checkpoint 08/10/2026. Nguồn khởi đầu `296f569`; code mới chỉ nằm trong
`src/shrines.js`, test `tools/verify-visual-shrines.mjs`. Đây là model procedural
hư cấu dùng tài nguyên đã có, không phải khảo sát/scan hay bản sao một di tích.
Không tải model, ảnh, texture hoặc âm mới.

## Tư liệu kiến trúc đã đối chiếu

Đọc trực tiếp các nguồn sau ngày 08/10/2026. Ảnh trên trang chỉ dùng để quan sát,
không được lưu vào repo hoặc dùng làm texture.

| Nguồn | Chi tiết có thể tham khảo | Giới hạn khi áp dụng |
|---|---|---|
| [Đình Nại Nam — cổng du lịch thành phố, 16/09/2026](https://danangfantasticity.com/cn/di-tich-kien-truc-nghe-thuat/dinh-nai-nam-phuong-hoa-cuong) | Mái ngói âm dương, vì kèo gỗ, trụ đội, kết cấu chồng rường; khảm sành sứ trên bờ nóc và bờ dải; sân/bình phong/hậu tẩm là các không gian riêng. | Chỉ rút nguyên tắc vật liệu/kết cấu; không thu nhỏ một đình thành am. Trang có đường dẫn CN nhưng nội dung bài là tiếng Việt. |
| [Đình Hải Châu — cổng du lịch thành phố, 15/09/2015](https://danangfantasticity.com/en/cong-trinh-lich-su/dinh-lang-hai-chau) | Quần thể có tiền đường, hành lang, chính điện; gỗ, tường gạch, ngói âm dương và đồ gỗ son thếp vàng. | Không dùng tên Hải Châu cho một model đặt tùy ý trong phố; không tự đưa địa danh thật tới vị trí quest tiện hơn. |
| [Cụm di tích Nam Ô sau trùng tu — ảnh/phóng sự Báo Đà Nẵng, 15/05/2022](https://en.baodanang.vn/phat-huy-gia-tri-cum-di-tich-nam-o-sau-trung-tu-3284294.html) | Đình, miếu Bô Bô, miếu Liễu Hạnh và lăng Ông là những công trình riêng; miếu Bô Bô dùng mái ngói âm dương. | Nam Ô ngoài vùng map. Dùng để phân biệt loại nơi thờ và quan sát vật liệu, không thêm Nam Ô vào map quanh Cầu Rồng. |

Trang VisitDaNang trong handoff bị timeout khi mở trực tiếp; trang cổng thông tin
Hải Châu cũ trả 403. Hồ sơ này dùng nguồn trực tiếp truy cập được phía trên.
Không sử dụng các ngày xếp hạng di tích đang không thống nhất giữa trang phường
và trang du lịch làm nội dung trong game; chúng không cần thiết cho model.

## Phân biệt loại công trình

- **Đình:** không gian cộng đồng và tín ngưỡng làng, có bố cục nhiều gian/chái,
  sân và các đơn nguyên. Chưa dựng đình Hải Châu/Nại Nam đúng từng hạng mục.
- **Miếu/am:** không gian thờ có quy mô và công năng riêng. Model nhỏ hiện tại
  là **am ven đường hư cấu**, không gọi là cả đình hay chùa.
- **Chùa:** cơ sở Phật giáo; không suy ra từ mái cong/ngói hay khói nhang.
  Model này không có chính điện Phật, tượng Phật hoặc tăng xá.
- **Bàn thờ trong nhà:** một tủ thờ đặt thấp, không phải kiến trúc ngoài trời.
  Biến thể hiện tại gợi hình tủ Thần Tài–Ông Địa với cặp tượng ngồi cách điệu;
  không phải bản sao tượng thờ thật. Không tự thêm chữ Hán Nôm giả hoặc nghi lễ.

## Model nhỏ đang dùng được

`buildShrine(world, site)` phân biệt `site.style === 'shrine'` và `altar`.
Am có chân gạch/vữa, hốc thờ mở, cột và giằng/kèo nhỏ, mái ngói cong nhẹ,
bờ nóc/cặp đầu hồi gốm, vùng ẩm/chipped plaster. Tủ gia đình có khung gỗ,
tấm cửa/diềm son, viền đồng cũ, cặp hình ngồi. Cả hai có bát hương với lòng tro
và vành riêng, ba chén trà, đĩa trái cây, bình/cành, chân nến và nhang.

Mái dùng các dải ngói cong cùng lớp ngói dưới, không dùng cone bốn cạnh.
Geometry tĩnh được gộp theo vật liệu; high/low dùng cùng kích thước nhưng khác
tessellation. Bề mặt nhám, đồng giảm metalness, màu patina ổn định theo site ID.
Ánh nến nhỏ và khói hẹp tạo chi tiết mà không thêm PointLight.

| Contract local, đơn vị mét | Giá trị |
|---|---|
| Clearance do Level đã chọn | 1,30 rộng × 1,15 sâu |
| Collider **thực tế** đang có trong Level | 0,70 × 0,70 AABB |
| Thân geometry ở cao độ người chơi ≤ 1,65 | Nằm trong collider 0,70 × 0,70 |
| Mái/overhang tối đa | 1,20 × 1,04; đáy ≥ 1,72 |
| Hướng mặt trước | Local +Z; `atan2(site.nx, site.nz)` |
| Điểm tiếp cận ngoài | Local `(0, +0,80)`, player radius 0,30 |
| Cao độ gốc | `level.heightAt(site.x, site.z)` |

Không đổi vị trí seeded, navigation, ma thật, collision hay quyền quest.
Nếu B cần footprint lớn hơn, phải dùng contract riêng phía dưới và kiểm tra
clearance trước khi đặt, không tái dùng collider nhỏ.

## API và vòng đời

```js
import { buildShrine, updateShrine } from './shrines.js';

// World.buildAltars(): thay body dựng model cũ, giữ dữ liệu Level của B.
this.altars = this.level.fuses.map(site => buildShrine(this, site));

// World.update(t, dt): gọi một lần mỗi frame, không chạy song song loop khói cũ.
for (const altar of this.altars) updateShrine(altar, t, dt);

// Trigger từ quest/host của B; chỉ bật hình ảnh, không hoàn thành quest.
altar.setLit(true); // hoặc giữ collectFuse cũ: lit=true; sticks.visible=true
```

Model trả `{id, group, candles, sticks, tips, smoke, topY, lit}` để giữ API cũ,
kèm `{siteType, footprint, setLit(on), update(t, dt)}`. ID numeric và string như
`shrine-1` đều tạo geometry/animation hữu hạn, ổn định. Khói đi lên theo `dt`,
có giới hạn bước 0,10 s khi tab trở lại; không timer, listener hoặc random
gameplay. `setLit(false)` ẩn nhang/khói để replay theo state của B.

`world.add(group)` đưa toàn bộ geometry/material sở hữu vào group World.
**World.dispose là chủ sở hữu giải phóng tài nguyên**: traverse group để dispose
geometry/material; texture từ `world.tex` được mượn và giữ theo vòng đời texture
chung. Geometry primitive tạm được dispose sau merge; material không được dùng
đã dispose ngay. Không tháo riêng group khỏi World trước khi World dispose nếu
chưa giải phóng các tài nguyên trong group đó.

## Miếu một gian mở rộng — đã có model, chưa đặt live

`buildShrineHall(world, site)` là **miếu một gian hư cấu**, độc lập với các fuses
hiện tại. Có tường vôi, chân nền cùng cao độ đường, hai cột gỗ mặt trước,
xà/kèo/trụ đội nhìn từ trong, mái ngói, bờ nóc, dấu ẩm, bàn thờ, khung bài vị,
vật thờ và nhang/khói. Không có tên di tích thật, tượng thần giả định hoặc quest.

Export `SHRINE_HALL_FOOTPRINT`:

- Clearance bao canopy/nền: **5,60 × 5,40 m**; canopy khoảng **5,40 × 4,59 m**.
- Front +Z. Điểm tiếp cận `(0, +3,10)` với radius đề xuất 0,45 m.
- Interaction trong gian: `(0, +0,65)`; lối giữa hai cột rộng trên 2,6 m.
- **7 AABB local** cho hai tường bên, tường sau, hai chân cột, bàn thờ và bài vị.
  B xoay/chuyển chúng sang world; không coi toàn căn miếu là một collider kín.
- Floor top tại `heightAt(x,z)`, group Y thấp hơn 0,18 m để thân nền xuống đất;
  không thêm bậc cao cần API leo/ramp. Nội thất là không gian đi được.

Trước khi dùng, B phải kiểm tra toàn clearing, đường đi spawn→approach→interaction,
water/building/props, heightAt liên tục, cả collider và navigation lưới 4 m.
Tạm thời **không gọi builder này trong World live**, không thay mô hình nhỏ bằng
scale lớn. B chọn site/quest/clearance rồi A mới đặt và chụp trong map.

## Kiểm chứng tại checkpoint này

`node tools/verify-visual-shrines.mjs` pass:

- Seeds 42 / 20261008 / 987654, high/low: thân vừa collider, canopy vừa clearance,
  approach không bị collision đẩy, Y/orientation theo site.
- 6 site: **58 mesh**, **16.944 triangle high / 10.192 low**; geometry static
  gộp thành ≤ 7 mesh vật liệu/site, cộng 3 stick mesh và sprite không đèn thật.
- Model/string-ID hữu hạn và deterministic; smoke cùng tốc độ ở 30/120 Hz;
  bật/tắt visual không mutate `Level.fuses` hoặc hoàn thành quest.
- Material được dùng và material bỏ trống đều được dispose đúng một lần khi
  mô phỏng đường dispose của World. Không tạo texture mới/timer cần cleanup.
- Hall high/low: **11 mesh**, **2.348 / 1.532 triangle**, canopy trong clearing;
  thân khớp 7 collider đề xuất; under-tile roof ở trên đầu và điểm tiếp cận/
  interaction không nằm trong collider.

Test Node chứng minh geometry/contract; không tự chứng minh cảm giác khi nhìn,
GPU memory thật, hiệu năng điện thoại hay quest mới. Root A quản lý ảnh high/low
trong scene, World replay và tích hợp cuối. Hall chưa có site được B duyệt;
không coi vòng thắp 6 nhang cũ là bằng chứng quest mới chạy được.
