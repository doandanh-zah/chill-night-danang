# Map finalist — gói khảo sát cho nhóm 3

Trạng thái: **pre-base preparation**, chưa phải bàn giao cuối ngày 4. Reference SHA `455bf4cf8f4c324c535d787e370eaebe2ef42ef9`. `FINALIST_BASE_SHA` và xác nhận bàn giao ownership map chưa nhận được. Không có runtime diff, không đổi anchor, version, dữ liệu bản đồ hoặc giao thức.

## Đường dẫn và ranh giới

Worktree SSD: `/Volumes/Extreme SSD/06_Working/chillnight/finalist-map`, branch `codex/miquang-v2-finalist-map-prep`. Repo bare riêng: `../finalist-repository.git`. Sparsebundle và mọi WIP cũ giữ nguyên; lần tiếp tục buổi tối APFS không mount được cả chế độ chỉ đọc, nên không dùng checkout cũ làm nguồn.

Đã đọc `BRIEF.md`, `CONTRACT.md`, `INTEGRATION-STATUS.md`, `WORKSTREAMS.md` ở nhánh tham chiếu; không thấy `AGENTS.md` trong checkout hoặc các thư mục cha đã khảo sát. `WORKSTREAMS.md` hiện vẫn ghi S01 sở hữu city/map, S05 sở hữu frontages/textures/street và S04 sở hữu culling/postfx. Cần nhóm 3 xác nhận chuyển ownership trước runtime. Không tự sửa Game/main/network/actors/audio/postfx, không merge/deploy, không mở agent.

## Anchor/API hiện tại — không có API runtime mới

- `generateMiquangLevel(seed)` từ `src/level.js`; không dùng generator mặc định lịch sử.
- `buildMiquangAnchors(level)` từ `src/miquang/city/anchors.js` giữ nguyên envelope của CONTRACT: shops, cashSites, tourists, kitchenSites, altar, vendorRoute, convoyRoutes, safeRespawns.
- `buildMiquangFuelAnchors(level, anchors)` từ `src/miquang/city/fuel.js` là export riêng, không chèn field mới vào envelope.
- `createMiquangWorldQueries(level)` từ `queries.js`: `canMove`, `lineOfSight`, `escapeFor`; callback host local, không serialize qua peer.
- Tọa độ mét, x đông/z nam/y lên. `heightAt(x,z)` là profile cao độ gameplay; `visualHeightAt(x,z)` cho prop trên nền vẽ. Không thay thế hai API cho nhau ở network.

`evidence/survey.json` chứa nguyên bản anchors, 34 record gồm ground/surface Y, approach, bounds chừa chỗ và path nối từ spawn, 9 camera có tọa độ cố định và 6 khu đề xuất. **Bounds này là vùng chừa chỗ đã có, không phải AABB model quầy/bếp/bàn cúng.** Chưa có height/vertical clearance đo từ props thực tế; nhóm chủ prop cần cung cấp mesh bounds/footprint để nghiệm thu trên Game. `original` giữ nguyên dữ liệu runtime; `key: altar` trong tài liệu chỉ là khóa khảo sát, không thêm ID giao thức.

Vendor route và convoy là polyline **mở**: đảo chiều/phanh ở cuối, không nối last→first. Giữ route 21/119/371 điểm và heightAt trên cầu. Chưa đổi điểm nhiệm vụ; mọi đề xuất đổi tọa độ cần nhóm 3 và chủ gameplay chốt trước.

## Sáu khu ưu tiên đề xuất

1. Xuất phát và quầy nước Bạch Đằng: nhịp tầng trệt/mái che, bó vỉa và tầm nhìn sông.
2. Quầy nguyên liệu Trần Phú: chiều sâu ngưỡng cửa và khối nhà phố kín.
3. Quầy dụng cụ bờ tây: sửa silhouette mái, khoảng trống tiếp cận.
4. Chân cầu tây, bếp và bàn cúng: apron, mép sông, chân cầu/ramp và điểm tương tác.
5. Chân cầu đông, nước và bếp: quan hệ phố–ramp, lối đi bên đường vendor.
6. Quầy nguyên liệu bờ đông: mặt tiền có phân cấp và tuyến nối liên tục.

Bounds và danh sách building ID/height/basis của từng khu trong survey. Các điểm nhiên liệu/đồ cúng/quầy khác giữ khối kín đơn giản và đường tiếp cận; không làm kỹ toàn thành phố trong một tuần. Rectangle bao vùng là phạm vi review, không phải đề nghị gộp thành mesh. Toàn bộ 1600 × 1200 m vùng chơi giữ liên tục; xa dùng khối kín đơn giản/LOD và skyline. Không mở rộng tuần này.

## Hook hẹp cần nhóm chủ file cung cấp

- S02/nhóm 3: sau khi chốt PR95, xác nhận spawn/manh mối và xuất snapshot anchor/prop collision đã lắp trong Game. Nếu cần thêm diagnostic production hook, thống nhất schema chỉ đọc và giữ sau cờ QA; chat map không tự sửa main/Game.
- S05: xác nhận footprint quầy và route vendor/convoy trên base mới; nhận đề xuất façade qua data/API nếu cần sửa frontages/textures, không giẫm file.
- S04: số liệu draw/material/chunk để chọn tối ưu; mọi thay đổi culling/postfx hoặc pooled light do chủ file thực hiện. Không thêm đèn/bóng cho từng cột.

## Trình tự đến cuối ngày 4

Ngày 1: baseline reference, khảo sát, license, khóa anchor/ownership. Khi có base chung, tạo nhánh runtime từ **đúng FINALIST_BASE_SHA**, mang theo tooling/docs qua commit preparation; đo lại baseline nếu PR95 đổi source/camera/props.

Ngày 2: chỉnh hình học và khối kín trong sáu khu, giữ tọa độ tương tác/footprint collision; ghi phần ước lượng. Ưu tiên giảm draw/material dư đã đo, giữ chunk culling.

Ngày 3: swept collider/river/ramp/bridge, approach và route street; production build, kiểm đường đi và quay camera liên tục cùng điều kiện, phối hợp prop bounds từ nhóm 3.

Ngày 4: PR vào nhánh tích hợp được nhóm 3 chỉ định; file list, paired before/after, số đo raw+summary, anchor/API, lỗi còn lại, PASS/FAIL/NOT RUN. Không tự merge main/deploy. Chưa có base/ownership không tự bỏ gate để kịp lịch.
