# Ánh sáng đêm và đèn pin — 09/10/2026

Branch `codex/lighting-characters` từ `origin/main` `3a77510`. Theo phản hồi chủ dự
án: map hơi sáng, đèn pin quá mờ, model người xấu. Không tải asset mới.

## Thay đổi

| Hạng mục | Trước | Sau | File |
|---|---|---|---|
| Exposure | 1,12 | 1,0 | `src/main.js` |
| Fog | `FogExp2(0x101624, 0.00054)` | `FogExp2(0x0d121c, 0.0016)` — ~12 % ở 200 m, ~33 % ở 350 m | `src/main.js` |
| Ambient | 0x8b9aba × 0,14 | 0x7d8cab × 0,09 | `src/main.js` |
| Hemisphere (trời đêm, ánh phẳng lên mặt tiền/nền) | 0x7586a7/0x29312d × 1,04 | 0x6b7c9e/0x232a27 × 0,52 | `src/sky.js` (1 dòng) |
| Lightmap đèn đường `uLMStrength` | 1,2 | 0,95 — vũng đèn vẫn là chỗ sáng nhất, công viên spawn bớt vàng phẳng | `src/world.js` |
| Nước sông | nền + lấp lánh | tối ~25 %, lấp lánh 0,6 → 0,45; phản chiếu LED rồng giữ nguyên | `src/world.js` |
| PostFX | — | grade đêm: giảm 20 % độ bão hòa, mở toe vùng tối (pow 0,94), sàn đen hơi lạnh; vignette 0,52 → 0,40 | `src/postfx.js` |
| Đèn pin người chơi | SpotLight 24, tầm 26 m, nửa góc 28,6°, penumbra 0,55, decay 1,4 | **46, tầm 52 m, nửa góc 34,4°, penumbra 0,30, decay 1,0**, ngắm cao hơn (−0,15 → −0,10) | `src/game.js` (chỉ hằng số) |
| Đèn pin người khác (high/medium, pool 3) | 30 (xe 22), 20 m, 28,6°, penumbra 0,6, decay 1,4 | **42 (xe 34), 46 m, 31,5°, penumbra 0,32, decay 1,0** | `src/game.js` (chỉ hằng số) |
| Chùm sáng nhìn thấy (mesh) | dài 6 m, bán kính 0,85, mạnh 0,16, mờ dần 16–36 m | dài 11 m, lõi 1,9 m, mạnh 0,22 (xe 0,17), mờ dần 26–70 m; lens glow to hơn | `src/characters.js` |

`decay 1` cho tầm xa mà không làm cháy vật ở 3 m (bản thử 85/decay 1,15 làm trắng
toàn bộ am thờ — đã bỏ). Low quality vẫn **không có SpotLight cho người khác**
(giữ chi phí shader trên máy yếu), chỉ có chùm mesh mạnh hơn.

## Luật ma — cần bên F quyết định

`MONSTER.visionFlashBonus = 10` trong `src/config.js` **không đổi**: ma vẫn thấy
người bật đèn xa thêm 10 m (18 → 28 m). Đèn bây giờ chiếu tới ~40–50 m nên người
chơi sẽ thấy xa hơn tầm ma phát hiện mình. Nếu muốn giữ cân bằng “đèn mạnh = lộ
hơn”, bên F tự đổi `visionFlashBonus` (gợi ý thử 14–18); PR này không chạm luật đó.

## Kiểm chứng

`tools/verify-visual-lighting.mjs` (Playwright + Sharp, Vite DEV):

```bash
LIGHT_PHASE=before DANANG_URL=http://127.0.0.1:5183 node tools/verify-visual-lighting.mjs
LIGHT_PHASE=after DANANG_URL=http://127.0.0.1:5183 node tools/verify-visual-lighting.mjs
```

Seed 48271, `elapsed=12`, 1280×720, high/low; 5 camera cố định (phố, sông, kiệt,
spawn theo `bestSpawnYaw`, am thờ đầu tiên) × đèn tắt/bật; một người chơi thứ hai
bật đèn đi trước 3 m qua chính `Game.updateRemoteViews`; dàn 8 ngoại hình. Cường độ
đèn đọc từ `Game.update` thật, không hard-code. Ảnh/JSON trong `raw/verification/
lighting-{before,after}/` (ignored); bảng so sánh chọn lọc trong `docs/lighting/`.

