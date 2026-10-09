# Story bible & quest graph — “Chuyến đò cuối”

Phiên bản truyện: **gameplay-4-party-interiors** (09/10/2026). Toàn bộ nhân vật, sự kiện, bến đò và
am thờ dưới đây là **hư cấu của game**. Nguồn cảm hứng và mức độ xác thực của từng
chất liệu nằm trong [STORY_SOURCES.md](STORY_SOURCES.md) (mã S1–S14).

## 1. Logline

Đêm Rằm tháng Bảy, khu ven sông Hàn mất điện lúc 2 giờ sáng. Một nhóm bạn tan ca
đêm thấy điện thoại cùng tắt nguồn và mọi con phố đều dẫn về bờ sông. Một chiếc túi
vải ướt sũng nằm giữa vỉa hè khô: trong đó có tấm vé đò từ năm 1998. Muốn về nhà,
họ phải đưa người chủ chiếc túi — một cô gái chưa bao giờ lên bờ — về trước.

## 2. Nhân vật

| Nhân vật | Vai trò | Ghi chú |
|---|---|---|
| Nhóm người chơi (1–8) | Bạn bè làm ca đêm ở một quán ven sông | Không có tên cố định; dùng tên người chơi. Điện thoại tắt cùng lúc nên không thể trả tiền bằng QR/gọi xe |
| **Thu** (hư cấu) | Ma nữ áo trắng | 17 tuổi, nhà bên bờ Tây. Đêm Rằm tháng Bảy 1998 đi chuyến đò ngang cuối từ bờ Đông về; đò lật giữa sông, không tìm thấy xác (S1, S3, S10) |
| Má của Thu (hư cấu, đã mất) | Người giữ lửa | Lập am nhỏ ven đường gần bờ sông, nơi Thu hay đứng đợi đò (S9). Mỗi Rằm tháng Bảy thắp nhang, gọi tên con và thả một chiếc đèn giấy xuống sông (hư cấu, cảm hứng S8, S11). Từ khi bà mất, không còn ai gọi tên Thu |
| Người giữ bến (hư cấu, không xuất hiện) | Người ghi sổ khách đò | Sổ của ông ghi Thu “chưa lên bờ” |

## 3. Luật của ma (gameplay ↔ truyện)

1. **Cô hồn chưa ai gọi tên** (S5, S10): Thu không có mộ, am bị bỏ hoang. Đêm Rằm
   tháng Bảy, cô đi tìm người qua sông để có ai đưa mình về.
2. **Ma đưa lối** (S4): đêm nay mọi con phố quanh nhóm đều vòng về bờ sông — lý do
   game giữ người chơi trong khu 1,6 × 1,2 km.
3. **Cô nhìn và nghe**: chạy, nói lớn, lắc máy, lục đồ đều gây tiếng động (giữ AI cũ).
   Đèn pin/đèn xe giúp cô thấy bạn.
4. **Người bị bắt phải “ở lại thay”** (motif ma da S3): bị chạm là thua, xem như bị
   giữ lại bên sông. Không có hồi sinh.
5. **Gọi tên vào ban đêm sẽ bị hồn nghe thấy** (S7): nghi lễ cuối bắt buộc gọi tên
   Thu. Cô nghe thấy, mất kiểm soát và săn cả nhóm (chế độ hunt) cho tới khi đèn
   giấy được thả xuống sông.
6. **Tiền rơi đêm tháng Bảy** (S6): người ta kiêng nhặt. Nhóm vẫn phải nhặt để thuê
   xe; mỗi tờ phát tiếng xào xạc mà cô nghe được. Đây là kiêng kỵ được kể lại,
   không phải phép thuật được game khẳng định.

## 4. Quest graph mới — duyệt trước triển khai (09/10/2026)

```text
arrive → bike → search (bến: sổ + chìa khóa đồng + tiền)
 → interiors [2–4 nhà seeded, OSM ID/footprint giữ nguyên]
   nhà 1 bờ Đông: phòng trước → kho tối → phòng ngủ: mảnh sổ + chìa nhà kế
   nhà 2 bờ Tây: phòng trước → kho tối → phòng ngủ: thư má + chìa nhà kế
   nhà 3–4 nếu seed chọn: đổi bờ, lần theo danh sách hành khách còn thiếu
   mỗi nhà: mở khóa cửa → lục đủ chứng cứ ở các phòng → chìa kế mở
 → assemble (bàn trong nhà cuối): ghép trình tự tiếng chuông → đò rời → đò lật
 → vigil (nhà cuối): giữ đồng thời các dây chuông ở các phòng riêng trong 12 s
 → shrine (mang kẹp tóc về am) → call → release → dawn
```

