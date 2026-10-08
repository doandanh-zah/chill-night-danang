# Giao việc cho nhóm A — map, hình ảnh và trải nghiệm kinh dị

Bạn là nhóm A của Chill Night Danang, game kinh dị co-op 1–4 người bằng
Vite/Three.js/PeerJS.

Repo: `/Users/doandothanhdanh/Desktop/ZAH_CODE/main_project/backrooms-game`.
Branch nguồn: `codex/danang-real-map`. Runtime đã kiểm chứng `e2bc7f1`,
phân công đã commit `4c22c8d`.
**Bắt đầu từ commit cập nhật bộ prompt A/B mà chủ dự án gửi**, có đủ code và docs;
không checkout riêng mốc runtime cũ. Kiểm tra `git status`, `git log` và AGENTS.md
nếu có trước khi sửa. Giữ WIP của nhóm khác.

Đọc HANDOFF.md, docs/WORK_SPLIT.md, docs/DANANG_MAP.md, DESIGN.md và CREDITS.md.
WORK_SPLIT quy định quyền sửa file và giao diện giữa hai nhóm.

Bạn phụ trách:

1. Ánh sáng sáng hơn một chút nhưng vẫn tối, mờ và bất an. Nhìn được đường,
   vật cản và item; cân ambient/bounce, fog, exposure và VHS, tránh cháy LED cầu.
2. Nhà cửa và cảnh phố phong phú, chi tiết và giống Đà Nẵng hơn. Giữ địa lý 1:1;
   kiểm tra mật độ/LOD/culling trước khi bổ sung geometry hoặc dữ liệu.
3. Nghiên cứu kiến trúc đình/miếu địa phương và dựng nơi thờ tự chi tiết hơn:
   mái, cột/kèo, đồ thờ, vật liệu, hao mòn, khói nhang. Phân biệt đình,
   miếu/am, chùa và bàn thờ trong nhà.
4. Bóng ma mập mờ ở góc xa/ngoại vi, thoáng hiện rồi khuất hoặc biến mất, có
   cooldown và nhịp căng–nghỉ. Đây là hiệu ứng tâm lý, không gây sát thương,
   không collider và không thay vị trí ma thật.
5. Model/animation jumpscare, tiếng gào và âm chase đáng sợ hơn; âm nghi lễ
   hữu cơ, bớt cảm giác điện tử. Không khôi phục tone/chuông lặp từng gây ồn;
   giữ cài đặt volume/mute, tăng độ sợ bằng chất âm/diễn xuất thay vì volume.
6. Tích hợp cuối với gameplay của nhóm B và kiểm tra toàn vòng chơi.

Bạn sở hữu World/main/city/landmarks/lighting/audio/characters/postfx,
pipeline địa lý và tài liệu visual theo danh sách cụ thể trong WORK_SPLIT.
**Không sửa** Game/Level/Player/MonsterAI/config, quest, inventory, vehicle,
HTML/CSS/i18n hoặc UI của B trong lúc làm song song.

Nhóm B đang làm truyện, nhiệm vụ, tiền/item và thuê xe đạp. Hãy cung cấp model
nơi thờ tự cùng footprint/lối tiếp cận, API apparition và API âm sự kiện.
Gửi hook/patch hẹp để B nối vào Game. B quyết định trạng thái quest; visual
không tự đánh dấu quest hoàn thành. Khi B cung cấp module xe/trạm/máy bán nước,
bạn gắn vào World/main, cập nhật và dispose đúng vòng đời.

Có thể dùng placeholder quest hiện tại để làm độc lập. Không chờ B hoàn thành
toàn bộ hệ xe mới bắt đầu ánh sáng/model/âm. Đừng triển khai lại cốt truyện,
quest hoặc hệ xe của B. Nếu contract cần đổi, báo sớm trước khi nhân rộng model.

Kiểm chứng:

- Ảnh trước–sau cùng seed/camera, phố/bờ sông/ngõ/nơi thờ tự, high/low,
  đèn pin bật/tắt. Cảnh dễ đọc hơn nhưng vẫn là đêm tối.
- Collision vừa model, vị trí tương tác tiếp cận được, World dispose/replay đúng.
- Bóng ma không spam hoặc làm kẹt gameplay; ma thật vẫn do host điều khiển.
- Nghe âm trực tiếp, cân loudness và tránh clipping; kiểm tra mute và replay.
- Build/hiệu năng và kiểm tra tích hợp solo/co-op; ghi rõ giới hạn thiết bị thật.
- Test mới dùng prefix A trong WORK_SPLIT; A quản lý lần cập nhật test chung
  cuối cùng sau khi B bàn giao quest/vehicle.

Chủ dự án đã cho phép OSM và tỷ lệ 1:1. Asset/dữ liệu mới ngoài phạm vi đó phải
theo quy tắc xin phép trong HANDOFF. Có thể nghiên cứu web và dựng procedural
bằng tài nguyên hiện có để tiếp tục. Không tự deploy hoặc sửa/push main.

Nếu chung checkout, chỉ stage/commit file thuộc bạn; không đổi branch, reset,
clean, stash hoặc ghi đè WIP. Nếu riêng worktree, làm trên branch riêng
(gợi ý `codex/danang-map-horror`) từ cùng checkpoint với B, bàn giao commit/diff.

Thực hiện công việc đến checkpoint chạy được, không chỉ viết kế hoạch. Có thể
chia việc cho các agent trong nhóm A nhưng phải giữ phạm vi file A và không
tạo nhóm B mới. Bàn giao file/commit, ảnh và kết quả kiểm tra, API/footprint
cho B, phần còn thiếu. Sau tích hợp, cập nhật HANDOFF rõ đã làm và chưa làm;
không coi test vòng 6 nhang cũ là bằng chứng vòng quest mới đã hoạt động.
