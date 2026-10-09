# Tích hợp F → E → D → C — 09/10/2026

Base được kiểm tra: `origin/main@3a77510`. Không merge/push `main`, không deploy.
PR: [F #6](https://github.com/doandanh-zah/chill-night-danang/pull/6) →
[E #5](https://github.com/doandanh-zah/chill-night-danang/pull/5) →
[D #4](https://github.com/doandanh-zah/chill-night-danang/pull/4) →
[C #7](https://github.com/doandanh-zah/chill-night-danang/pull/7).

## Bản chuẩn bị review

- F được bổ sung patch spawn vào **cả** LocalPlayer và remote placeholders.
  Bốn vị trí cũ/solo giữ nguyên, người 5–8 dùng đường chéo; F không còn dependency
  spawn chờ E. PR E đã merge F, không rebase/force push.
- E dùng schema chung `gameplay-4-party-interiors` và `difficultyFactor` export F.
  Budget 1…8 người = 3/4/4/5/5/6/6/6; quorum tối đa 4 dây. Đèn pin giữ cường độ
  46 cùng các hằng khoảng chiếu/góc/remote torch của D.
- E giữ nhà nhiệm vụ là footprint **OSM thật**; infill C vẫn là vật cản.
  Spatial index tránh quét ~35k nhà trên mỗi ô. C đã đọc `level.interiors` để
  chừa cửa; shell tương thích của E vẫn lọc facade của đúng selected footprints.
- C merge D vào branch để giải quyết `HANDOFF.md` ngay trên PR C, giữ cả bàn giao
  map và ánh sáng. Như vậy khi merge main theo thứ tự trên không cần bỏ tài liệu.
- Bản thử cũ được giữ ở `codex/integration-trial-preserved`, worktree
  `/private/tmp/claude-501/integrate`. Vòng kiểm chứng mới ở
  `/private/tmp/backrooms-integration-20261009`.

## Snapshot đã xác nhận

Sau khi cập nhật các PR, đã dựng lại từ main theo đúng F → E → D → C, **không
có xung đột**. Branch local `codex/release-four-pr-review`, commit `32fd554` tại
`/private/tmp/backrooms-final-integration-20261009`; build lại PASS.
104 file đầu vào ứng dụng/assets khớp SHA-256 với bản đã chạy toàn bộ test.
Heads phần triển khai: F `435e3f0`, E `cc59d6e`, D `1d0f115`, C `96ad96c`.
Commit bổ sung handoff sau đó chỉ thay tài liệu, không đổi nguồn ứng dụng.

## Kiểm chứng bản gộp

Chromium 1234 / Playwright, Vite dev cổng 5197 và preview build cổng 5198.
Báo cáo máy đọc được: [INTEGRATION_VERIFICATION.json](INTEGRATION_VERIFICATION.json).
Ảnh/report thô local nằm ở `raw/verification/` của worktree thử gộp.

| Kiểm tra | Kết quả cuối |
|---|---|
| `npm run build` | PASS, không warning |
| `verify-map` | PASS 3 seeds, deterministic/reachability/collision, tủ nhà sau unlock |
| `verify-quest-logic` | PASS 5 seeds; key ownership/drop/recover, replay/snapshot, 8 budgets, 8 người/4 dây |
| `verify-party-scaling` | PASS 98 tốc độ + 100 nhìn/nghe solo baseline; scaling 1…8; 8 spawn × 5 seeds |
| `verify-browser` high + low | PASS full round → dawn, 0 teleport, replay, map/audio/pickup |
| `verify-multiplayer` | PASS PeerJS 2 contexts, state và old map rejection |
| `verify-gameplay-solo` | PASS seed 42, 3 nhà; 4.672 m xe + 372 m đi bộ; 989,7 s (~16,5 phút); 0 teleport/error; touch 844×390 |
| `verify-gameplay-coop` | PASS 3 contexts, 2 nhà × 4 mảnh, đồng thời 3 dây/release reset, snapshot repair/death/disconnect/schema gate |
| `verify-gameplay-ghost` | PASS host AI/client/apparition, sample snap lag 0,08 m |
| `verify-party-peerjs` round 8 | PASS 28 voice pairs, người 9 bị từ chối, 8 spawn riêng, 7 spectator targets/wrap, budget 6/quorum 4, host authority/death/disconnect; 0 error |
| `verify-visual-infill` | PASS 30.663 lô procedural, kiểm không lấn OSM/đường/nước/công viên/lô khác |
| `verify-visual-landmarks` | PASS high + low, skyline/ramp/cửa interiors |
| `verify-visual-lighting` | PASS high + low, flashlight off/on/remote/8 ngoại hình |
| `verify-built` | PASS production bundle, map baked, route HUD, không dev hook, lỗi tải map hiển thị |
| `verify-horror-apparitions`, `verify-horror-audio`, `verify-horror-jumpscare` | PASS |
| `verify-visual-lifecycle` | PASS 3 replay; residual GPU 25 geometry/18 texture không tăng |
| `verify-gameplay-live-smoke` | PASS ma hoạt động: đi/thuê xe/tới bến, bị bắt tự nhiên lúc 144,4 s; 0 teleport, không freeze AI |

Test map cũ giả định đúng 50 hide không còn hợp lệ khi thêm tủ trong nhà; test mới
vẫn giữ đúng 50 hide ngoài phố và kiểm thêm từng tủ nhà sau mở cửa. Gate schema
trong harness đọc assignment version, không hard-code chuỗi cũ. Replay trước
đây báo fail khi tài nguyên **giảm** sau vòng đầu (766→532 geometry, 69→58 texture);
kiểm mới giữ ngưỡng tăng ≤3 và đo thêm baseline ngay sau dispose (25/18 giữ nguyên).

## Giới hạn / bước release

- Các vòng route đầy đủ đóng băng ma; không chứng minh thời lượng/fear/cân bằng
  15–25 phút cho mọi seed. Active-AI smoke chỉ là một chặng tự động tới bến.
  Cần người thật chơi 1/2/4/8 người, điện thoại thật, nhiều máy/NAT/TURN và voice thật.
- F test dùng fake microphone, bỏ render 3D liên tục/precompile trong harness;
  không coi kết quả là FPS hay trải nghiệm audio người thật. Co-op có teleport setup,
  solo route không teleport. Các số frame timing headless không phải FPS GPU thiết bị.
- Chưa tải model người mới; proposal/licence của D vẫn chờ quyết định riêng.
- Chỉ sau khi chủ dự án duyệt bản này mới merge F → E → D → C vào main.
  Mỗi lần merge kích hoạt production deployment theo mô hình Git/Vercel hiện tại.
