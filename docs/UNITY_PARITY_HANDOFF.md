# Bàn giao cho Codex: đưa bản web về đúng bản Unity

Ngày viết: 09/11/2026. Mục tiêu: bản web chơi cùng một câu chuyện, cùng luật, cùng lời thoại với bản Unity "Đêm Rồng Tắt Lửa" (용의 불이 꺼진 밤).

Phạm vi: **Prologue + Đêm 1** (Bờ Tây sông Hàn). Các màn sau chưa làm ở cả hai bản, chỉ có trong brief.

## 1. Đọc gì trước

| File | Dùng để làm gì |
|---|---|
| [unity-parity/STORY_BRIEF.md](unity-parity/STORY_BRIEF.md) | Brief thiết kế của chủ dự án, xuất từ Claude Doc. Có quy tắc văn hoá và art direction. Phần ngoài Đêm 1 chỉ để tham khảo. |
| [unity-parity/night1-strings.json](unity-parity/night1-strings.json) | 110 khoá thoại vi/en/ko của Đêm 1. Dùng nguyên văn, không tự viết lại. |
| [unity-parity/ref/QuestState.cs.txt](unity-parity/ref/QuestState.cs.txt) | Luật Đêm 1: stage, toạ độ, seed, Validate/Apply. Nên port gần như 1:1. |
| [unity-parity/ref/GameManager.Night.cs.txt](unity-parity/ref/GameManager.Night.cs.txt) | Màn show, blackout, nhìn ma trứng, ngất, gọi tên, Sổ Tên. |
| [unity-parity/ref/CastView.cs.txt](unity-parity/ref/CastView.cs.txt) | Cách dựng nhân vật đêm. |

**Độ tin cậy của `ref/` và `night1-strings.json`:** ổ SSD chứa project Unity đang rút, nên các file này được dựng lại từ lịch sử làm việc của phiên Unity. Chúng đúng về cấu trúc và luật, nhưng có thể thiếu vài sửa nhỏ ở vòng cuối. Khi có mâu thuẫn, các con số trong tài liệu này được ưu tiên, vì chúng lấy từ báo cáo bàn giao cuối của từng vòng.

Project Unity thật: `/Volumes/UnityEditors/Projects/ChillNightDanang`, commit mới nhất `ce0e0b3`. Cắm SSD Extreme rồi chạy `hdiutil attach "/Volumes/Extreme SSD/01_Apps/UnityEditors.sparsebundle"`.

## 2. Tình hình bản Unity

- Unity 6000.3.27f1, phiên bản game 0.6.0, Android (IL2CPP arm64) và Windows. Dự thi Korea Game Week 2026, hạn nộp 11/11/2026.
- Đã xong: Prologue + Đêm 1 đầy đủ, 3 ngôn ngữ, 2 chế độ, co-op LAN, hoàn thiện hình ảnh.
- Đã kiểm: self-test trong editor 34/34 ở `ce0e0b3`; 35 kiểm tra khi chạy player (solo, tiếng Hàn, 2002×900, demo); LAN trên hai instance Mac; bản `9b69de2` chạy trên điện thoại Seeker, 59 fps khi đi bộ ở mức Low.
- Chưa kiểm: `ce0e0b3` trên điện thoại, mức Medium/High trên điện thoại, LAN có điện thoại, bản Windows trên máy Windows thật.
- Việc nộp còn lại, không phải việc của Codex: quay lại trailer và tải cả gói lên Google Drive. Bản web hiện không nằm trong gói nộp.

## 3. Toạ độ dùng chung

Toạ độ game Unity chính là toạ độ web, vì thành phố được xuất từ web (`tools/export-unity.mjs`). Đã đối chiếu: `dragonFrame()` của web cho `zc = 594.354`, `deckX0 = 491.842`, `deckX1 = 1081.515`, khớp số Unity.

Unity đổi trục khi vẽ bằng (x, y, -z). Web giữ nguyên (x, z). Vì vậy mọi toạ độ dưới đây dùng thẳng được.

| Tên | x, z |
|---|---|
| Chỗ xuất hiện `SPAWN` | 470.9, 562 |
| Chỗ ngắm cầu `VIEW` (bán kính 9 m) | 482, 640 |
| Tầm nhìn thoáng ra đầu rồng | 494, 628 |
| Số 15 đứng `SAJA_AT` | 462, 612 |
| Quán đèn cam `STALLS` (quán 0 là cô Ba) | 450, 548 · 452, 436 · 452, 324 |
| Đầu rồng (y = 23.5) | 1054.4, 585.8 |

