# HANDOFF — Chill Night Danang

## Hoàn thiện đường và dãy nhà theo viền lô — 11/10/2026

Đường/vỉa hè ghép thành đa giác liên tục, bó vỉa có mặt đứng và ôm giao lộ.
Nhà OSM được cắt theo khoảng lùi 3,25 m; bổ sung 6.636 nhà liền kề dọc viền
308 khối đất, giữ lối đi/công viên/đất công cộng/ven sông. Render, collision,
LOS và đặt đồ cùng dùng footprint; tường chung hỗ trợ khác chiều cao/cạnh chia
nhỏ. Layout dẫn xuất ODbL `danang-streets.json` được bake offline, hash
`f6ad839a3605…`; `MAP_VERSION` mới chặn peer layout cũ.

Build, kiểm tra hình học, map 3 seed/quest 5 seed, visual High/Low và route
scripted seed 48271 (384 m đi + 2.235 m xe, ma đóng băng, không teleport) đã qua.
Lượt desktop/touch chuẩn cũng qua (561 m đi + 2.339 m xe, touch chạy/phanh/nhật ký).
Driver test thêm waypoint qua hết dốc Đông trước khi rẽ về bến; không đổi
physics/AI. Nhà bổ sung là procedural, không phải địa chỉ đo đạc. Mật độ tăng;
chưa đo FPS/nhiệt điện thoại thật. Xem [chi tiết và bằng chứng](docs/STREETS_BUILDINGS_2026-10-11.md).

## Opening và giấc mơ — Phase 0–2 hoàn tất, 10/10/2026

`gameplay-5-dream`: opening 3D 54 giây, spawn trước nhà số 17, túi ở mép sông
mới gây blackout; quay lại cửa khóa rồi tìm bến/am. Mỗi người mang 10.000đ;
3 máy nước, 3 trạm/12 xe. Hai kết 20 giây: sáng với kẹp tóc ướt / tỉnh 02:17
rồi ngủ tiếp. Version mới thay cho `gameplay-3` ở ghi chép lịch sử bên dưới.

Chi tiết và bằng chứng: [Phase 0–1](docs/OPENING_PHASE_0_1.md),
[Phase 2](docs/DREAM_GAMEPLAY_PHASE_2.md), [truyện hiện hành](docs/STORY_BIBLE.md).
Build, quest 5 seed/map 3 seed, opening/replay/ready PeerJS, route solo/touch,
3-context co-op/snapshot/death/disconnect, hai kết đã kiểm local. Route solo có
AI đóng băng; co-op/ending có fixture được ghi rõ. Chưa test người chơi thật,
điện thoại thật hay voice qua hai máy; chưa deploy. Browser dùng snapshot source
ignored port 5181 để tránh HMR từ phiên map sửa cùng checkout.

## Công viên ven sông bờ Tây, phố đi bộ Bạch Đằng, giao lộ đầu cầu — 10/10/2026

`src/street-space.js` lập chỉ mục lòng đường (OSM + dốc Cầu Rồng). Bó vỉa, vạch
kẻ, lát vỉa hè dừng ở lòng đường khác/miệng cầu thay vì chạy ngang giao lộ;
footway qua miệng cầu thành vạch qua đường. Đèn/cây không còn đứng trong lòng
đường (2.263 → ~2.020 đèn). Dải giữa đường ven sông và sông Hàn (Bạch Đằng,
2 Tháng 9, phố đi bộ) thành công viên: cỏ, lối đi OSM, lối lát dọc lan can,
cọ/cây tán, ghế đá, đèn thấp (`addRiversidePark` trong level.js, mô hình ở
`src/park-props.js`). Bạch Đằng nối dài (`way/641397122`…) lát gạch như phố đi
bộ, không vạch làn, cọc chặn + biển "Phố đi bộ Bạch Đằng" ở đầu phía cầu Rồng,
ki-ốt đóng cửa và xe hàng rong. OSM không có polygon công viên cho dải này;
ranh giới suy ra từ đường và bờ sông, vị trí cây/ghế là bố trí, không đo thực địa.
Kiểm: verify-map (trừ 2 assert túi đồ/bản đồ gần spawn đang đổi theo opening)
+ kiểm tra đồ công viên không nằm trong lòng đường; build pass; ảnh High/Low.

## Sửa phản hồi playtest: voice, giật, nhà/đường, nhiệt — 10/10/2026

Làm trên `codex/party-scaling` cùng WIP 8 người và phần ánh sáng/M Landmark bên dưới; gộp vào `main` trong một PR.
`GAMEPLAY_VERSION` → `gameplay-3` vì layout/collision và gói `st`/`snap` đổi.

- **Voice:** bỏ âm thanh theo khoảng cách/HRTF/lọc tường và không qua compressor
  tổng; mỗi luồng phát thẳng qua `<audio>` (`src/voice.js`), âm lượng theo Settings.
  Trần Opus 24 → 40 kbps. Người chết vẫn nói/nghe với cả nhóm khi xem.
- **Đồng đội giật:** `src/interp.js` phát lại vị trí theo đồng hồ người gửi
  (`ts` trong `st` và từng dòng `snap.p`), trễ tự thích nghi ~80–150 ms; áp cho
  người chơi, yaw xe và ma ở client. Đo 2 context: lệch 0,7 cm RMS (cũ 3,7 cm).
- **Nhà/đường:** `src/building-fit.js` đẩy mặt tiền OSM ra khỏi lòng đường + 0,6 m
  (trong vùng chơi 64/383 nhà từng lấn tới 3 m; còn 0). Va chạm và tầm nhìn dùng
  đúng đa giác nhà (`Level.indexSolids/pushOutOfSolids/solidAt`), lưới 4 m chỉ
  còn để tìm đường (`openCellAt` cho người đứng sát tường). Xe máy đỗ là hộp xoay.
  Cửa sổ/biển/gờ có polygonOffset; tường chung giữa 2 nhà bị bỏ (hết nhấp nháy).
- **Cầu Rồng:** mặt cầu phía Đông cao ~7 m trên phố ven sông; trước đây đi ngang
  là bị nhấc lên/rơi xuống. Hai bên phần cầu cao > 0,45 m giờ là lan can/kè, đất
  dưới gầm được rào (có vẽ hàng rào), tim cầu là đa giác chính xác. Camera có
  độ cao làm mượt (`LocalPlayer.settle`).
