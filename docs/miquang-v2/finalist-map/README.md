# Map finalist — baseline và khảo sát trước base chung

Gói chuẩn bị trên **455bf4cf8f4c324c535d787e370eaebe2ef42ef9**, đo ngày **29/11/2026, 21:09–21:12 (Việt Nam)**; đọc lại và xác minh sau khi SSD kết nối ngày **30/11/2026**. Chưa có `FINALIST_BASE_SHA`/bàn giao ownership mới. **Không có runtime diff, chưa có bản sau tối ưu và chưa phải nghiệm thu cuối ngày 4.**

## Đã kiểm chứng

- 9 góc × Low/High: **18 ảnh, 2 video, 6.498 quan sát native**. Hash, PNG decode, video metadata và percentile tính lại từ raw đều qua. Không có lỗi trang/console/WebGL được runner ghi nhận; browser/server đóng và lock đã nhả.
- V2 city suite: 40 spawn-offset, 243 setup-grid, 11.473 rider-envelope samples; vendor 790,16 m qua cầu và 41 lối tránh xe. Dữ liệu map/street cùng cặp hash, không sửa dữ liệu hay tọa độ.
- 34 anchor record có heightAt/visualHeightAt, bounds chừa chỗ, approach và đường nối. Ba lần dựng (seed 48271, 48271, 7) trùng hash static geometry/collision/anchors; đây không phải test peer qua mạng.
- S05 mô phỏng CPU trên route/collision V2: vendor qua hai đầu tuyến, tối đa 12 m/s, view đặt đúng heightAt; convoy warning/escape và actor teardown qua. Kiểm thêm mười collider quầy hiện tại được ghi riêng trong dynamic-shops.json.
- Facade regression dùng mesh hiện tại và sáu tia exterior độc lập, có control cũ phát hiện lỗ; CPU PASS. Cả hai video được decode toàn bộ bằng ffmpeg -xerror, không lỗi. Không suy rộng sáu tia thành chứng minh mọi tường kín.
- Production app `npm run build` PASS, diagnostic World cũng được bundle production riêng. Đây là compile app + chạy diagnostic; chưa phải chạy vòng gameplay production.

## Điều kiện đo

Apple M2, RAM 16 GiB, macOS 26.6; Chromium 151.0.7922.34 headless qua **ANGLE Metal**. Viewport 1280 × 720, deviceScaleFactor 1; Low drawing buffer 960 × 540 (pixel ratio 0,75), High 1280 × 720 (1,0). FOV 68°, pitch 0; `lookAt` trong survey chỉ cung cấp hướng ngang.

Seed 48271, World + PostFX hiện tại, thời gian cảnh 12 s, dawn 0,85, analog/flashlight tắt, không dynamic resolution. Không có Game/AI/shop/ritual actor/audio. Mỗi góc warm-up 1,5 s, đo 6 s: đi 4 m ra/về và quay 360° liên tục trên đoạn đã swept collision. Giữa các góc có chuyển vị trí diagnostic; video không chứng minh đi bộ xuyên suốt toàn map. Góc hai bờ đặt ở quầy/approach hiện tại, chưa phải panorama mép nước.

`frameMs` là khoảng cách callback rAF; `submitMs` là CPU update/cull/post submission, **không phải GPU execution time**. Draw calls/triangles cộng toàn bộ pass; ảnh chụp sau khoảng đo. Video bật trong lúc đo, nên bản sau phải dùng cùng chế độ. Video VP8 25 fps không thay cho cadence native 60 Hz hoặc chứng minh không pop-in. Nhịp rAF gần vsync không có nghĩa FPS gameplay/điện thoại đã được chốt.

## Số đo p50 / p95

Triangles dưới đây là số gửi render từng frame, gồm post pass; không phải tổng polygon resident. Không so Low/High như một thay đổi tối ưu: hai mức có resolution, detail và light budget khác nhau.

### Low

