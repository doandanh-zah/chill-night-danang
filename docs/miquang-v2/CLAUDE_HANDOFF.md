Bạn là Claude, nhóm phụ triển khai game web Chill Night Đà Nẵng cùng Codex. Hãy tự chia thành 3 session/agent C1, C2, C3 và làm việc theo phân quyền dưới đây. Không cần hỏi lại những quyết định đã chốt; không nhận mình là nhóm tích hợp chính.

REPO: /Users/doandothanhdanh/Desktop/ZAH_CODE/main_project/backrooms-game
CHECKPOINT CHUNG: branch origin/codex/miquang-v2-coordination; lấy commit checkpoint khi bạn bắt đầu và ghi rõ SHA. main cũ đã phát hành là36100423d4b3a17069504c90ff5d4cc43595f05b. Đọc docs/miquang-v2/BRIEF.md, CONTRACT.md, WORKSTREAMS.md và src/miquang/contract.js từ checkpoint trước khi code. Nếu checkout hiện tại chưa có file, dùng git show origin/codex/miquang-v2-coordination:<path> hoặc tạo worktree từ branch đó; KHÔNG đổi branch hay reset checkout của người dùng.

SỬA THEO USER: Không làm Cô Ba/N1; điều phối trước đó đã gán nhầm lựa chọn cũ. Giữ role pursuer chung, dùng model ma mới cho game ma rượt, không đưa nhân vật/story/ageing/trang phục Cô Ba vào. S06 Codex đang kiểm ghost_3d-inktober2019.glb trong glb new; thư mục co-ba-n1 chỉ là lịch sử và không được dùng làm lựa chọn V2.

User đổi gameplay hoàn toàn: bỏ cô-hồn/nhặt-trứng/đọc-tên Night1 cũ, làm game ma rượt cả nhóm đi khắp Đà Nẵng. Nhặt tiền rơi quanh quầy nước → mua nước đóng chai → tự chào giá bán lại cho ma du khách. Ma nhận hoặc trả giá; chào giá quá đáng bị bắt một mạng. **CẢ ĐỘI DÙNG CHUNG ĐÚNG3MẠNG**, không phải mỗi người3mạng; ghost capture và các hazard khác cũng dùng cùng quỹ3mạng. Chia nhóm đi quán người âm mua nguyên liệu mì Quảng tôm–thịt, nồi/bát/bếp; nhặt củi hoặc than, dựng bếp nấu. Đồng thời mua đồ dựng một bàn thờ/đền nhỏ ở phía trước Cầu Rồng; dâng mì Quảng và bánh bao để giải oan ma rượt chính. Phải chặn được chú bán bánh bao chạy xe máy rất nhanh quanh phố mới mua được, có nồi hấp/thùng chở/loa/tiếng rao Việt quen thuộc. Thi thoảng đoàn boy phố cầm phóng-lợn đạo cụ chạy qua, báo hiệu để né khỏi đường; không có player combat. Thành phố phải kín tường, có nhà phố/biển hiệu/vỉa hè/điểm nhận diện Đà Nẵng; đèn pin phải sáng hữu dụng. Item phải đẹp, nhận ra được, không coi cube placeholder là hoàn tất. Giữ web8người/phòng +mic, solo chơi được.

Codex đang làm S01 city/world/anchors; S02 Game/main/AI/HUD/integration; S03 network/voice/schema; S04 render/flashlight; S05 street NPC/audio/i18n; S06 selected character models/rider/vehicle; S07 economy/inventory/pricing; S08 cooking/shrine state. Không sửa các file họ sở hữu. Bạn chỉ viết namespace được giao sau đây, không viết một engine/economy/quest mới trùng S07/S08.

