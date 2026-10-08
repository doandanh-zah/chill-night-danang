# Giao việc cho người/agent B — truyện, nhiệm vụ và phương tiện

Bạn phụ trách **nửa B** của Chill Night Danang. Đọc `HANDOFF.md` và
`docs/WORK_SPLIT.md` trước; xem trạng thái hiện tại trong `docs/DANANG_MAP.md`.
Repo: `/Users/doandothanhdanh/Desktop/ZAH_CODE/main_project/backrooms-game`.
Branch nguồn: `codex/danang-real-map`. Runtime đã kiểm chứng `e2bc7f1`,
phân công đã commit `4c22c8d`.
**Bắt đầu từ commit cập nhật bộ prompt A/B mà chủ dự án gửi**, có đủ code và docs;
không checkout riêng mốc runtime cũ. Kiểm tra `git status`, `git log` và AGENTS.md
nếu có trước khi sửa. Giữ WIP của nhóm khác.

Agent A đang phụ trách ánh sáng/map/model nơi thờ tự/hiệu ứng bóng ma/âm kinh dị.
Bạn phụ trách **nghiên cứu truyện VN–Đà Nẵng, cốt truyện, quest graph, item/tiền,
thuê và lái xe đạp, host/co-op và UI gameplay**.

Hãy xây một vòng chơi hoàn chỉnh có câu chuyện và hành động đa dạng, thay cho
thắp nhang 6 lần. Tuyến mẫu: tìm túi đồ/manh mối gần spawn → tiền rơi gần máy/quầy
bán nước → bỏ tiền vào trạm thuê xe → đạp tới nhiệm vụ xa → tìm danh tính/trả lại
vật kỷ niệm/giải quyết nghi lễ → kết thúc có lý do. Đây là gợi ý để bạn phát triển,
không phải truyện có thật hoặc kịch bản đã chốt. Nghiên cứu nguồn, phân biệt lời
đồn, truyện dân gian, tín ngưỡng và hư cấu; viết story bible/quest graph trước khi
thay vòng chơi. Đừng đổi tên 6 bàn thờ thành 6 quest giống nhau.

Bạn được sửa các file B trong WORK_SPLIT: Game/Level/Player/MonsterAI/config,
input/navigation/drops/net/voice, HTML/CSS/i18n, DESIGN/README và module/test/docs
mới cho quest/inventory/vehicle. **Không sửa** World/main/lighting/city/landmark/
audio/characters/postfx của A. Module hình xe/trạm/máy bán nước thuộc bạn; xuất
hàm dựng/update và gửi hook hẹp để A gắn vào World. Gửi yêu cầu footprint model
nghi lễ và quest-stage trigger cho A; giữ placeholder/âm cũ trong lúc đợi.

Host phải quản lý quest, tiền, item, xe/người lái; chống nhặt/thanh toán trùng,
đồng bộ snapshot, xử lý chết/disconnect, tránh softlock và version không tương
thích. Xe cần PC/touch, phanh/rẽ/va chạm/ramp, lên/xuống/đỗ an toàn. Vật phẩm nhiệm
vụ phải có lý do và prompt rõ; map chỉ chỉ dẫn điều đã biết. Đặt nhiệm vụ xa theo
đường đi, không dời landmark thật tới vị trí giả quanh Cầu Rồng.

Giữ 1:1, seed deterministic, `heightAt`, placement ngoài tường/nước, credits,
âm lượng/mute hiện có. Không reset/clean/stash hay stage file của A. Nếu cùng
checkout, không tự đổi branch; nếu riêng checkout/worktree, dùng branch riêng
(gợi ý `codex/danang-gameplay-story`) từ mốc chung. Chưa deploy. Asset/data mới
ngoài OSM đã được phép tải cần hỏi chủ dự án theo HANDOFF; có thể nghiên cứu web
và dựng procedural bằng tài nguyên hiện có.

Tạo test riêng prefix B thay vì sửa test dùng chung của A. Kiểm chứng chuỗi chơi
solo và hai browser context PeerJS, tiền/đồ/xe đồng bộ, duplicate requests,
death/disconnect, đi và đạp thật qua collision, UI touch. Ghi rõ phần phải teleport,
phần chưa thử trên thiết bị thật; đừng gọi source-only là E2E.

Bàn giao commit/diff và danh sách file, story/quest graph, schema/API/hook mà A
cần gắn, kết quả kiểm tra và giới hạn còn lại. Làm việc theo phạm vi B để A có thể
build map và kinh dị đồng thời, sau đó A tích hợp và kiểm chứng toàn game.