- **Xe đạp:** chạm nhẹ cột/tường chỉ giảm tốc và trượt theo; "đâm" chỉ khi gần
  như đâm thẳng ở tốc độ cao (trước đây sượt nhẹ cũng dừng hẳn + rung).
- **Nhiệt/lag:** giới hạn 30/60 FPS (Settings; mặc định điện thoại 30), độ phân
  giải động theo thời gian khung, High dùng MSAA 4× ở pixel ratio ≤1,5 thay vì 2,
  bỏ OutputPass (tone map trong VHS), Low dùng Lambert + panner equal-power, đèn/
  xe máy/cây instanced theo ô 160 m có cắt xa (~946k → ~431k tam giác ở spawn),
  HUD DOM 20 Hz, mô phỏng tách 2 bước khi khung > 50 ms thay vì chạy chậm.
- **Đồ hoạ High:** lightmap lọc B-spline (vũng sáng mềm), 7 đèn point thật, nhám
  mặt đường, anisotropy 16, nhiễu VHS mịn hơn, chân tường tối, gờ tầng, tường mái.

Kiểm chứng local (Chromium headless, 1 máy): verify:map 3 seed, quest-logic,
party-scaling, solo đầy đủ (đi + ~2 km xe, touch 844×390) 4/4 lần sau sửa cuối,
co-op 3 context, party 8 context + voice giả lập đạt 1 lượt trọn vẹn (các lượt
khác dừng ở bước kết nối PeerJS công cộng/click khi 9 trình duyệt chạy cùng lúc),
build pass. Chưa đo nhiệt/FPS trên điện thoại thật, chưa nghe voice trên 2 máy thật.
Test đã chỉnh theo hành vi mới: driver đo tiến độ theo quãng đường, coop đổi cách
giả lập bản cũ, party mong đợi 40 kbps/`r.el`, lobby list có `min-height`.

## Ánh sáng Cầu Rồng và M Landmark — 10/10/2026

Cầu Rồng giữ sơn vàng, LED nhẹ vàng → xanh lá → xanh biển (giữ 12 giây,
chuyển 3 giây); shader chỉ cho phần trên mặt đường phát sáng. M Landmark
(`Courtyard Danang Han River`, OSM `way/754677605`) có LED đỏ dọc thân, sao vàng
lớn duy nhất ở chính giữa mặt chính rộng hướng về cầu Sông Hàn (tâm cao 75 m
trên tòa 150 m); các mặt khác chỉ đỏ.
Viền mái trắng và mặt cờ tự sáng để không lệ thuộc hướng đèn. Đầu rồng được
dựng lại bằng các lớp thép vàng: đường viền từng tấm bám ảnh minh họa mặt
ngang cuối cùng, chiều sâu và năm tấm hàm bám ảnh thật từ dưới. Có bờm cuộn,
má răng cưa, mắt tim trong vành tròn, năm lỗ má và hốc miệng; điểm phun lửa
gắn vào miệng mới. Sau playtest mới nhất, thu đầu còn 72% (19,430 × 9,844 × 7,018 m), giữ
tâm ngang để cân với thân. Theo phản hồi mới nhất, hạ đầu/đuôi khoảng 3,026 m so với bản nâng đầu tiên:
đầu nâng 9,927 m và đuôi tối đa 4,023 m so với bản thu nhỏ; tâm đầu/đỉnh đuôi
ở 50% độ vồng cung thân so với mặt đường. Đầu nhô ra trước 10 m để cổ Bézier
nghiêng thoải liên tục như ảnh mới, không cuộn thành móc. Hai hàng cổ có
chân riêng lệch 2,6 m, giữ tiết diện tròn bán kính 0,5 m đến bệ để hết xẹp gốc.
Đuôi ngả/bo mềm.
Sửa position GLB normalized → Float32 trước biến dạng để hết tam giác tràn
tọa độ kéo thành dải thẳng dưới các cung rồng. Giữ chân bệ và hình dáng/kích thước đầu.
Đầu đổi LED cùng thân. Show tự chạy sau 45 giây và lặp 3 phút, mỗi show
3 đợt lửa rồi 3 đợt nước; tia nước có sương/giọt rơi/âm thanh không gian. Phục hồi
Novotel từ footprint OSM north bị thiếu và Trung tâm Hành chính bị fallback
thành nhà thấp; tháp lần lượt 155 / 166,8 m, thấy ở High/Low.
Giữ footprint/collision và kết cấu cầu gốc. Build và regression High/Low pass.
Xem [chi tiết và giới hạn](docs/LANDMARK_LIGHTING_2026-10-10.md).

## Sửa ánh LED Cầu Rồng — 09/10/2026

Theo phản hồi chủ dự án, bỏ nguồn LED phủ mọi ô mặt cầu, màu LED ở đèn đường
và point light giả trên cầu trong `src/world.js`. Chỉ vật liệu thân/vảy/đầu rồng
phía trên phát sáng và đổi màu; mặt cầu, lan can và trụ nhận ambient/đèn pin.
Phản chiếu xuống sông và hiệu ứng phun lửa giữ nguyên. Không đổi Level/Game,
tọa độ, collider hoặc quest. Regression `tools/verify-visual-dragon.mjs` pass
seed48271, high/low, hai góc nhìn, đèn pin bật/tắt; ảnh trước/sau ở
`raw/verification/A-dragon-before/` và `A-dragon-after/`. Nguồn LED mặt cầu
1.778 → 0, lightmap giữa cầu bằng 0 với cả LED vàng/xanh, rồng vẫn đổi màu.
Build pass; đây là kiểm chứng visual local, không kiểm chứng quest mới/thiết bị thật.

## Checkpoint nhóm A sau base `296f569` — 08/10/2026

**Đã triển khai và chạy được:** ánh hắt/fog/VHS dễ đọc hơn; mặt tiền có thêm
chi tiết theo footprint OSM; am/bàn thờ có mái/kèo/đồ thờ/khói; apparition cục bộ
có cooldown và không đổi ma thật; chase/giọng thở/diễn xuất reveal mới; cleanup
World/postfx/character khi replay. Xem [docs/A_CHECKPOINT.md](docs/A_CHECKPOINT.md)
cho file, contract/API và cách bàn giao B; [ảnh/checks](docs/A_VISUAL_EVIDENCE.md),
[kiến trúc/footprint](docs/A_SHRINES.md), [âm/hook Game](docs/A_AUDIO.md).