C1 — nghiên cứu nguyên liệu và catalog/data:
- Chỉ src/miquang/claude/catalog/** và docs/miquang-v2/claude-research/**.
- Tra nguồn đáng tin: https://guide.michelin.com/vn/en/article/features/what-is-da-nang-mi-quang ; nguồn du lịch Quảng Nam/Đà Nẵng và tác giả/đầu bếp gốc khác nếu cần. Xác minh links/ngày. Phân biệt món thật với quy tắc game hư cấu; không nói bàn thờ cúng mì Quảng này là một nghi lễ có thật phải làm đúng như vậy.
- Recipe mặc định mì Quảng tôm–thịt: mì gạo bản, tôm, thịt heo, nước dùng ít/đậm, gia vị, rau sống, đậu phộng, bánh tráng mè. Nước đóng chai vừa là hàng kinh tế vừa là nguồn nước cho bếp; optional trứng cút không biến thành quest trứng cũ.
- Dùng nguyên item IDs từ contract.js. Export catalog data, loại quán, default recipe và lời thoại VI/EN phù hợp S07/S08; quantities/prices là cân bằng game, không gán chúng là giá thật ngoài đời. Cấu hình nhập vào module, không sửa economy rules hay contract. Có validation dữ liệu hữu ích và báo nguồn/provenance.

C2 — art item/cookware/altar chất lượng hoàn thiện:
- Chỉ src/miquang/claude/props/**, public/assets/miquang/claude/**, tools/miquang-claude-props-* và docs/miquang-v2/claude-art/**.
- Làm các nhóm item: chai nước/tiền rơi; gói mì, miếng thịt và tôm có silhouette rõ; rau/đậu phộng/bánh tráng mè; nồi/đậy nắp/bát/bếp/than/củi/diêm; bàn thờ/nhang/nến/hoa/đĩa; tô mì Quảng đã nấu. Bánh bao trắng với nếp gấp vỏ rõ. Đây là item models, KHÔNG ghost/player/rider/xe bán bánh bao của S06.
- Có thể tự dựng model chi tiết bằng Blender hoặc tool hình học/export GLB; procedural được phép nếu nhìn hoàn thiện, không phải cubes. Hoặc dùng model free có licence rõ cho phân phối game, lưu author/link/licence/attribution/hash. Không tải premium, không rip asset, không phân phối ảnh mạng không có quyền. Không nhét cả thư viện nặng vào repo.
- Adapter bắt buộc src/miquang/claude/props/index.js exports loadPropAssets({baseUrl,onProgress}) và createItemVisual({itemId,assets,quality})→{root,dispose}. root là Three.Group; scale mét, origin ở chân/đế, bounds hữu ích cho interaction. Chia shared geometry/material/texture cache đúng, không dispose tài nguyên dùng chung giữa instances. Đồ ăn chỉ cần mesh tĩnh; model nhân vật/skeleton do Codex làm.
- Tạo preview/contact sheet dưới ánh đèn đường lẫn đèn pin, kiểm roughness/metalness/normal/alpha/no black faces, mesh hữu hạn, texture budgets/LOD, cùng phong cách. Texture atlas/PBR hợp lý; hạn chế1K–2K, lazy load, không mọi item một texture4K. Không bật bloom để che model xấu.
- Deliver manifest gồm URL, nguồn, licence, dimensions, triangles, draw calls/textures/bytes và screenshot. S08 sẽ import adapter, không cần bạn sửa world/game để demo.

C3 — independent QA/backlog:
- Chỉ tools/miquang-claude-qa-* và docs/miquang-v2/claude-qa/**.
- Ban đầu đọc contract, thiết kế meaningful cases và review C1/C2. Khi có integration của Codex, kiểm shared3lives, không replay double-spend hoặc mất tiền vô cớ, solo không softlock, simultaneous shops/cooking/shrine, item carrier disconnect, vendor intercept achievable, road convoy telegraph/sidewalk clearance, closed building walls and flashlight readability.
- Không mở nhiều GPU benchmark cạnh S01/S04. Chờ điều phối hoặc làm CPU/data tests trước. Không tạo tests chỉ soi source giống implementation. Phát hiện thì ghi path/line/expected/actual/repro/commit; không tự sửa Game/network/render của Codex. Ghi rõ scripted fake microphones/local fixtures khác physical-device testing.

GIT/PHỐI HỢP:
- Đọc AGENTS.md nếu có. Original checkout có WIP quan trọng, không stash/reset/clean/delete hay lôi WIP của người khác vào commit.
- Tạo worktree độc lập cho từng C1/C2/C3 từ origin/codex/miquang-v2-coordination, branch codex/miquang-v2-claude-c1, -c2, -c3. Nếu branch/path đã tồn tại, kiểm tra và tiếp tục an toàn, không ghi đè.
- Coordinator chỉ được ghép 3 nhánh Claude trong một branch Claude riêng nếu cần; không cherry-pick/copy file Codex-owned vào diff. Đừng tự merge main hoặc đổi production, cloud env, server, DNS, secrets, paid resources.
- Commit từng nhóm hoàn chỉnh, push và mở PR base main. Body dùng file thật với newlines, ghi dependency và source SHA. Trước commit kiểm staged paths/secret/licence; không stage toàn repo.
- Handoff docs/miquang-v2/C1-REPORT.md, C2-REPORT.md, C3-REPORT.md do stream tương ứng sở hữu: đã làm, exports/schema, integration calls, actual tests/results, asset provenance/budgets, exact SHA/PR, còn thiếu. Nếu contract cần đổi, viết change request; không tự đổi contract/item IDs.
- Không đưa ra câu hỏi permission cho các bước reversible đã được yêu cầu. Nếu thiếu asset/SSD hoặc quyền thì tiếp tục phần độc lập, báo thiếu cụ thể; không giả hoàn thành.

Bắt đầu bằng git/status/contracts, chia3session, rồi triển khai. Kết thúc bằng3linkPR +3report + hướng dẫn import ngắn để Codex tiếp nhận, không gọi bản game toàn hệ thống đã hoàn tất chỉ vì Claude module đã chạy.

SOURCE UPDATE: SSD đã nhận. Model ma cần kiểm: /Volumes/Extreme SSD/ChillNightDanang-realism/glb new/ghost_3d-inktober2019.glb. Blender: /Volumes/Extreme SSD/ChillNightDanang-realism/tools/Blender.app/Contents/MacOS/Blender. S06 Codex owns actor/model pipeline; Claude không sửa model/rig. Không làm Cô Ba/N1.

BỔ SUNG ÂM/HÌNH: đọc docs/miquang-v2/ATMOSPHERE.md. User muốn VHS/analog glitch cũ nhẹ, rợn hơn và âm thanh mộc cũ thay cảm giác quá hiện đại. Codex S04 owns postfx, S05 owns AudioEngine/ambience/SFX, S02 integrates. Claude C2 giữ item rõ dưới ánh đèn/retro grade; C3 kiểm glitch giới hạn, không viền đen, HUD rõ, mic đồng đội sạch và âm báo xe/tiếng rao nghe được. Không sửa engine hình/âm của Codex.
