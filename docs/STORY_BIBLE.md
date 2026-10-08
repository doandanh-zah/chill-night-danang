# Story bible & quest graph — “Chuyến đò cuối”

Phiên bản truyện: **gameplay-1** (08/10/2026). Toàn bộ nhân vật, sự kiện, bến đò và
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
| Nhóm người chơi (1–4) | Bạn bè làm ca đêm ở một quán ven sông | Không có tên cố định; dùng tên người chơi. Điện thoại tắt cùng lúc nên không thể trả tiền bằng QR/gọi xe |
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

## 4. Ba hồi và quest graph

```
            ┌────────── HỒI 1: LẠC ──────────┐
 [arrive] ──(mở túi vải)──▶ [bike] ─(một người tới bến đò cũ)─▶
                             │  ├ nhặt tiền rơi quanh máy bán nước (tùy chọn)
                             │  ├ lắc máy bán nước: +tiền, +lon nước, ồn (tùy chọn)
                             │  └ bỏ 10.000 đ vào hộp tiền, lấy xe đạp (tùy chọn)
            ┌────────── HỒI 2: TÌM ──────────┐
 [search] ── lục 3 chỗ: thùng gỗ · thuyền thúng úp · tủ người giữ bến
             cần ĐỦ: sổ khách đò (tri thức chung) + đèn hoa đăng (vật mang theo)
             chỗ thứ ba có tiền (seeded) ──▶
 [shrine] ── quay về bờ Tây, tìm am của má Thu;
             người giữ kẹp tóc đặt kẹp lên am ──▶
            ┌────────── HỒI 3: VỀ ──────────┐
 [call]  ── người cầm đèn hoa đăng giữ E 4 s: thắp nhang, châm đèn, gọi tên Thu
             → nhang cháy, Thu nghe tên mình và SĂN cả nhóm ──▶
 [release] ─ mang đèn đang cháy ra mép nước bờ Tây, giữ E 2 s thả đèn ──▶
 [dawn]  ── Thu theo ánh đèn trôi về; có điện lại, Cầu Rồng sáng và phun lửa;
             mọi người còn sống được về nhà (thắng). Ai đã bị bắt thì ở lại.
```

| Stage (`game.quest.stage`) | Mục tiêu hiển thị | Hành động | Điều kiện qua | Hệ quả câu chuyện / thế giới |
|---|---|---|---|---|
| `arrive` | Kiểm tra chiếc túi vải ướt trên vỉa hè | Giữ E 1,2 s mở túi | Một người mở túi | Journal: vé đò 1998, mảnh giấy “Má ơi, con về chuyến đò cuối”. Người mở cầm **kẹp tóc** |
| `bike` | Đến bến đò cũ bờ Đông; nên thuê xe | Nhặt tiền, lắc máy, trả tiền thuê, lên/xuống xe | Một người sống tới cách bến ≤ 10 m | Journal: bến đò lẽ ra đã biến mất từ năm 2000 |
| `search` | Lục tìm quanh nhà chờ đò | Giữ E 2 s/chỗ, mỗi lần ồn | Đã có cả sổ và đèn | Journal: tên đầy đủ, “chưa lên bờ”, am của má ở bờ Tây; hiện vị trí am |
| `shrine` | Đặt kẹp tóc lên am của má Thu | Người cầm kẹp tóc nhấn E | Kẹp tóc đã đặt | Journal: má thắp nhang mỗi Rằm; cần người gọi tên |
| `call` | Người cầm đèn thắp nhang và gọi tên Thu | Giữ E 4 s (người cầm đèn) | Hoàn tất | Nhang sáng (`world.collectFuse(0)`), đèn được châm, chế độ săn (`power`) |
| `release` | Mang đèn ra mép sông và thả | Giữ E 2 s tại điểm thả | Hoàn tất | `world.setPower(true)`: có điện lại/Rồng phun lửa; người còn sống thoát |
| `dawn` | — | — | — | Màn kết |

**Vì sao cần xe:** bến đò ở bờ Đông, chỉ qua được bằng Cầu Rồng; đường đi bộ một
chiều khoảng 650–900 m tùy seed, rồi phải quay về bờ Tây. Xe nhanh hơn nhưng ồn,
đèn xe giúp cô thấy bạn, và khi đuổi người đi xe cô lướt nhanh hơn (6,3 m/s) — chỉ
đạp gắng sức (Shift, tốn thể lực) mới bỏ xa được. Xe không bắt buộc: đi bộ vẫn hoàn
thành được để tránh kẹt khi hết tiền/mất xe.

**Bản đồ chỉ dẫn điều đã biết:** trước khi mở túi chỉ chỉ túi; sau khi mở túi chỉ
máy bán nước/trạm xe/bến đò; am chỉ hiện sau khi đọc sổ; điểm thả đèn chỉ hiện sau
nghi lễ. Mảnh bản đồ du lịch giấy đánh dấu chỗ trốn trong 150 m trong 90 s, không lộ
vị trí vật phẩm hay bí mật truyện.

## 5. Tài liệu trong game (journal)

Journal (J / nút NHẬT KÝ) lưu các mục đã mở cho cả nhóm, VI/EN trong `src/i18n.js`:

- **Túi vải ướt** — “Vé đò ngang, chuyến cuối, Rằm tháng Bảy 1998. Mảnh giấy:
  *Má ơi, con về chuyến đò cuối.* Một chiếc kẹp tóc bạc.”
- **Tiền rơi** — “Người ta kiêng nhặt tiền rơi đêm tháng Bảy. Không có điện thoại,
  không còn cách nào khác.”
- **Bến đò cũ** — “Cầu Sông Hàn thông xe năm 2000, đò ngang không còn chạy. Vậy mà
  nhà chờ vẫn ở đây, ướt như vừa có người ngồi.”
- **Sổ khách đò** — “Thu, 17 tuổi, bờ Tây. Chuyến cuối. Bên cạnh tên, ai đó viết:
  *chưa lên bờ.* Trang sau có địa chỉ am thờ của má cô.”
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