**Chưa tích hợp:** B chưa bàn giao quest/tiền/xe/trạm/máy nước mới. Miếu một gian
lớn chỉ là model/contract, chưa đặt vào map với collider mới. Game cũ còn trigger
bell/glitch nghi lễ và triple scream; API thay thế/hook đã bàn giao B, chase và
reveal đã dùng API cũ để chạy ngay. Chưa nghe/chốt chất âm bằng tai nghe/loa thật,
chưa kiểm thử quest mới, phone hoặc hai thiết bị thật. Không dùng pass vòng sáu
nhang cũ làm bằng chứng quest mới. A chưa cập nhật test chung cho schema B chưa có.

Giữ branch checkout chung `codex/danang-real-map`, chỉ stage file A, không tải
asset/dữ liệu mới, không deploy/push. Các phần bên dưới là **baseline/lịch sử
trước checkpoint A**, phải đối chiếu trạng thái mới ở trên khi đọc mục “chưa làm”.

---

Cập nhật: **08/10/2026**. Branch: **`codex/danang-real-map`**.
Mốc code đã hoàn thành gần nhất: **`e2bc7f1`**.

**Phân công tiếp theo:** A (chat này) làm map/ánh sáng/nơi thờ tự/kinh dị; B (chat
khác do chủ dự án giao) làm truyện/quest/item–tiền/xe đạp/co-op/UI. Xem
[docs/WORK_SPLIT.md](docs/WORK_SPLIT.md) để biết phạm vi file và cách tích hợp;
gửi [prompt A](docs/TASK_A_MAP_HORROR.md) / [prompt B](docs/TASK_B_GAMEPLAY.md)
cho hai nhóm. Code và phân công đã commit tại `4c22c8d`; dùng checkpoint cập nhật
bộ prompt A/B do chủ dự án gửi làm base chung. Phân công này chưa
là báo cáo các tính năng mới đã hoàn thành.

Đọc file này trước, sau đó [docs/DANANG_MAP.md](docs/DANANG_MAP.md),
[DESIGN.md](DESIGN.md), [README.md](README.md) và [CREDITS.md](CREDITS.md).
Handoff này thay thế mô tả cũ về bản đồ ô vuông và cầu tỷ lệ 22%; lịch sử còn trong Git.
`DESIGN.md` hiện mô tả vòng chơi đang chạy. Hướng phát triển mới bên dưới sẽ thay đổi
vòng chơi đó, nhưng **chưa được triển khai**.

## 1. Chủ dự án muốn game tiến tới đâu

Game kinh dị co-op 1–4 người, lấy Đà Nẵng làm không gian có bản sắc, có câu chuyện
và lý do để khám phá. Người chơi phải hiểu đang làm gì, vì sao phải đi đến một nơi,
và hành động đó thay đổi câu chuyện như thế nào.

Phản hồi mới nhất của chủ dự án:

- Map **sáng hơn một chút nhưng vẫn tối, mờ và bất an**. Tránh những mảng đen
  khiến người chơi không đọc được đường hoặc vật thể; không biến thành ban ngày.
- Model nơi thờ tự chưa tốt. Tham khảo đình/miếu/đền quanh Đà Nẵng, tăng chi tiết
  kiến trúc, vật dụng, khói nhang và không gian xung quanh.
- Nhiều chi tiết và nhiều tòa nhà hơn; phố phải nhận ra Đà Nẵng, không phải dãy
  nhà quán nước/quảng cáo giống nhau.
- Nghiên cứu lời đồn, truyền thuyết đô thị Việt Nam, ưu tiên Đà Nẵng, để xây dựng
  **cốt truyện có đầu, diễn biến và kết thúc**.
- Thay nhiệm vụ lặp “thắp nhang ở 6 bàn thờ” bằng nhiều nhiệm vụ có mục đích,
  liên hệ với nhau và với câu chuyện. Thắp nhang có thể là một hành động trong chuỗi.
- Có vật phẩm rơi ngoài đường. Thêm tiền và vật phẩm nhiệm vụ, không chỉ nước/bản đồ.
- Có phương tiện di chuyển, ví dụ trạm thuê xe đạp: nhặt tiền rơi gần máy bán nước
  tự động hoặc làm nhiệm vụ để có tiền, bỏ tiền vào trạm và thuê xe.
- Các điểm tâm linh/nhiệm vụ về sau có thể xa hơn để việc thuê xe có giá trị.
- Thi thoảng thấy **bóng ma mập mờ ở góc xa rồi biến mất**, tạo tâm lý sợ trước
  khi ma thực sự đuổi. Không phải lần nào nhìn thấy bóng cũng là một cuộc truy đuổi.
- Âm ma đuổi đáng sợ hơn; jumpscare và tiếng gào ghê hơn. Tiếng sau khi thắp nhang
  phải bất an, hữu cơ, bớt cảm giác điện tử/công nghệ.

**Phạm vi phiên cập nhật này:** sửa tài liệu handoff và tìm nguồn tham khảo ban đầu.
Chưa chỉnh ánh sáng, model thờ tự, xe đạp, cốt truyện, nhiệm vụ mới hay âm kinh dị
trong code ở phiên này. Những yêu cầu đó là công việc tiếp theo, không phải tính năng đã có.

## 2. Đã triển khai trong các đợt trước