| Góc | Frame ms | CPU submit ms | Draw calls | Triangles |
|---|---:|---:|---:|---:|
| [spawn](evidence/baseline-455bf4c/low-spawn.png) | 16.7 / 16.8 | 2.2 / 2.9 | 431 / 517 | 364,638 / 422,251 |
| [mission-street](evidence/baseline-455bf4c/low-mission-street.png) | 16.7 / 16.8 | 1.9 / 2.5 | 425 / 577 | 304,022 / 528,610 |
| [west-bank](evidence/baseline-455bf4c/low-west-bank.png) | 16.7 / 16.8 | 1.9 / 2.5 | 422 / 524 | 330,849 / 446,984 |
| [east-bank](evidence/baseline-455bf4c/low-east-bank.png) | 16.7 / 16.9 | 2.0 / 2.5 | 431 / 516 | 342,086 / 457,343 |
| [bridge-west](evidence/baseline-455bf4c/low-bridge-west.png) | 16.7 / 17.0 | 1.9 / 2.2 | 429 / 506 | 361,540 / 409,842 |
| [bridge-east](evidence/baseline-455bf4c/low-bridge-east.png) | 16.7 / 16.9 | 1.8 / 2.3 | 441 / 519 | 319,436 / 455,124 |
| [kitchen-west](evidence/baseline-455bf4c/low-kitchen-west.png) | 16.7 / 16.8 | 1.7 / 2.2 | 423 / 498 | 355,035 / 421,973 |
| [kitchen-east](evidence/baseline-455bf4c/low-kitchen-east.png) | 16.7 / 16.8 | 1.9 / 2.4 | 435 / 515 | 342,332 / 459,886 |
| [altar](evidence/baseline-455bf4c/low-altar.png) | 16.7 / 17.0 | 1.7 / 2.1 | 424 / 501 | 362,158 / 410,027 |

[Video liên tục low](evidence/baseline-455bf4c/low-continuous.webm) · [CSV số đo](evidence/baseline-455bf4c/summary.csv)

### High

| Góc | Frame ms | CPU submit ms | Draw calls | Triangles |
|---|---:|---:|---:|---:|
| [spawn](evidence/baseline-455bf4c/high-spawn.png) | 16.7 / 16.8 | 2.7 / 4.0 | 566 / 663 | 438,809 / 485,581 |
| [mission-street](evidence/baseline-455bf4c/high-mission-street.png) | 16.7 / 16.8 | 2.5 / 3.6 | 554 / 777 | 390,316 / 632,179 |
| [west-bank](evidence/baseline-455bf4c/high-west-bank.png) | 16.7 / 16.8 | 2.5 / 3.0 | 563 / 703 | 421,732 / 544,875 |
| [east-bank](evidence/baseline-455bf4c/high-east-bank.png) | 16.7 / 16.8 | 2.5 / 3.2 | 546 / 672 | 407,805 / 548,985 |
| [bridge-west](evidence/baseline-455bf4c/high-bridge-west.png) | 16.7 / 16.8 | 2.3 / 2.9 | 563 / 660 | 439,377 / 469,974 |
| [bridge-east](evidence/baseline-455bf4c/high-bridge-east.png) | 16.7 / 17.5 | 2.2 / 2.7 | 543 / 649 | 398,215 / 551,657 |
| [kitchen-west](evidence/baseline-455bf4c/high-kitchen-west.png) | 16.7 / 16.8 | 2.4 / 3.0 | 553 / 682 | 410,384 / 484,176 |
| [kitchen-east](evidence/baseline-455bf4c/high-kitchen-east.png) | 16.7 / 16.8 | 2.4 / 2.9 | 545 / 674 | 408,449 / 555,460 |
| [altar](evidence/baseline-455bf4c/high-altar.png) | 16.7 / 16.8 | 2.5 / 3.2 | 554 / 662 | 433,983 / 465,759 |

[Video liên tục high](evidence/baseline-455bf4c/high-continuous.webm) · [CSV số đo](evidence/baseline-455bf4c/summary.csv)

## Chi phí render và hướng xử lý sau base chung

Hiện có 200 city chunks; 400 shell meshes dùng hai material, 196.307 shell triangles resident. Toàn World có 2.449 mesh objects, 203 material, 1.930 geometry; 545 instanced mesh objects chứa 5.225 instances. Đây là inventory trước culling, không phải số draw đang gửi.