Danh sách vị trí cô hồn (`CLUE_POOL`), tuyến ma trứng (`PATROL_POOL`) và điểm thả đèn (`quest.release`) nằm trong `QuestState.cs.txt`.

## 4. Luật Đêm 1

Thứ tự stage: `prologue → dark → seek → lantern → call → dawn`. Mức đe doạ: 0, 1, 2, 3, 5, 0.

Quest web hiện tại dùng `arrive → home → bike → search → shrine → call → release → dawn`. Phải thay toàn bộ. Khung Validate/Apply của `src/quest.js` giống Unity nên giữ được.

1. **Prologue.** 20:55, xuất hiện ở `SPAWN`. Đến `VIEW`, hoặc sau 75 giây, thì show bắt đầu và đồng hồ là 21:00.
2. **Show thất bại** (dài 21 giây, có nút bỏ qua khi chơi một mình):
   - t = 2.5 đến 8.5: máy quay cận đầu rồng, nhìn ngang từ bờ, 58 → 45 m, ống kính 30°, nhìn trước mõm 9 m.
   - t = 4: rồng phun ba đợt yếu dần, ở +0.2, +1.15, +1.95 giây, từ +2.3 giây chỉ còn khói đen. Phụ đề `show_2`.
   - t = 8.5 đến 13.3: cảnh rộng, LED tắt từ đầu xuống đuôi (x ≈ 1081.5 về 491.8, mép mềm 2 m). Phụ đề `show_3`.
   - t = 14: cả thành phố tắt điện, sương đặc gấp 2.4 lần.
3. **Dark.** Số 15 đứng đầu cầu nói `saja_1`. Có thời gian ân hạn trước khi ông ta đi săn. Mục tiêu: chạy tới quán cô Ba (trong 4.5 m).
4. **Seek.** Hỏi 3 cô hồn, giữ nút 2 giây, trong 2.6 m. Ba cô hồn cho tên, kỷ niệm, món ăn của vong.
5. **Lantern.** Về lấy đèn hoa đăng ở quán cô Ba. Ra mép sông, giữ 2.5 giây để thắp (trong 3.4 m).
6. **Call.** Bóng không mặt hiện lên, Số 15 săn công khai. Người cầm đèn chọn 1 trong 3 tên. Sai thì mất một hơi, Số 15 nghe thấy, bảng chọn mở lại.
7. **Dawn.** Vong có lại khuôn mặt, đốm lửa nhỏ ở đầu rồng, trời sáng dần trong 7 giây, thẻ kết hiện ở giây 8.6 (`ending_winTitle`, `ending_win`, dòng `soTen`).

**Hơi thở.** Mỗi người 3 hơi. Nhìn thẳng ma trứng mất một hơi. Hết hơi hoặc bị Số 15 bắt thì ngất, tỉnh ở quán gần nhất, đầy hơi. **Không ai chết hay bị loại.** Số 15 không vào vùng đèn của quán (6 m).

**Nhìn ma trứng.** Tính khi tâm nhìn lệch dưới 13° và có đường nhìn thẳng. Đủ thời gian thì mất hơi, rồi có 3 giây nghỉ. Cạnh màn hình lạnh dần để báo trước, không chỉ dựa vào âm thanh.

**Hai chế độ:**

| | Bớt sợ (mặc định) | Kinh dị |
|---|---|---|
| Jump scare mỗi đêm | 0 | tối đa 2 |
| Nhìn ma trứng | 3 giây trong 15 m | 2 giây trong 22 m |
| Tốc độ Số 15 | ×0.8 | ×1 |
| Ân hạn đầu đêm | 45 giây | 30 giây |
| Hạn đến gà gáy | 30 phút | 22 phút |

Hết hạn thì hiện `ending_loseTitle` và `ending_lose`.

**Ngẫu nhiên theo seed host, cả phòng giống nhau:** 1 trong 4 vong và 3 tên để chọn; 3 vị trí cô hồn; 3 tuyến ma trứng; điểm thả đèn. Thuật toán phía Unity dùng `System.Random`, web không cần trùng số với Unity, chỉ cần các máy web trùng nhau.

**Sổ Tên (이름의 책).** Lưu trên máy (Unity dùng PlayerPrefs, web dùng localStorage). Đủ 4 vong thì thêm dòng `soTenAll` ở kết.