| Hạng mục | Trạng thái thực tế |
|---|---|
| Địa lý | OSM tĩnh, tỷ lệ 1:1 quanh Cầu Rồng; đường, footprint nhà, bờ sông cong, đảo, công viên và bến |
| Phạm vi | Khu đi bộ 1.600 × 1.200 m; navigation/collision lưới 4 m; scenery kéo dài ngoài khu chơi |
| Dữ liệu | 2.021 đoạn đường, 4.173 footprint công trình, 122 polygon xanh, 198 địa danh, 2 footprint bến; 1.120 node crossing/signal |
| Cầu Rồng | Model CC BY của lenhnvl tại `k = kz = 1`, giữ deck profile và nối ramp tới đường OSM; model khoảng 593 m, chưa đủ kết cấu thực tế 666 m |
| Cầu phụ | Cầu Sông Hàn, Trần Thị Lý và hình khối Nguyễn Văn Trỗi đặt theo trục OSM; model procedural, hai cầu chính ngoài khu đi bộ |
| Cảnh quan | APEC có mái mở/chân đỡ đi được bên dưới; khối bảo tàng Chăm; tượng Cá Chép Hóa Rồng và bến Tình Yêu; đều là hình dựng ước lượng |
| Đường phố | Carriageway, kerb/vỉa hè, vạch đường, biển phố; 136 vạch qua đường và 23 cột tín hiệu trong khu chơi |
| Nhà và biển hiệu | Nhà theo footprint OSM, gom geometry thành chunk 200 m; mái hiên/ban công/AC gần camera. 972 điểm kinh doanh có tên, 302 tên gắn vào mặt nhà gần nhất; phân biệt nhà dân và cửa hàng |
| Biển lặp | Bỏ bộ biển cửa hàng chọn ngẫu nhiên, quảng cáo khoan cắt/thông cống và số điện thoại lặp trên cửa cuốn |
| Xe máy | Xe tay ga procedural có yên, khoảng để chân, lốp/nan bánh, gương, pô, đèn; tối đa 120 xe đỗ song song mặt nhà |
| Tránh xuyên tường | Xe kiểm tra toàn footprint 0,9 × 2,12 m với polygon công trình và navigation; collider theo toàn xe. Bàn thờ/chỗ trốn có kiểm tra thân và lối tiếp cận |
| Dẫn đường | HUD mũi tên, số bàn thờ, bờ sông, phố, khoảng cách theo đường đi; M/nút Bản đồ mở minimap bắc ở trên và lộ trình qua ô đi được |
| Điểm đầu | Bàn thờ đầu khoảng 60 m đi bộ từ spawn trong seed đã thử; bản đồ khởi đầu dưới 24 m. Đây là hướng dẫn ban đầu, chưa phải thiết kế điểm nhiệm vụ xa mới |
| Drop đang có | 17 vật phẩm seeded trong seed đã thử: 12 nước, 5 bản đồ. Icon gần 18 m; E/nút tương tác nhặt và dùng ngay |
| Tác dụng drop | Nước hồi đầy stamina và hết kiệt sức cho người nhặt; bản đồ đánh dấu 6 bàn thờ cho cả nhóm 90 giây |
| Co-op drop | Host kiểm tra người sống/không trốn, khoảng cách và LOS; nhặt một lần, đồng bộ sự kiện và snapshot đồ đã nhặt/timer |
| Âm bị ồn | Bỏ tone dế synth cao tần giống chuông điện thoại và chuông định vị lặp. Chuông xác nhận sự kiện vẫn còn; **chưa thay bằng bộ âm nghi lễ mới** |
| Cài đặt âm | Slider Âm nền riêng, mặc định 60%, lưu cài đặt; tắt âm nền vẫn giữ cảnh báo truy đuổi; sửa âm nền không bật lại ở ván sau |
| Tải/runtime | JSON bản đồ local tách khỏi main JS; lightmap có cao độ, cập nhật nguồn/lân cận 15 Hz; giải phóng tài nguyên World khi chơi lại |
| Đồng bộ phiên bản | `MAP_VERSION` hiện có tiền tố `danang-3`; lobby/start kiểm tra tương thích, host đợi peer dựng xong map |

### Các mốc code

- `7b86c17`: địa lý OSM và Cầu Rồng 1:1.
- `dd0cd17`: địa danh/đường phố, cầu phụ, sửa âm nền lặp và tải JSON riêng.
- `e2bc7f1`: xe tay ga/placement, mặt tiền OSM, dẫn đường, drop nước/bản đồ,
  bàn thờ đầu gần spawn, sửa tâm xoay/khung Cầu Sông Hàn.

### Về phản hồi “Cầu Sông Hàn render hai cái”

Kiểm tra toàn scene sau khi hủy attract mode và sau khi chơi lại đều có **một**
group Cầu Sông Hàn. Đã nối hai khung bên bằng giằng ngang và đặt trụ xoay tại
nhịp trung tâm OSM, thay vì tâm toàn tuyến cầu. Không tìm thấy hai bản sao trong
scene đã kiểm tra. **Chưa xác nhận góc nhìn mà chủ dự án thấy đã hết cảm giác trùng**;
cần đối chiếu đúng góc đó ở đợt review hình ảnh tiếp theo.

## 3. Chưa làm / giới hạn phải nói rõ

| Hạng mục | Chưa có hoặc chưa đạt |
|---|---|
| Ánh sáng theo yêu cầu mới | Chưa tăng độ đọc được của cảnh tối; chưa có bản so sánh mờ/sáng trước–sau |
| Nơi thờ tự | Chỉ có am nhỏ trên trụ và bàn thờ sàn đơn giản bằng primitive; chưa dựng đình/miếu Đà Nẵng có sân, cổng, mái/kèo, hậu điện chi tiết |
| Công trình thật | 4.139/4.173 footprint thiếu chiều cao; mặt tiền/màu/biển gắn gần nhất là suy luận. Chưa đúng từng địa chỉ, chưa có model riêng cho mọi landmark |
| Mật độ/phạm vi mới | Chưa thêm dữ liệu/công trình ngoài extract hiện tại hoặc mở rộng vùng đi bộ; chưa có nhiều nhà mở cửa/không gian bên trong để làm nhiệm vụ |
| Model xe | Xe mới vẫn procedural, chưa phải model đo theo một dòng xe thật; xe máy chỉ là đồ đỗ, không lái được |
| Cốt truyện | Vẫn là bối cảnh mất điện 2 giờ sáng và ma nữ áo trắng; chưa có lịch sử nhân vật, nguyên nhân ma xuất hiện, manh mối hay kết thúc theo câu chuyện |
| Nhiệm vụ | Vẫn dùng `fuses`/6 bàn thờ → Rồng phun lửa → thoát đầu Rồng; chưa có quest graph, journal, giải đố, biến thể hoặc lựa chọn |
| Vật phẩm sâu hơn | Chưa inventory, item nhiệm vụ, tiền, pin, chìa khóa, vật kỷ niệm, chia/chuyển đồ, thả lại hay loot table theo tuyến truyện |
| Thuê xe | Chưa xe đạp, trạm thuê, máy bán nước tương tác, tiền thuê, mở khóa, lên/xuống xe, phanh/lái hoặc sync xe co-op |
| Nhiệm vụ xa | Chưa đặt tuyến nhiệm vụ dài gắn với phương tiện; hai cầu phụ vẫn scenery ngoài vùng đi bộ |
| Kinh dị tâm lý | Chưa có hệ thống bóng ma xa/ngoại vi thoáng hiện rồi biến mất, cooldown và nhịp căng–nghỉ |
| Âm và jumpscare mới | Chưa thiết kế lại chase, tiếng nghi lễ, giọng gào, khuôn mặt/animation jumpscare; hiện còn pulse synth và một số glitch điện tử |
| Tư liệu truyện | Có nguồn ban đầu bên dưới; chưa hoàn thành catalogue lời đồn đô thị VN/Đà Nẵng, đối chiếu dị bản hay khảo sát địa phương |
| Kỹ thuật địa hình | Collision 4 m còn sai số mép nhà/lối hẹp, chưa navigation nhiều tầng dưới cầu, chưa DEM Sơn Trà |
| Kiểm chứng thực tế | Chưa điện thoại thật, co-op hai máy thật, voice/NAT, một ván đi bộ tự nhiên 10–20 phút hoặc nghe âm bằng loa/tai nghe của chủ dự án |
| Phát hành | Những thay đổi trên branch chưa deploy production; không coi bản online là bản `e2bc7f1` |

