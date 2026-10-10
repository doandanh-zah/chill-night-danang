# Vào phòng giữa các mạng — 2026-10-10

Base main 5206a22, branch codex/fix-room-join. Không sửa WIP checkout chung.

## Lỗi đã xác nhận

- Người dùng gặp lỗi trên các nền tảng khi host/client khác mạng Wi-Fi/4G/5G.
- PeerJS 1.5.5 dùng Google STUN + TURN eu-0.turn.peerjs.com/us-0.turn.peerjs.com mặc định. Cả hai TURN hostname không còn phân giải DNS trong lần kiểm tra này.
- Browser ép iceTransportPolicy=relay với cấu hình cũ: 0 relay candidate; ICE error 701 TURN host lookup received error. Snapshot raw/verification/turn-before.json (local, ignored).
- Một thử nghiệm public OpenRelay static auth cũng không lấy được relay candidate. Không đưa dịch vụ test hoặc cấu hình chưa kiểm chứng vào production.
- UI cũ gộp mọi lỗi vào 'Kiểm tra mã', join() chỉ chờ data channel mở (chưa chờ host chấp nhận), có thể ghi đè roster đã nhận, không có cancel và không ngăn nhiều lần click tạo peer chồng nhau.

## Bản sửa

- src/rtc-config.js lấy credential tạm từ /api/ice, giữ STUN/direct fallback để LAN không phụ thuộc relay; bỏ TURN mặc định đã chết. Cấu hình Peer dùng chung cho game data và voice.
- api/ice.js cấp credential Cloudflare TURN TTL 2 giờ. TURN API token ở server, không phải VITE_*, không vào bundle/client response/log. Method/origin guard, cache no-store, best-effort per-instance burst limit; không thay thế quota/budget ở provider.
- Join chỉ thành công sau lobby hợp lệ (gameplay/map version), reject full/started/version giữ đúng lý do, timeout 30 giây cho handshake.
- Có progress/hủy kết nối, chặn click trùng, abort cả setup/handshake; callback cũ không tác động peer mới. Giữ roster đầu tiên từ host.
- Message phân biệt phòng không tồn tại, signalling lỗi, relay thiếu/lỗi, mạng chặn, browser thiếu hỗ trợ, room full/started/version.
- Menu title cuộn được ở màn hình ngang ngắn khi thông báo dài.
- Không đổi quest/map schema, không tăng GAMEPLAY_VERSION; APK vẫn mở bản web mới từ production, không cần rebuild native.

## Cấu hình còn cần cho khác mạng

Project Vercel hiện chưa có TURN env. Cần chủ tài khoản tạo Cloudflare Realtime TURN key và lưu **hai biến server-side** ở Vercel project chill-night-danang:

- TURN_KEY_ID
- TURN_KEY_API_TOKEN

Không đưa token vào chat/Git/frontend. Có thể nhập trực tiếp bằng `vercel env add <NAME> production --scope lilzahs-projects` hoặc Vercel Dashboard → Settings → Environment Variables. Cấu hình preview riêng để test trước. Local dev dùng .env.local (ignored), restart Vite. Không bật gói trả phí hay tạo billing tự động.

Sau khi có key: deploy preview, chạy verify-room-join với RELAY_ONLY=1; bắt buộc selected candidate-pair local=relay và remote=relay. Test real voice relay và round/start, rồi deploy/merge và test lại domain. Chưa có key thì không được báo lỗi khác mạng đã sửa xong.

## Kiểm chứng

- node tools/verify-room-ice.mjs: mocked provider API; kiểm credential expiry, không rò API token, method/origin/rate guard, upstream fail, STUN fallback và cancel. Không chứng minh provider live.
- tools/verify-room-join.mjs: real PeerJS/WebRTC + UI host/client độc lập, direct room, missing code → retry, started reject, cancel → retry; route inject test handles chỉ trên dev, không ship production.
- tools/verify-party-peerjs.mjs: regression 8 context/voice/cap/version/round.
- Physical Wi-Fi↔4G/5G và Android APK chưa kiểm chứng.

Nguồn: [PeerJS NAT/TURN](https://peerjs.com/client/faq), [Cloudflare TURN credentials](https://developers.cloudflare.com/realtime/turn/generate-credentials/), [OpenRelay](https://www.metered.ca/tools/openrelay/).

Local checks PASS: web build, server credential unit checks, direct join/retry/cancel/started, missing-relay UI (forced relay), 8-context party/voice regression, APK download/menu/lifecycle. Preview endpoint deployed and correctly returns HTTP 503 relay-not-configured until server env is supplied. No production deploy or cross-network-success claim.
