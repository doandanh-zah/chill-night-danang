# Handoff C4, C5, C6 cho Codex

Ngày 10/11/2026. Cả ba stream kiểm trên checkpoint `d554c53d7d8067fc8e85d1569ea400967f9f1a10` của `codex/miquang-v2-integration`. Tin nhắn ban đầu ghi `b66747c`, nhưng nhánh đã tiến sau khi chuyển sang SSD nên Claude dùng commit mới nhất lúc bắt đầu.

Toàn bộ kết quả dưới đây là CPU hoặc DOM. Claude không chạy Game thật, GPU, âm thanh nghe bằng tai hay thiết bị thật. Đây không phải xác nhận game đã hoàn tất.

## PR và SHA

| Stream | PR | Head đã kiểm | Trạng thái |
|---|---|---|---|
| C4, QA capture và reconnect | [#69](https://github.com/doandanh-zah/chill-night-danang/pull/69) | `d810214` | Mở; commit handoff này nằm sau head đã kiểm và chỉ thêm tài liệu |
| C5, vòng kinh tế, nấu, cúng | [#70](https://github.com/doandanh-zah/chill-night-danang/pull/70) | `fa48fe5` | Mở |
| C6, hướng dẫn tiếng Việt | [#64](https://github.com/doandanh-zah/chill-night-danang/pull/64) | `9f61744` | Đã merge vào nhánh tích hợp, merge commit `b774a41` |

Thử merge `git merge-tree` của cả ba nhánh lên `972ed1f` không có xung đột. Thử này không chạy build hay test trên kết quả merge.

## File thay đổi

- **C4:** chỉ `tools/claude-v2-qa/**` và `docs/miquang-v2/claude-v2-qa/**`. Không đổi runtime.
- **C5:** chỉ `tools/claude-v2-loop/**` và `docs/miquang-v2/claude-v2-loop/**`. Không có commit sửa runtime vì không tìm thấy lỗi logic cụ thể trong economy hoặc ritual.
- **C6:** `src/miquang/gameplay/text.js`, `src/miquang/gameplay/ui.js`, một khối cuối `src/style.css` với selector `#objective.mq-guide`, `tools/claude-v2-guidance/**`, `docs/miquang-v2/claude-v2-guidance/**`.

## Lệnh kiểm tra và kết quả

Coordinator đã chạy lại các lệnh này trên đúng head trong bảng, trừ các dòng ghi khác.

```bash
# C4, trong worktree nhánh C4 đã có node_modules
node --import ./tools/claude-v2-qa/lib/register.mjs --test --test-force-exit tools/claude-v2-qa/*.test.mjs
```
54/54 pass, mức CPU module. Mức OfflineAudio, render riêng và Game thật của C4 đều là 0, pending. Audio trong các test này dùng context giả. 3 trong 54 test là test chính sách của script browser, không phải bằng chứng browser.

```bash
# C5
node --test --test-concurrency=1 tools/claude-v2-loop/loop.test.mjs
```
36/36 pass, khoảng 2 phút. Đây là mô phỏng reducer CPU, không phải đã chơi thắng trên browser. `measure.mjs` và fuzz do C5 tự chạy, 5 round 4.000 bước không có lỗi invariant.

```bash
# C6
node --test tools/claude-v2-guidance/selector.test.mjs
node --test --test-force-exit tools/miquang-gameplay.test.mjs
```
35/35 và 14/14 pass. C6 tự chạy thêm và báo pass: DOM fixture 18 tổ hợp trạng thái và viewport, `tools/miquang-ritual-logic.test.mjs` 10/10, `tools/miquang-catalog-injection.test.mjs` 2/2, `tools/miquang-gameplay-ui.mjs` 3/3 viewport, `vite build`.

## Hướng dẫn tích hợp

1. C6 đã vào nhánh tích hợp. Không cần thêm binding: `selectGuidance()` lấy state từ những gì `ui.js` đã có.
2. #69 và #70 chỉ thêm tool và tài liệu, merge lúc nào cũng được và không ảnh hưởng bản build.
3. Chạy lại bộ C4 sau mỗi thay đổi ở `net.js`, `main.js`, `game.js` hoặc `network/**`. Bộ này thay PeerJS, DOM, renderer, voice và audio output bằng bản giả, và dùng `src/main.js`, Net, NetworkSession, GameAuthority, MonsterAI thật.
4. Chạy lại bộ C5 sau mỗi thay đổi ở economy, ritual, catalog hoặc anchors.
5. Script browser của C4 đã chuẩn bị nhưng chưa chạy, xem `C4-BROWSER-PLAN.md`. Nó cần một GPU slot đúng SHA và fixture S03 relay-ready với `TURN_TTL_SECONDS=120`, hiện chưa có.

## Việc cần Codex xử lý

Lỗi đã tái hiện ở mức CPU module, chi tiết expected, actual và repro trong `C4-REPORT.md`:

| ID | Mức | Vị trí | Vấn đề |
|---|---|---|---|
| F1 | Medium | `src/net.js:82`, `src/web-demo/network/session.js:78` | Service mạng khởi động lại làm mọi client về màn hình title với `session-expired`, kể cả khi link còn khỏe |
| F2 | Medium | `src/main.js:569` | Guest resume sau khi host bấm Again không nhận terminal state hay lobby, kẹt trong round chết với số mạng cũ |
| F3 | Low | `src/main.js:436` | Capture xảy ra đúng lúc rotation bị prime im lặng, không có mặt hoặc cue; mặt đang hiện bị cắt |
| F5 | Low | `src/net.js:134-135` | Lỗi service tạm thời bị báo `unauthorized`, tốn một lần resume |
| F4 | Info | `src/miquang/audio/index.js:66` | `start()` sau `stop()` xóa ID đã dedupe; hiện chưa đi tới được |

**Lỗi guest rời ván khoảng 9 phút:** tái hiện được trên main và net của `2fb6609`, với cả heartbeat của guest lẫn `_ice` rotation của host. `3aacaee` đóng được đường này, và ở checkpoint các kịch bản rotation đều giữ nguyên Game. NetworkSession thật với TTL 600 giây làm mới ICE lần đầu ở giây 540 theo đồng hồ giả, khớp với mốc 541,26 giây nhưng không chứng minh được. Vẫn chưa biết bên nào khởi phát rotation trong lần ghi nhận. Lần thoát đó và mọi đường thoát còn lại đều về màn hình title, không phải sảnh.

Quan sát của C5, không chặn việc chơi, chi tiết trong `C5-REPORT.md`:

| ID | Mức | Vị trí | Vấn đề |
|---|---|---|---|
| C5-F1 | Low | `src/miquang/economy/index.js:45` | Đồ rơi luôn về `cash-0-0`; từ `cash-1-0` phải đi 1.279,9 m, khoảng 427 giây |
| C5-F2 | Low | `src/miquang/gameplay/adapters.js:5` | Quầy `cookware-*` và `fuel-*` bán y hệt nhau, không khớp biển hiệu |
| C5-F3 | Low | `src/miquang/economy/index.js:226` | Chỉ đặt được đồ ở điểm tiền, muốn trao đồ phải gặp nhau ở đó |
| C5-F4 | Info | `src/miquang/economy/inventory.js:42-43` | 7 nguyên liệu với 6 ô buộc solo đi ít nhất 2 lượt |
| C5-F5 | Low | `src/miquang/city/economy-view.js:4` | Điểm hồi phục có thể giữ hơn 8 loại đồ nhưng chỉ vẽ tối đa 8; mới đọc code, cần kiểm trong Game |

Thời gian mô phỏng, đi bộ 3,0 m/s, không có ma: solo 1.441,4 giây, 2 người 1.282,8 giây, 4 người 773,2 giây, 8 người 450,2 giây. Chi phí công thức cố định 115.000 với củi, 116.000 với than. 6 đề xuất cân bằng nằm trong báo cáo C5, chưa thay đổi code.

C6 thấy một lỗi có sẵn: ở màn hình cảm ứng, nút MIC và II đè lên dòng "Bàn thờ" của `#mq-progress` (xem `guide-844x390-sell.png`). Nằm ngoài phạm vi file của C6.

## Chưa kiểm được

- Thẻ hướng dẫn trên scene WebGL thật, việc ẩn đi trong capture thật gồm capture cuối của guest, độ tương phản trên phố có ánh sáng. Ảnh là fixture DOM, WebGL tắt.
- Mặt jumpscare, sting và nhạc kinh dị như âm thanh thật. Chuyển động cứng của ma: C4 không kiểm.
- Rotation TURN thật trong Game, gồm một lượt 540 giây theo giờ thật, và hành vi close thật của PeerJS.
- Tương tác với ma trong vòng chơi thật, độ trễ mạng, host migration, thời gian chơi của người thật.
- Điện thoại thật, nhiều thiết bị khác Wi-Fi, microphone người thật.

**Cần Codex quyết định:** `fdf6399` có thêm case resume cảm ứng data-link sau checkpoint này. Chọn case đó, lượt rotation tự nhiên của C4, hay cả hai để cấp GPU slot.