## 4. Hướng triển khai tiếp theo

Các khoảng cách, thời lượng và cốt truyện mẫu dưới đây là **đề xuất để thử nghiệm**,
không phải thông số đã chốt hoặc tính năng hiện có.

### A. Ánh sáng: tối nhưng nhìn thấy điều khiến mình sợ

- Tăng ánh sáng hắt dịu và nâng shadow vừa đủ đọc đường, kerb, cửa, vật phẩm và
  silhouette; giữ ngõ tối và vùng khuất sâu. Cân lại fog/haze để lớp xa mờ, không đen đặc.
- Dùng tương phản cục bộ: đèn đường yếu, ánh trăng lạnh, ánh cửa/miếu ấm, phản xạ
  mặt đường. Không chỉ tăng exposure toàn cảnh làm cháy LED Cầu Rồng.
- Rà soát grain, vignette, chromatic aberration và bloom trong `src/postfx.js`;
  hiệu ứng VHS không được che mất manh mối hoặc biến silhouette thành nhiễu.
- Chụp cùng seed/camera tại phố, bờ sông, ngõ và nơi thờ tự, đèn pin bật/tắt,
  high/low. Người chơi nhận ra vật cản và tuyến đi gần mà vẫn không chắc bóng ở xa là gì.
- Điểm vào code: ánh sáng/fog/exposure `src/main.js`, lightmap/material `src/world.js`,
  hậu kỳ `src/postfx.js`. Chỉnh hình ảnh render không tự thay luật thị giác ma;
  phải cân bằng riêng để bóng tối nhìn thấy được vẫn có giá trị gameplay.

### B. Công trình tín ngưỡng và phố chi tiết hơn

- Phân biệt **đình, miếu/am, đền, chùa và bàn thờ trong nhà**; không đổi tên cùng một
  model đỏ/vàng thành tất cả loại công trình. Chọn loại phù hợp chức năng của từng nhiệm vụ.
- Làm hồ sơ tham khảo cho mỗi loại: địa điểm, ảnh nhiều góc, mặt bằng/tỷ lệ, mái ngói,
  bờ nóc, cột/kèo, cửa, sân, cổng/bình phong, đồ thờ, vật liệu và hao mòn.
- Model gần cần chi tiết bát hương/tàn nhang, chân nến, vật lễ, đồ gốm, vải,
  vết khói, rêu và khói mềm. Chọn đồ thờ theo tư liệu của loại công trình đó.
- Đình Hải Châu và đình Nại Nam là ứng viên tham khảo; miếu ở Nam Ô cung cấp
  chất liệu văn hóa, nhưng **không nằm cạnh Cầu Rồng**. Xác minh tọa độ trước khi đưa
  landmark thật vào map; dùng kiến trúc lấy cảm hứng tại địa điểm hư cấu nếu cần.
- Tăng độ phong phú bằng khách sạn/tòa nhà văn phòng, nhà ống, quán đóng cửa,
  sân nhỏ, hẻm và landmark đặc trưng. Rà soát footprint/LOD/culling đang làm cảnh
  cảm giác thưa trước khi quyết định mở bbox hoặc tăng số tòa nhà.
- Dựng điểm nhiệm vụ có không gian tiếp cận và có thể khám phá; nhà nhiều hơn phải
  bổ sung tuyến đường/nhịp chơi, không chỉ tăng geometry. Tách chi tiết gần/xa bằng LOD.
- Điểm vào code: `src/world.js::buildAltars`, `src/city.js`, `src/frontages.js`,
  `src/landmark-data.js`, `src/landmarks.js`, `src/object-placement.js`.

### C. Nghiên cứu và viết cốt truyện trước khi thay vòng chơi

- Lập hồ sơ riêng cho lời đồn đô thị hiện đại, truyện dân gian và tín ngưỡng địa phương.
  Mỗi mục ghi người kể/tác giả, nguồn, thời điểm, địa điểm, dị bản, mức tin cậy và
  điều có thể chuyển thành gameplay. Lời đồn là lời đồn; không trình bày như sự kiện.
- Ưu tiên tư liệu Đà Nẵng/Quảng Nam và đối chiếu chất liệu VN như truyện sông nước,
  người mất tích, tiếng gọi ban đêm, đồ thất lạc, điều kiêng kỵ. Các motif này hiện
  là **đầu mục nghiên cứu**, chưa được xác nhận là truyền thuyết riêng của sông Hàn.
- Nguồn bước đầu ở mục 5 là lịch sử/tín ngưỡng/truyện kể; **không thay thế việc tìm
  lời đồn đô thị hiện đại**. Không lấy một phim/truyện ma đương đại làm bằng chứng folklore.
- Chốt nhân vật người chơi, ma là ai, điều gì trói buộc cô ấy, vì sao nhóm bị giữ lại,
  vì sao các nhiệm vụ giúp họ thoát và sự thật được hé lộ qua từng manh mối.
- Dùng nhân vật/biến cố hư cấu cho truyện chính; không tự gán án mạng, lời nguyền
  hoặc ma ám cho đình/miếu và người thật từ các nguồn kiến trúc.