| Chất lượng | Góc | Đèn | Luma TB trước→sau | Luma giữa khung trước→sau | % pixel đen (<8) trước→sau |
|---|---|---|---|---|---|
| high | street | tắt | 7.2 → 6.3 | 14.2 → 12.8 | 67.8 → 82.0 |
| high | street | bật | 7.2 → 7.9 | 14.6 → 18.4 | 67.7 → 72.7 |
| high | river | tắt | 22.2 → 19.7 | 35.4 → 32.0 | 24.8 → 23.9 |
| high | river | bật | 22.2 → 19.7 | 35.4 → 32.0 | 24.8 → 23.9 |
| high | alley | tắt | 13.4 → 12.0 | 13.9 → 12.4 | 52.6 → 58.6 |
| high | alley | bật | 13.6 → 14.5 | 15.0 → 20.9 | 51.7 → 48.1 |
| high | spawn | tắt | 29.5 → 25.8 | 32.6 → 27.9 | 27.7 → 30.6 |
| high | spawn | bật | 29.7 → 27.9 | 34.0 → 36.0 | 27.6 → 29.1 |
| high | shrine | tắt | 9.2 → 4.2 | 11.6 → 5.4 | 40.8 → 90.0 |
| high | shrine | bật | 23.1 → 57.0 | 84.8 → 156.1 | 34.0 → 29.1 |
| low | street | tắt | 7.0 → 6.2 | 13.1 → 11.8 | 67.7 → 83.7 |
| low | street | bật | 7.1 → 7.8 | 13.5 → 17.3 | 67.6 → 74.5 |
| low | river | tắt | 22.3 → 19.8 | 35.5 → 32.0 | 24.7 → 24.4 |
| low | river | bật | 22.3 → 19.8 | 35.5 → 32.0 | 24.7 → 24.4 |
| low | alley | tắt | 11.5 → 10.0 | 13.3 → 11.8 | 56.2 → 66.6 |
| low | alley | bật | 11.7 → 12.5 | 14.2 → 20.2 | 55.6 → 56.0 |
| low | spawn | tắt | 24.2 → 20.8 | 29.4 → 24.5 | 28.3 → 31.8 |
| low | spawn | bật | 24.5 → 23.2 | 30.8 → 33.2 | 28.3 → 30.3 |
| low | shrine | tắt | 9.3 → 4.2 | 11.6 → 5.5 | 40.2 → 94.1 |
| low | shrine | bật | 22.8 → 47.5 | 83.3 → 139.3 | 33.5 → 58.3 |

Đọc bảng: luma TB giảm ở cảnh đèn tắt (tối hơn), luma giữa khung tăng mạnh khi bật
đèn (đèn có giá trị). % pixel đen tăng ở phố/am thờ khi đèn tắt là chủ ý — đường
đọc bằng vũng đèn đường, vạch kẻ và bóng mặt tiền; xem ảnh, không chỉ số.

Regression khác:

- `npx vite build` pass (JS 1.096 kB / gzip 309 kB, không đổi đáng kể).
- `tools/verify-visual-dragon.mjs` pass (high/low, đèn bật/tắt): mặt cầu không phát
  LED, rồng vẫn đổi màu.
- `tools/verify-visual-lifecycle.mjs` **fail cả trên `origin/main` chưa sửa**:
  geometry vòng 1 = 603, vòng 2–3 = 436 (texture 59 → 49). Số giảm, không rò; ngưỡng
  ±3 của test giả định vòng 1 bằng các vòng sau. Không do PR này; để bên sở hữu test.

## Ảnh

Bảng trước/sau (JPEG nén từ PNG gốc): [high tắt](lighting/compare-high-torch-off.jpg),
[high bật](lighting/compare-high-torch-on.jpg), [low tắt](lighting/compare-low-torch-off.jpg),
[low bật](lighting/compare-low-torch-on.jpg), [đèn người khác](lighting/compare-remote-torch.jpg)
(trên: high, dưới: low), [8 ngoại hình](lighting/compare-lineup.jpg).

Am thờ trong kiệt không đèn (góc `shrine`, đèn tắt) gần như chỉ còn ánh nến — chủ
ý để đèn pin có giá trị. Nếu chủ dự án thấy quá tối, núm chỉnh duy nhất là cường độ
hemisphere trong `src/sky.js` (0,52 → 0,6).

## Giới hạn

Headless Chromium, mô phỏng đứng yên; chưa xem trên màn hình/điện thoại thật,
chưa đo FPS GPU. Grade/độ sáng phụ thuộc màn hình — cần chủ dự án xem trên máy
mình. Chưa chơi một ván co-op hai máy thật với đèn mới.