**Câu chuyện thêm:** sổ bến bị xé, chỉ còn địa chỉ nhà người giữ bến. Chìa khóa đồng
mở nhà đầu. Những căn nhà giữ các phiên bản khác nhau của đêm đò lật: chuông gọi
khách, chuyến đò rời bến, rồi tiếng nước. Thư của má Thu ghi đúng thứ tự. Ghép sai
làm chuông vang, báo vị trí cho ma. Ghép đúng mới tìm được đèn hoa đăng và mở dây
chuông. Nhóm giữ các dây ở phòng khác nhau để tiếng gọi không bị nuốt mất.

| Stage | Điều kiện bắt buộc | Nhịp / threat |
|---|---|---|
| arrive / bike / search | Túi, hành trình qua cầu, đọc sổ và lấy chìa đồng | 0 / 1 / 2 |
| interiors | Mở từng nhà bằng chìa đã tìm; mỗi nhà có 3–6 mảnh ở phòng khác nhau; chỉ đủ mảnh mới có chìa nhà tiếp | 3 |
| assemble | Tại bàn nhà cuối, chọn đúng 3 sự kiện theo nhật ký; sai thì xóa lựa chọn và gây tiếng động | 4 |
| vigil | 1 người/điểm khác nhau, cùng giữ liên tục 12 s. Đổi phòng, buông tay, chết hoặc rời thì tiến độ reset. Một người còn sống vẫn có thể hoàn thành | 4 |
| shrine / call / release / dawn | Giữ chuỗi kẹp tóc, gọi tên và thả đèn cũ | 4 / 5 / 6 / 0 |

**Scaling:** khóa theo roster lúc bắt đầu, không giảm số mảnh khi ai chết/rời.
`difficultyFactor(playerCount)` của F điều khiển số chứng cứ mỗi nhà:
`min(6, 3 + ceil((factor - 1) * 6))`. Nếu F chưa cung cấp trên main, dùng fallback
công khai `1 + 0.08 × (players - 1)` qua điểm tiêm của `QuestState`; công thức này đã được F bàn giao.
Khi tích hợp, export của F là nguồn chính. Quorum dây chuông = min(roster ban đầu, người còn sống,
số dây), tối đa 4; giảm quorum khi chết/rời để tránh softlock, vẫn phải giữ lại đủ
12 s. Các peer lấy budget từ snapshot host.

**15–25 phút là mục tiêu playtest, chưa phải số đã đo:** 2–4 nhà đổi bờ khiến chia
nhóm không thể lấy chìa sớm; 6–24 lượt khám phòng, quay lại lấy đồ, ghép thư và
chặng đồng thời cộng thời gian trốn ma. Không thêm bộ đếm chờ giả để kéo dài ván.
Test route không ma chỉ đo lower bound; cần chơi thật 1/2/4 người để cân lại.

**Nội thất:** một tầng, ít nhất 3 phòng có vách/cửa phòng, tủ trốn, góc tối.
Không suy diễn sơ đồ nhà thực: chỉ footprint là dữ liệu OSM, cửa/phòng là hư cấu.
`level.interiors[]` xuất `{id, osmId, footprint, door, rooms, walls, searches, pads}`
cho C bỏ facade/chướng ngại tại cửa. B dựng shell tương thích khi C chưa tích hợp.
Ma dùng cùng collision và lối cửa, không có phòng an toàn miễn nhiễm.

**Dẫn đường:** ngoài nhà chỉ biết cửa; trong nhà chỉ biết các phòng chưa khám,
không công khai vật nằm trong ngăn nào. Nhật ký lưu mảnh/nhà đã khám và thứ tự sự
kiện VI/EN. Tiền/xe vẫn tùy chọn, xe không vào nhà. Tri thức là của nhóm; chìa có người mang và phải tới đúng cửa, rơi khi chết/rời;
kẹp tóc/đèn có carrier và vẫn rơi khi chết/rời, snapshot sửa trạng thái như cũ.

## 5. Tài liệu trong game (journal)

Journal (J / nút NHẬT KÝ) lưu các mục đã mở cho cả nhóm, VI/EN trong `src/i18n.js`:

- **Túi vải ướt** — “Vé đò ngang, chuyến cuối, Rằm tháng Bảy 1998. Mảnh giấy:
  *Má ơi, con về chuyến đò cuối.* Một chiếc kẹp tóc bạc.”
- **Tiền rơi** — “Người ta kiêng nhặt tiền rơi đêm tháng Bảy. Không có điện thoại,
  không còn cách nào khác.”
- **Bến đò cũ** — “Cầu Sông Hàn thông xe năm 2000, đò ngang không còn chạy. Vậy mà
  nhà chờ vẫn ở đây, ướt như vừa có người ngồi.”
- **Sổ khách đò** — “Thu, 17 tuổi, bờ Tây. Chuyến cuối. Bên cạnh tên, ai đó viết:
  *chưa lên bờ.* Trang sau bị xé, chỉ còn địa chỉ nhà người giữ bến.”
- **Đèn hoa đăng** — “Đèn giấy cũ, bấc còn khô. Má Thu thả một chiếc mỗi năm.”
- **Am của má** — “Bát nhang nguội. Ảnh cô gái mặc áo dài trắng đã mờ.”
- **Gọi tên** — “Người ta kiêng gọi tên ai giữa đêm tháng Bảy. Lần này phải gọi.”
- **Kết** — “Đèn trôi ra giữa sông, về phía bờ Đông. Đèn đường bật sáng từng cột.”

Nếu bỏ lỡ một mục (người chết khi đang cầm đồ, client vào muộn), snapshot vẫn khôi
phục mọi mục đã mở; mục tiêu luôn nêu việc cần làm tiếp và ai đang cầm vật cần thiết.

## 6. Vật phẩm, tiền và phương tiện

| Vật | Loại | Ai giữ | Khi người giữ chết/thoát mạng |
|---|---|---|---|
| Tiền (đ) | Ví chung của nhóm | Host | Không mất |
| Chìa khóa đồng (từng nhà) | Vật nhiệm vụ | Người tìm ở bến / người tìm mảnh cuối | Rơi tại vị trí cuối; phải mang tới cửa nhà kế, ai cũng nhặt lại được |
| Kẹp tóc bạc | Vật nhiệm vụ | Người mở túi | Rơi tại vị trí cuối, ai cũng nhặt lại được |
| Đèn hoa đăng | Vật nhiệm vụ (chưa/đã châm) | Người lục được | Rơi tại vị trí cuối, giữ trạng thái châm |
| Sổ khách đò, vé đò | Tri thức chung | Journal | Không mất |
| Nước, lon nước máy bán | Dùng ngay | Người nhặt | — |
| Bản đồ giấy | Dùng ngay, hiệu lực cả nhóm 90 s | — | — |
| Xe đạp | Phương tiện | Người lái (host quyết) | Xe đỗ lại tại chỗ; ai cũng lên lại được |

Giá thuê 10.000 đ/xe là **giá cân bằng game**. Tổng tiền seeded ≥ 50.000 đ
(3 tờ cạnh máy = 20.000 đ, lắc máy 10.000 đ, một chỗ ở bến 10.000 đ, tiền lẻ rải rác),
trạm có 4 xe. Trả xe về trạm hoàn 5.000 đ cọc.

## 7. Kết thúc

- **Thắng (dawn):** thả đèn thành công. Feed và màn hình kết thuật lại: “Thu theo
  ánh đèn về bờ. Có điện lại.” Người còn sống thoát.
- **Thua:** cả nhóm bị bắt trước khi thả đèn — “Không ai thấy bình minh. Bến đò lại
  có thêm khách chờ chuyến cuối.”
- Không có kết thúc nhánh ở bản này. Gợi ý mở rộng: kết riêng nếu thả đèn mà chưa
  đặt kẹp tóc (graph hiện chặn), hoặc chọn không gọi tên.

## 8. Điểm nối với A (âm/hình/apparition)

`game.quest.stage` là chuỗi ở bảng mục 4; `game.quest.threat` từ 0 tới 6. Gợi ý nhịp
cho A, không bắt buộc: `arrive` yên tĩnh; `bike` apparition thưa ở xa; `search`
tiếng nước/gỗ ở bến; `shrine` bóng gần am; `call` âm nghi lễ hữu cơ (nhang, gió,
thì thầm tên); `release` chase dồn dập; `dawn` lặng và điện bật lại. Chi tiết API ở
[B_HANDOFF.md](B_HANDOFF.md).