- Bản nháp cần: logline, timeline, 3 hồi, luật của ma, sơ đồ manh mối/nhiệm vụ,
  lời thoại/tài liệu, kết thúc và cách người chơi hiểu chuyện khi bỏ lỡ một item.

**Ví dụ tuyến truyện hư cấu để thảo luận — “Đêm chưa về”:** nhóm trực ca đêm
bị giữ trong những con đường ven sông lặp lại sau mất điện. Một túi đồ thất lạc và
sổ ghi tên dẫn họ tới ký ức của một người không trở về. Họ phải tìm danh tính,
đưa vật kỷ niệm về đúng nơi, rồi hoàn thành việc còn dang dở; mỗi bước giải thích
thêm bóng người vẫn đi theo. Tên, nguyên nhân cái chết và nghi lễ chưa chốt.
Đây là sáng tác cho game, không phải lời đồn có thật ở Đà Nẵng.

### D. Chuỗi nhiệm vụ, tiền và thuê xe đạp

Đề xuất một tuyến chơi mẫu để thể hiện quan hệ giữa hành động và câu chuyện:

| Chặng | Hành động khác nhau | Mục đích / điều mở ra |
|---|---|---|
| Làm quen gần spawn | Tìm túi đồ và đọc mẩu giấy | Biết mình đang bị giữ lại, nhận điểm đến đầu tiên |
| Kiếm phương tiện | Tìm tiền rơi dưới/gần máy bán nước tự động, hoặc hoàn thành một việc ngắn ở quầy nước | Có tiền thuê; một manh mối nối địa điểm này với người mất tích |
| Thuê xe | Bỏ tiền vào trạm, mở khóa một xe còn dùng được | Mở chuyến đi xa hơn, tạo lựa chọn tốc độ/tiếng động |
| Tìm danh tính | Đến địa điểm thứ hai, tìm vật kỷ niệm/chìa khóa và đối chiếu sổ/ảnh | Hiểu ma là ai, mở đúng cửa hoặc điểm tiếp theo |
| Trả lại đồ | Mang vật về đúng nơi thờ tự hư cấu; thực hiện một hành động tâm linh có lý do trong truyện | Thay đổi trạng thái câu chuyện và mức đe dọa |
| Kết thúc | Hoàn thành việc còn dang dở và tới lối thoát được câu chuyện giải thích | Trả lời vì sao được thoát; không tự động giữ finale Rồng phun lửa nếu không hợp truyện |

- Giữ nhiệm vụ hướng dẫn gần spawn; nhiệm vụ xa chỉ xuất hiện sau khi đã có phương
  tiện/manh mối. Thử khoảng cách 200–600 m theo đường đi trong map hiện tại trước
  khi mở rộng khu chơi. Ngân sách một ván 10–20 phút là mục tiêu hiện tại, cần đo lại.
- Tiền/vật cần thiết phải có đường tiếp cận và phương án tránh softlock. Chốt ví chung
  hay ví cá nhân, đồ dùng chung hay người giữ, cách chuyển/thả/khôi phục đồ khi chết.
- Trạm thuê và máy bán nước hiện chưa có. Vị trí dùng trong game cần phân biệt với
  trạm thật; giá thuê là giá cân bằng gameplay, không tự gọi là giá dịch vụ thực tế.
- Xe cần model/animation, lái/phanh, tốc độ/rẽ, va chạm, ramp, xuống xe có chỗ đứng,
  đèn/tiếng chuông/tiếng bánh, trả hoặc bỏ xe. Không cho xe vô hiệu hóa ma chỉ nhờ tốc độ.
- Co-op: host quản lý tiền, một lần thanh toán, quyền giữ xe, người đang lái, xe bỏ lại,
  chết/disconnect, item nhiệm vụ và các transition quest; snapshot phục hồi trạng thái.
- Thay đếm `fuses` bằng quest state có prerequisite, mục tiêu, tiêu thụ item,
  cập nhật journal và phản hồi thế giới. Hướng dẫn map theo **mục tiêu đã biết**, không
  lộ luôn đáp án, vị trí loot hoặc mọi bí mật của câu chuyện.
- Drop ngoài đường có nhóm: sinh tồn, tiền, manh mối, vật nhiệm vụ. Seeded, tránh nhà/nước,
  đọc được trong ánh sáng mới, prompt rõ, không nhặt trùng và không dùng item sai chỗ.

### E. Bóng ma xa, truy đuổi và jumpscare

- Thêm hệ thống apparition riêng: bóng mờ sau cột đèn/góc hẻm/bên kia đường,
  thoáng thấy rồi khuất/biến mất khi nhìn kỹ. Dùng che khuất và khoảng lặng để gây bất an.
- Thử xuất hiện 1–3 giây ở 30–80 m với cooldown dài và nhịp theo quest; các con số
  là điểm khởi đầu để playtest. Có seed/điều kiện, không spam ngẫu nhiên mỗi frame.
- Bóng là hiệu ứng tâm lý, chưa phải ma gây sát thương; không thêm collider làm kẹt đường.
  Tránh xuất hiện/biến mất xuyên ngay trước mặt nếu không phải một sự kiện có chủ đích.
- Chốt apparition chung cho nhóm hay riêng theo người nhìn; giữ vị trí/trạng thái ma
  đuổi thật host-authoritative để hiệu ứng không phá gameplay hoặc gây lệch co-op.
- Âm chase: tiếng thở, bước/va chạm, giọng gào nhiều lớp, đổi động lực theo khoảng
  cách và trạng thái; bớt pulse/glitch công nghệ. Có đoạn yên để cơn đuổi nổi bật.
- Sau hành động tâm linh: lửa/nhang, gốm/gỗ, gió đổi, tiếng thì thầm/hơi thở xa và
  chuyển không gian âm. Nghi lễ thành công vẫn phải hiểu được nhưng không phát tiếng “UI hoàn tất”.
- Jumpscare cần khuôn mặt, tóc, ánh mắt/miệng, pose và timing lunge tốt hơn; tiếng gào
  gắn với động tác. Tăng độ đáng sợ bằng chất âm/diễn xuất, không chỉ tăng volume.
- Nghe trực tiếp chase, nhang, apparition, jumpscare bằng tai nghe/loa; cân loudness,
  tránh clipping, giữ volume/mute hiện có. Không khôi phục chuông/tone lặp từng gây ồn.
