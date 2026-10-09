# Chill Night Danang — bộ nhận diện

Tạo mới bằng built-in imagegen ngày 2026-10-10. Đây là illustration quảng bá, không phải ảnh chụp gameplay hay tư liệu địa lý. Master được giữ trong design/brand; scripts/generate-brand-assets.mjs chỉ xuất kích thước, định dạng và mask launcher từ master.

## Icon prompt

Use case: logo-brand. Asset type: finished square Android game app icon and favicon master, 1024x1024. For CHILL NIGHT DANANG, a Vietnamese nighttime co-op ghost horror game with story The Last Ferry. A single ivory paper lantern hangs in near-black midnight navy, amber light revealing a very subtle long-haired ghost face inside its folded paper. Bold iconic silhouette, central lantern occupies about 58% of square width inside circular adaptive-icon safe zone, thin amber hanging cord, tiny red tassel, restrained teal mist underneath. Premium eerie graphic illustration with strong legibility at 32px, crisp silhouette and simple shapes, atmospheric but no fine scenery. Full bleed opaque navy background #070a12 extending to all edges; no rounded corners, no border, no lettering, no watermark. Beautiful hand-painted light and paper texture in the lantern, dark and unsettling, not cartoon cute.

## Share cover prompt

Use case: ads-marketing. Asset type: finished horizontal social link sharing cover for CHILL NIGHT DANANG browser horror game, 1200x630 aspect ratio. Cinematic illustrated night on the Han River in Da Nang: distant glowing amber Dragon Bridge low on horizon, wet stone riverside in foreground, a single hanging amber paper lantern at right with faint long-haired ghost face within its paper, thin teal fog against near-black midnight navy #070a12, eerie VHS film grain. Large excellent readable condensed cream typography on the left with exact text 'CHILL NIGHT', smaller widely spaced 'DANANG' below, tiny red recording dot and '2:00 AM' near top left. Lower left small exact text 'CHUYẾN ĐÒ CUỐI'. Hierarchy: title dominates left half, lantern right third, bridge distant backdrop. Sophisticated indie horror game key art, cinematic strong contrast, restrained palette, no gore, no devices, no app store badges, no extra text, no border, no watermark. Keep all typography within 8% canvas safe margins. Promotional illustration, not a gameplay screenshot.

## Đầu ra

- public/favicon.ico: 16, 32, 48 px.
- public/brand/icon-{16,32,48,180,192,512}.png; icon-maskable-512.png.
- public/brand/share-chill-night.jpg: 1200×630, Open Graph/Twitter.
- Android launcher đủ 5 mật độ, adaptive icon và monochrome, splash Android 12+.
- Không dùng ảnh bên thứ ba hoặc đổi asset gameplay.