Ưu tiên phân rã nhóm other-mesh (1.134 mesh/171 material) theo chủ file và vị trí trước khi thay đổi; không kết luận cả nhóm do map hay đều đang draw. Giữ shell kín và native frustum/chunk culling. Detail awning/metal/fineMetal đã được gộp nhưng vẫn có nhiều triangle resident: cân nhắc đơn giản hóa xa hoặc dùng chunk LOD sau khi xác định chi phí gửi thực tế. Không gộp toàn thành phố. Scene hiện có 0 shadow-casting lights; không thêm đèn/bóng cho từng cột.

**Chi phí đã giảm trong PR này: chưa có — runtime không đổi.** Chưa có matched before/after, mức giảm draw/material/triangles hoặc cam kết FPS. Các số baseline chỉ đặt điểm xuất phát cho bản sửa trên base chung.

Quan sát từ ảnh diagnostic: nhiều nhịp mặt tiền lặp, mảng hông nhà lớn, các góc cầu nhìn dọc chưa đủ chứng minh silhouette từ bên sông; độ tương đồng với phố thật và ánh sáng đêm cần review tiếp. Góc altar có thân cây gần camera che một phần cầu; cần đối chiếu bounds cây/prop trước khi lắp bàn cúng, không tự dời anchor. Reference hai ảnh năm 2010 chỉ hỗ trợ ngôn ngữ phố, không đo hiện trạng năm 2026.

## Chưa kiểm / điều kiện tiếp tục

- Chờ nhóm 3 chốt PR95, `FINALIST_BASE_SHA` và ownership; PR95 có thể đổi spawn/manh mối. Không tự lấy HEAD PR95 làm base chung.
- Chưa sửa địa lý/massing, chưa đổi MAP_VERSION; chưa đo model bounds/height của quầy/bếp/bàn cúng, chưa kiểm toàn tuyến với props/AI đang chạy.
- Chưa có actual Game traversal/camera/flashlight ban đêm, production-browser loop, physical-phone/WAN peer proof, toàn bộ mép sông hoặc mọi hướng tường/pop-in.
- `npm run verify:map` và `verify:streets` hiện vẫn có đường gọi generator mặc định lịch sử. Không dùng chúng để tuyên bố V2 gameplay PASS; suite city và street được gọi tường minh với V2.

## File và tái kiểm

- [Bàn giao/API/6 khu ưu tiên](INTEGRATION.md) · [Reference/licence](REFERENCES.md) · [Survey anchor/bounds/height](evidence/survey.json).
- [Báo cáo native gốc](evidence/baseline-455bf4c/report.json) · [Hash và xác minh raw](evidence/baseline-455bf4c/validation.json) · [Kiểm tra tổng hợp](evidence/checks.json).
- [City CPU](evidence/city-cpu.json) · [Street CPU](evidence/street-city-static.json) · [Facade CPU](evidence/facade-regression.json).
- [Lần capture đầu thất bại](evidence/failed-attempt1.json): đường dẫn model tương đối bị 404, không có số đo được chấp nhận. Fixture đã thêm base URL trước attempt2. Không xóa hoặc gán PASS cho lần lỗi.
- `evidence/executed-harness/` giữ bản harness chính xác đã chạy attempt2. Runner hiện thêm chặn output trong checkout/ghi đè evidence và trả lỗi nếu source thay đổi; không đổi logic render/fixture.

Chạy từ worktree repo trên SSD, CPU trước; chỉ chạy browser khi giữ slot GPU riêng và có điều kiện đo tương đương:

```sh
node tools/finalist-map/audit.mjs
node tools/finalist-map/audit-dynamic.mjs
node tools/finalist-map/verify-evidence.mjs ../finalist-map-artifacts/baseline-455bf4c-attempt2
MAP_BASELINE_OUT=../finalist-map-artifacts/NEW-UNUSED-ATTEMPT node tools/finalist-map/capture.mjs
```

Runner yêu cầu directory mới, source/survey khớp và khóa `../FINALIST_GPU.lock`; không tự phá lock của phiên khác. Bằng chứng ngày 29/11 đã kiểm lại từ file, **không chạy lại native benchmark** ngày 30/11.