- Điểm vào code: `src/characters.js`, `src/monsterAI.js`, `src/game.js::startJumpscare`,
  `updateJumpscare`, `updateAudio`, `src/audio.js`, `src/postfx.js`.

## 5. Nguồn tham khảo ban đầu — chưa phải nghiên cứu hoàn chỉnh

Đã tra cứu ngày 08/10/2026; chỉ đọc trang/tư liệu, chưa tải asset mới vào repo.

| Nguồn | Dùng vào việc gì | Phân loại / giới hạn |
|---|---|---|
| [Đình Nại Nam — VisitDaNang](https://visitdanang.travel/vi/dinh-lang-nai-nam-da-nang) | Mái ngói âm dương, trang trí nóc, kết cấu ba gian hai chái và cột/kèo làm điểm bắt đầu cho hồ sơ kiến trúc | Mô tả di tích/kiến trúc; cần đối chiếu ảnh nhiều góc và kích thước, không phải truyện ma |
| [Đình Hải Châu — cổng thông tin thành phố](https://cttdt.danangportal.gov.vn/vi/web/dng/w/gin-giu-dau-an-dinh-lang-hai-chau-hon-nua-thien-nien-ky) | Ứng viên nghiên cứu công trình và bối cảnh cộng đồng vùng sông Hàn | Mới kiểm tra nội dung được lập chỉ mục; mở toàn trang lỗi trong phiên này, chưa đủ hồ sơ model |
| [Chuyện núi cấm rừng thiêng — Đặng Dùng, Báo Đà Nẵng](https://baodanang.vn/channel/6058/201410/chuyen-nui-cam-rung-thieng-2364541/index.htm) | Tư liệu người địa phương về rú cấm Nam Ô, điều kiêng lấy cây/đá và những chuyện kể quanh miếu | Có lời kể/tín ngưỡng và các thuyết khác nhau; không xác nhận hiện tượng siêu nhiên; ngoài map hiện tại |
| [Chuyện ít biết về khu rừng cấm ở Nam Ô — Danang Fantasticity](https://danangfantasticity.com/en/chuyen-biet-ve-khu-rung-cam-o-nam-o) | Đối chiếu chất liệu rừng/biển, miếu và ký ức làng | Trang du lịch dẫn lại PetroTimes; là một nguồn dẫn lại, không tính như chứng cứ độc lập thứ hai |
| [Võ Văn Hòe — Văn hóa dân gian miền biển, Chương II phần 1](https://vovanhoe.com/wp-content/uploads/2021/09/V%C4%82N-H%C3%93A-D%C3%82N-GIAN-MI%E1%BB%80N-BI%E1%BB%82N-CH%C6%AF%C6%A0NG-II-Ph%E1%BA%A7n-1.pdf) | Đầu mối về dị bản sự tích Ngũ Hành Sơn, motif trứng rồng và tư liệu sưu tầm | Đã thấy đoạn được lập chỉ mục; đọc PDF đầy đủ lỗi trong phiên này. Cần đọc/đối chiếu tác phẩm trước khi dùng; truyện dân gian, không phải lời đồn đô thị hiện đại |

Công việc nghiên cứu còn thiếu: lời đồn đô thị VN/Đà Nẵng đương đại; nguồn gốc và
địa điểm từng lời đồn; ảnh/khảo sát các nơi thờ tự; catalogue đủ rộng để chọn một
cốt truyện. Không di chuyển Nam Ô/Ngũ Hành Sơn vào vài phố quanh Cầu Rồng để tiện nhiệm vụ.

## 6. Thứ tự làm đề xuất và điều kiện hoàn thành

1. **Ánh sáng trước:** bộ ảnh cùng camera/seed high/low chứng minh dễ đọc hơn,
   vẫn tối và không cháy đèn. Có thể làm độc lập khi đang viết truyện.
2. **Tư liệu và truyện:** hồ sơ nguồn + draft cốt truyện/quest graph đủ hiểu từ đầu
   đến cuối; phân biệt lịch sử, tín ngưỡng, lời đồn và sáng tác.
3. **Một đoạn chơi hoàn chỉnh nhỏ:** một nơi thờ tự chi tiết, một máy/quầy nước,
   tiền → thuê một xe đạp → một nhiệm vụ có item/manh mối → một apparition và
   bộ âm mới. Solo và hai context phải chơi được thật trước khi nhân rộng.
4. **Mở rộng thành phố/tuyến nhiệm vụ:** thêm công trình/chi tiết/điểm xa có lý do,
   LOD và ngân sách frame/load, các biến thể nhiệm vụ gắn với câu chuyện.
5. **Playtest:** đo một ván chơi tự nhiên, độ hiểu mục tiêu, thời gian đi bộ/đạp,
   nhịp căng–nghỉ, item bị bỏ lỡ, mất xe/chết/disconnect; điện thoại và hai máy thật.

Đừng chỉ đổi tên 6 bàn thờ thành 6 quest rồi giữ một thao tác E giống nhau.
Mỗi nhiệm vụ cần hành động, manh mối và hệ quả riêng. Không coi các checkpoint tự
động bên dưới là bằng chứng game đã có cốt truyện hoặc đã đáng sợ theo yêu cầu mới.

## 7. Bằng chứng hiện có

Các kết quả sau thuộc mốc code `e2bc7f1` ngày 08/10/2026, không phải kiểm tra lại
trong phiên chỉ sửa handoff này:

- `npm run build` pass; main JS khoảng 1,01 MB / gzip 280 KB; JSON local khoảng 1,76 MB.
- `npm run verify:map`: seed 42, 20261008, 987654 deterministic, 6 bàn thờ có đường đi,
  50 chỗ trốn có lối ra, footprint xe/đồ clear, ramp cầu liên tục. Route spawn→đầu
  Rồng khoảng 632–652 m.
- `tools/verify-browser.mjs` high và low touch 844×390: dẫn đường/map, nhặt nước/bản đồ,
  từ chối nhặt xa/lặp, hết timer, solo đủ nhang→power→escape và chơi lại, không lỗi console.
- `tools/browser-gameplay-checks.js`: đi mô phỏng khoảng 59 m bằng player controller
  và collision thật để tới prompt bàn thờ đầu. Flow toàn ván vẫn dùng teleport hook.
- `tools/verify-multiplayer.mjs`: hai browser context kết nối PeerJS thật, cùng map,
  client thắp nhang/nhặt đồ đồng bộ, bản đồ cho cả nhóm, nước chỉ hồi người nhặt,
  từ chối version khác. Chưa voice/hai thiết bị thật.
- `tools/browser-audio-checks.js`: OfflineAudioContext và 240 giây logic mô phỏng
  không có bell định vị lặp, mute âm nền silence, vẫn có chase, restart âm nền hoạt động.
  Chưa chứng minh chất âm kinh dị mới bằng việc nghe.
- `tools/verify-built.mjs`: preview production local, JSON tải đúng, HUD/map hoạt động,
  không dev hook; JSON lỗi 503 có thông báo. Chưa deploy online.
- Bake offline từ raw cho cùng SHA-256 output. Chỉ sử dụng bản OSM đã được phép tải.
- Timing headless gần 60 FPS trong lượt thử; không bảo đảm FPS trên điện thoại thật.

Evidence local: `raw/verification/*.png` và `*-report.json` (gitignored).
Xem thêm giới hạn/chỉ số trong [docs/DANANG_MAP.md](docs/DANANG_MAP.md).

## 8. Bản đồ code và nguyên tắc kỹ thuật

| File | Trách nhiệm |
|---|---|
| `src/map-data.js`, `src/geography.js`, `public/assets/data/danang-map.json` | JSON local, projection mét và trục cầu |
| `src/level.js`, `src/object-placement.js` | Sinh layout seeded, navigation/collision, objective/hide/drop sites và full-footprint clearance |
| `src/city.js`, `src/frontages.js`, `src/textures.js` | Chunk công trình, mặt tiền/tên kinh doanh và texture procedural |
| `src/landmark-data.js`, `src/landmarks.js`, `src/sky.js`, `src/dragon.js` | Hình landmark/collision chung, cầu xa, trời, Cầu Rồng |
| `src/world.js` | Lắp World, đồ phố, bàn thờ, lightmap/material, dispose tài nguyên |
| `src/navigation.js`, `src/drops.js` | BFS mục tiêu/minimap, hình vật phẩm nước/bản đồ |
| `src/player.js`, `src/input.js` | Di chuyển, stamina/hiding/breath, bàn phím và touch |
| `src/game.js`, `src/monsterAI.js` | Round/host events/snapshots/objectives, trạng thái ma và AI |
| `src/characters.js`, `src/audio.js`, `src/postfx.js` | Nhân vật/ma, Web Audio, VHS/hậu kỳ |
| `src/main.js`, `src/net.js`, `src/voice.js`, `src/i18n.js`, `src/style.css` | Boot/menu/lobby, PeerJS, voice, VI/EN, HUD/touch |

- Giữ địa lý 1:1 đã được chủ dự án chọn. Gameplay/collision/loot/trạm xe/quest phải
  deterministic từ seed/static data hoặc do host quyết định, không `Math.random()`
  độc lập giữa peer. Đổi schema map/quest/vehicle cần version tương thích mới.
- Host kiểm tra điều kiện tương tác và phát sự kiện; xử lý idempotent, snapshot
  repair, death/disconnect. Remote x/z render là nội suy; dùng vị trí báo mới nhất
  `tx/tz` cho validation tương tác như drop hiện tại.
- Dùng `heightAt` cho player, vehicle, ghost, remote, vật thể, âm và ánh sáng.
  Vehicle rộng hơn player nên cần clearance/turning thật, không tái dùng một radius nhỏ.
- Phong phú nhà/đền phải đi cùng chunking/instancing/LOD, collision trùng hình,
  culling và dispose/replay. Không thêm đèn thật cho mọi cột; low quality cần ngân sách riêng.
- Khi thay quest thật, cập nhật `DESIGN.md`, HUD/map/how-to VI/EN, host events/snapshots
  và verification. Các test đếm 6 nhang cũ chỉ chứng minh vòng chơi cũ.

## 9. Chạy local, asset và phát hành

```sh
npm install
npm run dev -- --port 5179 --strictPort
npm run verify:map
npm run build
npm run preview -- --port 5181 --strictPort
# Tái tạo từ raw hiện có, không tải mạng:
node tools/fetch-danang.mjs --offline
```

Các script browser dùng Playwright; có thể đặt `PLAYWRIGHT_MODULE`,
`DANANG_CHROMIUM`, `DANANG_URL`, và `DANANG_QUALITY=low` như hướng dẫn trong docs.
Dev hook: `window.__cnd = { game, input, audio, renderNow }`.
Free camera: `game.me.camOverride = true`; gọi `__cnd.renderNow()` trước screenshot
nếu preview bị ẩn. Giữ dev server đang dùng; không tự tắt server của chủ dự án.

- Chủ dự án đã cho phép tải OSM và chọn 1:1. Bản gốc ở `raw/` (ignored), database
  adapted ở `public/assets/data/danang-map.json`, ODbL với ghi công liên tục và How-to.
- Model Cầu Rồng “SMS CAU RONG”, lenhnvl, CC BY 4.0 phải giữ credit; original local
  `raw/cau-rong/sms_cau_rong.glb`, optimized khoảng 3 MB trong `public/assets/models/`.
- Quy tắc asset hiện có: trước khi tải **asset hoặc dữ liệu mới ngoài phạm vi đã được
  cho phép**, liệt kê nguồn, file, kích thước dự kiến và licence để xin phép chủ dự án.
  Tham khảo trang để nghiên cứu không đồng nghĩa được dùng ảnh làm texture.
- Sketchfab cần login: chủ dự án tải file; agent không đăng nhập thay. Giữ asset
  gốc ở raw, commit bản optimized và script chuyển đổi; ghi thêm nguồn trong CREDITS/How-to.
- Remote: private repo `doandanh-zah/chill-night-danang` trên GitHub. Giữ branch này và
  WIP của người khác; không reset/clean, không force-push.
- Production: Vercel project `chill-night-danang` (team `lilzahs-projects`, trước đây tên
  `noclip`), domain `chillnight.thezah.space`; `noclip.thezah.space` redirect 308 về đó.
  Project nối Git: **push lên `main` tự deploy production**, push branch khác tạo preview.
  Vì vậy merge/push vào `main` cần chủ dự án cho phép như một lần deploy. `.vercelignore` loại `raw/`.