**Co-op.** Quảng cáo 1 đến 4 người (code cho tới 8). Host quyết định mọi thứ, client gửi yêu cầu. Chỉ người cầm đèn được thắp và gọi tên, người khác đi dò đường. Web giữ PeerJS, không cần đổi sang LAN như Unity.

Máy nước và xe đạp thuê vẫn còn trong world Unity, nhưng không phải bước bắt buộc của Đêm 1.

## 5. Bốn vong

| Khoá | Tên | Là ai | Món ăn |
|---|---|---|---|
| `hanh` | Trần Thị Hạnh | tráng bánh tráng ở đầu chợ, dạy khách Hàn cuốn bánh | bánh gạo cay (tteokbokki) |
| `loc` | Lê Văn Lộc | chở đò ngang sông Hàn, thuộc tên khách quen | kimbap bà Kim mang ra bến |
| `sunja` | Park Sun-ja 박순자 | quán kimbap gần chợ, tiếng Việt lơ lớ | mì Quảng mỗi sáng |
| `donghyun` | Choi Dong-hyun 최동현 | cuối tuần quay Cầu Rồng phun lửa | cà phê sữa đá, ngày ba ly |

Khoá thoại: `vong_<id>`, `vwho_<id>`, `clue_<id>_<name|memory|food>`, `face_<id>`.

## 6. Nhân vật

| Nhân vật | Hình dáng |
|---|---|
| Ma trứng (달걀귀신) | Thân Thu, xám xanh, trong 70%. Đầu thay bằng quả trứng bóng, sáng nhẹ. Luôn cách mọi người chơi ít nhất 3.6 m, đi 1.6 m/s, bị đẩy thì lướt tới 5.5 m/s. |
| Số 15 (저승사자) | Mẫu huy, da nhợt, áo đen tay rộng, cổ trắng, mũ gat đen. |
| Cô Ba | Mẫu mai, tóc xám, áo bà ba kem, quần đen, nón lá, cầm hoa đăng sáng. Là thứ ấm duy nhất trong dàn nhân vật. |
| Cô hồn | Trong 50%, xám xanh nhạt, lơ lửng 0.12 m, đôi khi đội nón lá bạc màu. |

Đầu ma trứng tối và mỏng dần khi cách máy quay 3.4 → 1.6 m, hoặc khi bị đèn pin rọi trong 9 m, góc 24° (xuống 45%). Nếu không, đứng sát sẽ thành một đốm trắng che màn hình.

Host kiểm tra lại việc nhìn theo vị trí tính được, nới tầm thêm 4 m.

## 7. Quy tắc hình ảnh

- **Màu cam chỉ dành cho lửa rồng, đèn lồng thật và quán an toàn.** Đèn đường trắng lạnh, chân trời trung tính.
- **LED Cầu Rồng:** vàng (1, .84, .38), xanh lá, cyan, xanh dương, tím, hồng, trắng. Không cam, không đỏ. Giữ mỗi màu 7 giây, quét đuôi → đầu 2.5 giây. Chấm đèn mờ dần sau 35 m. LED không sáng dưới gầm cầu.
- **Bình minh:** dốc t^1.8, vòm trời xanh lạnh nhạt, dải ấm phía đông (+x), sương −55%, mist −60%, mặt nước sáng lên. Máy quay 80 → 70 m, ống kính 28°.
- **Đốm lửa:** lõi nóng, quầng cam, hào quang rộng, 4 lưỡi lửa. Vẽ kéo về phía trước 35 m, tỉ lệ theo khoảng cách.
- **Mặt đường trên cầu:** Unity từng bị nhấp nháy (z-fight) giữa nhựa đường và dốc cầu. Phần dữ liệu lấy từ `src/city.js`, nên web có khả năng cùng lỗi: dốc rộng 38 m, dải 4 m, nhựa đường y = 0.02, vạch dốc +0.02. Thứ tự đúng: nhựa đường < dốc < vạch kẻ. Unity dùng depth offset, web dùng `polygonOffset` tương đương.
- **Bỏ khỏi chỗ xuất hiện:** cánh cửa lơ lửng `static3:rented-house-door` và dây đèn lồng.
- **Biển hiệu không dùng thương hiệu hay tên quán thật.** Unity sinh tên giả theo hash: `FOLK` (Cô Ba, Chú Tư, Bà Sáu, Dì Bảy, Ông Tám, Út Mười, Thím Hai, Cô Chín, Bà Năm, Chị Hạnh, Anh Lộc, Cô Lài) và `PLACE` (Gió Sông, Hiên Nhà, Mây Chiều, Góc Phố, Lá Me, Bờ Kè, Nắng Sớm, Ghế Đẩu, Hạt Mưa, Phố Cũ, Ngõ Nhỏ, Sương Mai, Bến Cũ, Hoa Sứ, Trăng Rằm, Cát Vàng). Ví dụ: "Cà Phê X", "Khách Sạn X", "Ngân Hàng Sông Hàn", "Spa X", "Tạp Hóa X", "Hải Sản X", "Quán X". Biển chung viết tiếng Việt: CHÈ, BÁNH CANH, NƯỚC MÍA, HỦ TIẾU, BÁNH TRÁNG, NHÀ SÁCH, ỐC, MAY ĐO, SỬA ĐIỆN THOẠI, CƠM NIÊU, BÚN BÒ, NEM NƯỚNG.

