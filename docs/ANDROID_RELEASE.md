# Android / favicon / social preview — 2026-10-10

## Bản phát hành

- Game production: https://chillnight.thezah.space/
- Trang tải: https://chillnight.thezah.space/android/
- APK: https://chillnight.thezah.space/android/chill-night-danang-1.0.1.apk
- Package `space.thezah.chillnight`, v1.0.1 / code 2, Android 8.0+ (min SDK 26, target 36).
- Đây là Android WebView shell mở production qua HTTPS. Gameplay/assets tải từ domain; cập nhật web có hiệu lực khi mở lại app. Cần Internet, không phải bản offline.
- Release signing certificate SHA-256: `24cb1bdda6bbffcfe46490ed80f7b93a9447efc7773510f1d9955bad82eb16aa`.
- Dung lượng và hash APK lấy trực tiếp từ `public/android/release.json`; `npm run verify:android` xác nhận lại bằng file thực tế.

## Bộ nhận diện

- Favicon ICO (16/32/48), PNG, Apple touch 180, PWA 192/512 và maskable.
- Android launcher 5 mật độ, adaptive/round/monochrome; splash Android 12+ và loading/offline screen.
- Open Graph/Twitter dùng ảnh JPEG 1200×630 và URL tuyệt đối ở HTML ban đầu, trên cả game và trang Android.
- Master và nguồn chụp: `design/brand/README.md` + `capture.json`. Ảnh share chụp cảnh Cầu Rồng/nhân vật ma thật với hậu kỳ của game; icon render đúng hoa đăng trong quest. Camera/nhân vật được dàn để chụp, icon dùng ánh sáng studio. Không dùng ảnh AI.

## Native behavior

- Sensor landscape, immersive full screen, chừa display cutout, không tạo lại Activity khi xoay máy.
- JavaScript + local storage; không JS/native bridge, không file/content access, không mixed content/cleartext.
- Chỉ origin `https://chillnight.thezah.space` được điều hướng trong WebView. Link web ngoài domain mở trình duyệt; scheme khác bị chặn.
- Micro là tùy chọn. Chỉ chấp nhận audio capture do production yêu cầu và chỉ sau quyền Android; không xin camera. Mute preference được giữ khi app ra nền/quay lại.
- Ra nền: bỏ trạng thái touch còn giữ, tắt track micro và suspend AudioContext; không chủ động pause networking timer của host. Android vẫn có thể hạn chế/kill app nền; không cam kết phòng tiếp tục hoạt động vô hạn khi host ra nền.
- Lỗi trang chính/HTTP/TLS hoặc renderer chết: màn hình thử lại. TLS lỗi luôn hủy, không bỏ qua chứng chỉ.
- Back có xác nhận thoát. API 33+ dùng OnBackInvokedDispatcher; override onBackPressed chỉ phục vụ 26–32.

## Build lại

```sh
npm ci
npm run android:apk
npm run verify:android
npm run build
```

Java 21, Android platform 36/build-tools 36.0.0, Gradle 8.13 + AGP 8.13.2 được pin. Gradle distribution có SHA-256 trong wrapper. Đặt `JAVA_HOME`, `ANDROID_HOME`, `GRADLE_USER_HOME` nếu không dùng cấu hình macOS mặc định của script.

Signing key nằm ngoài Git tại `~/.local/share/chill-night-danang/android-signing/` (hoặc `CHILLNIGHT_SIGNING_DIR`). **Chủ dự án cần backup riêng thư mục này** để ký các bản nâng cấp cùng package. Không đưa JKS/password vào repo, Vercel hoặc chat. Script dùng release key riêng, không dùng Android debug key. Lần cập nhật sau tăng versionCode/versionName, tạo APK có tên mới; không ghi đè file đã phát hành vì URL APK được cache immutable.

## Kiểm chứng và giới hạn

- `assembleRelease lintRelease`: pass; lint còn cảnh báo về phiên bản Gradle mới, backup Android 12, orientation và folder qualifier. Không có lint error.
- `verify:android`: chữ ký v2, package/version/SDK, không debuggable/camera, SHA-256/size, allowlist origin (bao gồm URL giả mạo), lifecycle mute, kích thước favicon/OG/manifest.
- Web build + verify-map + verify-quest-logic; browser low-quality full win/replay; solo (physical route + touch), coop và ghost đều pass trên branch này.
- UI trang tải kiểm tra ở 375 px và desktop; game menu ở 844×390. Harness mới thực sự bấm nút, nhận download event, lưu file rồi kiểm size/SHA-256: Android Chrome emulation, desktop, link dự phòng, không JavaScript, release.json lỗi.
- Trang hiển thị phản hồi sau khi bấm, tên APK và hướng dẫn Downloads/mở Chrome từ app chat. Phản hồi chỉ xác nhận yêu cầu tải, không đoán rằng file đã được lưu.
- Browser harness dùng Chromium desktop emulation. Không có Android device/Android emulator kết nối; chưa chứng minh cài/chạy WebView, OS permission dialog, FPS hoặc voice nhiều máy Android thật.

Nguồn API: [Android WebView](https://developer.android.com/develop/ui/views/layout/webapps/webview), [PermissionRequest](https://developer.android.com/reference/android/webkit/PermissionRequest), [Android 16 orientation và ngoại lệ game](https://developer.android.com/about/versions/16/behavior-changes-16).

## Git / deployment

PR #8 đã merge ở `c803e13`. Bản sửa branding/download ở branch `codex/gameplay-branding-download` dựa trên commit này, không sửa WIP ở checkout chung. Xem `ANDROID_DOWNLOAD_FIX.md` cho kiểm chứng riêng của bản sửa. Các JSON verification v1.0.0 là snapshot lịch sử, không phải bản phát hành hiện tại.
