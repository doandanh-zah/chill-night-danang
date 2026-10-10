# APK download + nhận diện từ game — 2026-10-10

Base main: c803e13 (PR #8 đã merge). Branch: codex/gameplay-branding-download.

## Phản hồi và kiểm tra

Người dùng báo bấm tải nhưng không thấy file. Trên tab production đang mở trong Codex, click thật đã lưu APK 1.0.0 vào Downloads và SHA-256 khớp release.json. Trang cũ không hiển thị phản hồi nào sau khi bấm. Chưa tái hiện được lỗi trên thiết bị của người dùng, nên không kết luận nguyên nhân chỉ là giao diện.

## Bản sửa

- APK v1.0.1 / code 2, cùng signing key để nâng cấp bản cũ. Giữ nguyên file v1.0.0 đã public/cache immutable.
- Link HTML tải trực tiếp, download filename rõ; hoạt động khi tắt JS hoặc release.json lỗi. Có thông báo yêu cầu tải, tên file, hướng dẫn Downloads và link dự phòng/mở Chrome từ app chat. Không báo tải thành công chỉ vì click.
- Header attachment có tên file cho APK mới.
- Thay master, favicon, PWA/Apple, launcher/adaptive/monochrome/splash, cover tải và OG bằng cảnh/model thật. OG có URL mới; URL ảnh cũ cũng trỏ nội dung mới. Icon dùng query version để tránh cache cũ.
- Xem design/brand/README.md + capture.json cho seed/camera/nguồn ảnh. Cảnh được dàn camera/nhân vật, icon render vật phẩm với ánh sáng studio, không phải ảnh AI.

## Kiểm chứng local

- Android assembleRelease + lintRelease: PASS, 0 lỗi / 4 cảnh báo kế thừa.
- verify:android: PASS chữ ký/package/version/hash/origin/mute/assets.
- Web production build: PASS.
- verify-android-browser dev: PASS 5 download events + saved files/hash (Android Chrome emulation, desktop, direct fallback, no JS, metadata lỗi), 375 px, menu 844×390, background/foreground audio và input.
- verify-android-browser production build preview: xem ANDROID_DOWNLOAD_FIX_VERIFICATION.json.
- Không sửa gameplay hay WIP của checkout chung.

## Giới hạn

Chưa có điện thoại/emulator Android để xác nhận cài APK, native WebView, hộp thoại OS, FPS hoặc voice thật. Chromium emulation không phải bằng chứng Android vật lý. Không đảm bảo mọi trình duyệt nhúng trong ứng dụng chat hỗ trợ download; trang hướng dẫn mở Chrome và cung cấp URL APK.

Preview Vercel READY; APK HTTP 200, đúng MIME/attachment filename/size/release metadata. PR: https://github.com/doandanh-zah/chill-night-danang/pull/9.