## 8. HUD

- Tiêu đề: "ĐÊM RỒNG TẮT LỬA / 용의 불이 꺼진 밤". Câu ngắn: "Nhớ một cái tên, thắp lại một ngọn lửa".
- Không để một mảng chữ dài. Thoại là **phụ đề dưới màn hình**, một đến hai dòng (khoảng 112 ký tự, hoặc 60 ký tự Hangul), tự hết sau 20 giây. Nhật ký giữ bản đầy đủ và cuộn được.
- Mục tiêu ngắn ở góc trên trái. Khi `dark` và `seek` có thêm dòng nhỏ `hint_egg`.
- Thông báo có chỗ riêng dưới la bàn, không đè lên mục tiêu.
- Tim đập 76 → 150 bpm kèm vignette. Chấm hơi thở mờ dần sang đỏ.
- Đồng hồ ân hạn `graceLeft` nằm ở dòng trạng thái, cạnh giờ.

## 9. Việc cần đổi ở web

Theo thứ tự ưu tiên:

1. **Quest và lời thoại.** Thay `src/quest.js` theo mục 4. Bỏ nhà số 17, túi vải, bến đò, am, kẹp tóc, hai kết 20 giây. Thêm `night1-strings.json` vào `src/i18n.js`, thêm tiếng Hàn nếu chưa có đủ.
2. **Mở đầu.** Bỏ phim mở đầu 54 giây (`src/opening*.js`), thay bằng đi bộ tới `VIEW` và show thất bại.
3. **Nhân vật và luật sợ.** Ma trứng, Số 15, cô Ba, cô hồn, hơi thở, ngất, quán an toàn, hai chế độ. Thay các ma cũ trong `monsterAI.js`.
4. **HUD** theo mục 8.
5. **Hình ảnh** theo mục 7: đèn, LED, đốm lửa, bình minh, biển hiệu, mặt cầu. Tôi chưa soi phần này trên web, nên cần tự kiểm từng mục.

## 10. Quy tắc không được phá

- Không dùng thương hiệu hay tên quán có thật.
- Không có chất liệu chiến tranh, kể cả quân Hàn ở Quảng Nam.
- Không tự tử, không máu me, giữ PG-13.
- Chùa thật là nơi an toàn, không bao giờ đáng sợ.
- Mỗi yếu tố Hàn phải có đối ứng Việt: Vu Lan/cúng cô hồn ↔ Baekjung 백중; cô hồn ↔ dalgyal gwishin 달걀귀신; ông lái đò ↔ Jeoseung Saja 저승사자; hoa đăng ↔ yeondeung 연등.
- Chỉ commit hoặc push khi chủ dự án yêu cầu. Thư mục `realism-upgrade/` đang chưa được theo dõi trong git, không rõ còn dùng hay không, nên đừng xoá.

## 11. Tiêu chí xong

- Chơi một mạch từ `SPAWN` đến thẻ kết ở cả hai chế độ, solo và 2 người qua PeerJS.
- Hai máy cùng phòng thấy cùng vong, cùng vị trí cô hồn, cùng tuyến ma trứng.
- Gọi sai tên mất đúng một hơi. Hết hơi thì ngất rồi tỉnh ở quán, không ai bị loại.
- Cả ba ngôn ngữ hiện đủ chữ, không khoá thoại nào lộ ra màn hình.
- Không còn chữ, vật phẩm hay nhiệm vụ nào của cốt truyện cũ.
