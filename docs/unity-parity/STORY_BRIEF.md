<!-- Xuất nguyên văn từ Claude Doc "Game Design Brief" (rev 35): https://claude.ai/artifact/QiE6tnnPif32isf8Efti8R -->

# Đêm Rồng Tắt Lửa: Game Design Brief

2026-11-03 · zah

## Tổng quan

(용의 불이 꺼진 밤 / ) là game 3D co-op kinh dị dân gian, bối cảnh Đà Nẵng siêu thực, dùng truyện ma Việt và Hàn để kéo người chơi đến Đà Nẵng thật. 3 màn chính, mỗi màn 2 đến 3 tiếng, tổng 8 đến 10 tiếng cho lần đầu, 5 kết.

Đêm rằm tháng Bảy, Cầu Rồng không phun lửa, cô hồn Việt và ma trứng Hàn lạc giữa thành phố, người chơi phải trả lại khuôn mặt cho họ trước khi trời sáng.

- Quảng bá Đà Nẵng tới thị trường Hàn Quốc (thị trường quốc tế số 1 của thành phố) và khách Việt.
- Người chơi quay lại nhiều ngày, không phá đảo trong một tối.
- Mỗi địa danh, món ăn, sự kiện trong game có bản thật ngoài đời, kèm lịch để người chơi đi xem.
- mỗi yếu tố Hàn phải có một đối xứng Việt (ma trứng ↔ cô hồn, Jeoseung Saja ↔ ông lái đò, Baekjung ↔ Vu Lan).
- kinh dị dân gian mức PG-13, mục tiêu là nhớ tên và trả mặt cho vong, không phải tiêu diệt.
- ban ngày là du lịch, ăn uống, khám phá; ban đêm là kinh dị. Game vẫn bán được Đà Nẵng đẹp.
- cầu, chợ, núi, món ăn đều có thật; chỉ lớp linh hồn là hư cấu.
| Hạng mục | Giả định hiện tại |
| Target player | Khách Hàn 18 đến 35 tuổi thích K-horror, game thủ Việt; chơi 1 đến 4 người |
| Platform | PC trước (Steam), mobile sau; session 30 đến 60 phút |
| Ngôn ngữ | Tiếng Hàn, tiếng Việt, tiếng Anh ngay từ bản đầu |
| Độ dài | Prologue 30 phút, 3 màn x 2 đến 3 tiếng, New Game+ để mở kết ẩn |
| Rating | PG-13 / 15+: jump scare, không máu me, không gore |

## Nền văn hoá Việt Hàn

Trục giao thoa là : Việt Nam có Vu Lan và cúng cô hồn, Hàn Quốc có Baekjung (백중), cùng gốc lễ Vu Lan bồn và cùng truyện Mục Kiền Liên cứu mẹ. Truyện này có sẵn tại động Âm Phủ, Ngũ Hành Sơn, nên Đà Nẵng có một "cửa âm phủ" thật.

Quy tắc cho writer: cột "Loại" quyết định cách nói trong game.  được nêu như thật;  luôn để nhân vật kể lại ("tương truyền...");  là phần của game.

| Yếu tố | Loại | Dùng trong game |
| Rằm tháng Bảy: Vu Lan, cúng cô hồn (Việt) và Baekjung (Hàn), cùng gốc Ullambana | Sự kiện | Đêm diễn ra toàn bộ game |
| Mục Kiền Liên cứu mẹ (Việt) / 목련존자 (Hàn) | Dân gian (kinh Phật) | Câu chuyện trung tâm của Màn 3 |
| Động Âm Phủ, Ngũ Hành Sơn (tái hiện tầng địa ngục, có tích Mục Kiền Liên) | Sự kiện (địa danh) | Dungeon Màn 3 |
| Truyền thuyết trứng rồng: vỏ trứng thành Ngũ Hành Sơn, giao long thành sông Hàn | Dân gian | Lore gốc của cả game, twist kết |
| Ngũ Hành Sơn gồm 5 ngọn Kim, Mộc, Thủy, Hỏa, Thổ | Sự kiện | 5 mảnh lửa cần gom |
| Dalgyal gwishin (달걀귀신), ma trứng không mặt; có học giả coi là vong không con cháu cúng giỗ; ai nhìn thấy sẽ chết | Dân gian | Ma chính, mechanic "không nhìn thẳng" |
| Jeoseung Saja (저승사자): sứ giả âm phủ, hanbok đen, mũ gat, chỉ dẫn hồn chứ không giết | Dân gian | NPC dẫn truyện |
| Mul gwishin (물귀신): ma nước Hàn, nạn nhân đuối nước, hay kêu người khác cứu | Dân gian | Boss Màn 1 (cặp với ma da) |
| Ma da: vong người chết đuối ở sông (Việt) | Dân gian | Boss Màn 1 |
| Dokkaebi (도깨비): yêu tinh Hàn, không phải người chết | Dân gian | NPC đổi đồ, mini-boss Màn 2 |
| Cầu Rồng phun lửa, phun nước 21h cuối tuần | Sự kiện (cần check lịch chính thức) | Mở đầu, kết game |
| Cầu sông Hàn quay nhịp đêm | Sự kiện | Mechanic đổi thế giới |
| DIFF trên sông Hàn (2026: 30/5 đến 11/7) | Sự kiện | Finale |
| Voọc chà vá chân nâu ở Sơn Trà | Sự kiện | NPC dẫn đường Màn 2 |
| Chuseok (Hàn) và Trung Thu (Việt) cùng rằm tháng Tám | Sự kiện | Kết ẩn, event theo mùa |

Nguồn cho từng dòng nằm ở phần cuối doc.

## Cốt truyện tổng và cấu trúc

Ngọn lửa Cầu Rồng là đèn dẫn đường cho các vong về lại cõi của mình mỗi rằm tháng Bảy. Năm nay lửa tắt, và vỏ trứng rồng (Ngũ Hành Sơn) bắt đầu nứt lần thứ hai.

Rồng mẹ đã đẻ một quả trứng mới. Quả trứng này nở ra thành gì phụ thuộc vào điều nó hấp thụ. Mấy năm gần đây thành phố đông người qua lại (nhiều người Hàn), nhưng những vong lạc, Việt lẫn Hàn, không ai nhớ tên. Rồng mẹ rút lửa để ủ trứng, và trứng đang hút dần những khuôn mặt bị lãng quên. Nếu đến sáng nó nở trong quên lãng, nó thành ; nếu đủ tên được nhớ, nó thành giao long con.

tối đa 4 người, chọn 1 trong 4 nhân vật có sẵn (2 Việt, 2 Hàn) hoặc tự tạo. Bối cảnh mặc định: một cô gái Hàn lần đầu đến Đà Nẵng mang tro cốt ông ngoại (ông từng sống ở Đà Nẵng, dặn rắc xuống biển Mỹ Khê) và một bạn Việt là hướng dẫn viên tự do. Vong ông ngoại là một trong những vong đang mất mặt.

- (30 phút): đến Đà Nẵng, ăn tối, ra Cầu Rồng chờ phun lửa. Lửa không phun, thành phố chuyển sang "phiên bản đêm". Tutorial di chuyển, không nhìn thẳng ma trứng, safe zone quán ăn.
- (2 đến 3 tiếng): gom lửa Thủy và Kim.
- (2 đến 3 tiếng): gom lửa Mộc.
- (2,5 đến 3 tiếng): gom lửa Thổ và Hỏa, finale và kết.
- (1 đến 2 tiếng thêm): mở 2 kết ẩn.
đêm rằm thật chỉ có một, nhưng khi lửa rồng tắt, Đà Nẵng bị kẹt trong vòng lặp của đêm đó. Mỗi khi người chơi thắp một mảnh lửa, Rồng mẹ thở ra một hơi và trả cho thành phố một "ngày mượn": người sống đi lại bình thường, chỉ người chơi và các vong nhớ chuyện đêm qua. Hết ngày mượn, đêm rằm quay lại ở khu tiếp theo. Vì vậy mỗi màn có ngày đêm riêng, còn lịch trong game luôn ghi rằm tháng Bảy.

## Màn 1: Sông Hàn (lửa Thủy và Kim)

Màn 1 dạy luật chơi và bán trục sông Hàn: người chơi đi hai bờ, đi du thuyền, làm chủ cầu quay, và trả mặt cho "Đôi Vong Sông". Thời lượng mục tiêu: 2 đến 3 tiếng.

bờ Tây (đường Bạch Đằng, Chợ Hàn, Cảng sông Hàn), bờ Đông (Cầu tàu tình yêu, chợ đêm Sơn Trà dưới chân Cầu Rồng), mặt sông, Cầu Rồng, cầu sông Hàn.

lửa Cầu Rồng là đèn dẫn vong; vong mất mặt khi không ai nhớ tên; ông lái đò và Jeoseung Saja Số 15 đang tranh nhau quyền chở vong.

| Phần | Nội dung | Thời lượng |
| Ngày 1 | Chợ Hàn: ăn và gom manh mối tên vong; gặp cô bán bánh tráng, Dokkaebi; mua hoa đăng | 30 đến 40 phút |
| Đêm 1: Bờ Tây | Stealth trên Bạch Đằng, ma trứng tuần tra, chạy giữa các quán sáng đèn | 25 phút |
| Đêm 2: Du thuyền ma | Trên thuyền trôi qua các cây cầu, tiếng kêu cứu dưới nước, sự kiện lựa chọn | 25 phút |
| Ngày 2 | Cầu tàu tình yêu: đọc khoá tình yêu tìm tên; side quest; ghé chợ đêm | 20 đến 30 phút |
| Đêm 3: Cầu quay | Puzzle xoay nhịp cầu sông Hàn, đổi qua lại thế giới người sống và cõi vong, lấy lửa Kim | 30 phút |
| Boss: Đôi Vong Sông | Không đánh, phải gọi đúng 2 cái tên, lấy lửa Thủy | 15 đến 20 phút |
| Side + collectible | 3 side quest, 12 trang Sổ Tên, 4 món ăn | 20 đến 30 phút |

Nhịp giữa cầu sông Hàn xoay 90 độ. Khi cầu nối hai bờ, người chơi ở thế giới người sống; khi cầu mở cho thuyền đi, thế giới lật sang cõi vong. Co-op: một người ở phòng điều khiển quay cầu, người kia dẫn đò qua đúng lúc. Chơi solo: NPC ông lái đò tự cầm lái.

Một ma da (ngư dân Việt hư cấu) và một mul gwishin (thủy thủ Jeju hư cấu) quấn vào nhau dưới nước. Lore của người Jeju lấy cảm hứng từ : nhóm người Jeju do Kim Tae-hwang (김태황) dẫn đầu trôi dạt tới An Nam. Trong game, đây là một thành viên hư cấu không về được nhà, kết bạn với một ngư dân địa phương. Hai vong kêu cứu: nếu người chơi thò tay xuống nước thì bị kéo (game over nhẹ, hồi sinh ở quán gần nhất). Cách đúng: thả hoa đăng, gọi đúng 2 tên đã gom từ Chợ Hàn và Cầu tàu tình yêu.

bánh tráng cuốn thịt heo, bún chả cá, chè Chợ Hàn, hải sản chợ đêm. Món ăn Hàn do NPC Hàn mang theo: kimbap, tteok.

- : một ổ khoá trên Cầu tàu tình yêu chỉ khắc chữ Hàn, ghép với một ổ khắc chữ Việt để biết câu chuyện một cặp đôi Việt Hàn.
- : Số 15 chưa từng ăn đồ ăn Việt, người chơi dẫn đi ăn 3 món, mở khoá cảnh hài và tăng điểm gắn kết.
- : cược với Dokkaebi bằng trò chơi dân gian (bầu cua cá cọp đối đầu yut-nori), thắng được bùa.
## Màn 2: Sơn Trà (lửa Mộc)

Màn 2 là màn rừng: không gian mở, dễ lạc, kinh dị nặng nhất game, và là nơi câu chuyện cá nhân (vong ông ngoại) lộ ra. Thời lượng mục tiêu: 2 đến 3 tiếng.

biển Mỹ Khê (bình minh), đường đèo Sơn Trà, rừng, cây đa cổ thụ, đỉnh Bàn Cờ, chùa Linh Ứng Bãi Bụt (hub an toàn, chỉ mở ban ngày, không có cảnh hù).

| Việt | Hàn | Dùng trong game |
| Ma trơi (đốm lửa ma trên đồng, nghĩa địa) | Dokkaebibul (도깨비불, lửa yêu tinh) | Đèn dẫn đường giả trong rừng: theo sai là lạc |
| Tích Bàn Cờ Tiên: tiên ông dựng bàn cờ đá trên Sơn Trà | Tích tiều phu xem tiên đánh cờ đến mục cán rìu (신선놀음에 도끼자루 썩는 줄 모른다) | Puzzle cờ với thời gian bị bóp méo |
| Thần cây đa | Cây thần làng (dangsan namu) | Nơi giữ lửa Mộc |

| Phần | Nội dung | Thời lượng |
| Ngày 1 | Bình minh Mỹ Khê, lên chùa Linh Ứng làm hub, gặp voọc chà vá chân nâu, lập bản đồ rừng | 30 phút |
| Đêm 1: Rừng lửa giả | Ma trơi và dokkaebibul dẫn sai đường; người chơi phân biệt lửa thật (theo dấu chân voọc) và lửa giả | 30 phút |
| Đêm 2: Bàn Cờ Tiên | Ván cờ với một tiên ông Việt và một sinseon Hàn; mỗi nước đi ngoài đời trôi qua một giờ, phải thắng trước khi trời sáng | 25 đến 30 phút |
| Ngày 2 | Quay về thành phố (hoặc ở lại Sơn Trà): hải sản, hỏi chuyện về ông ngoại, mở ký ức | 20 đến 30 phút |
| Mini-boss: Dokkaebi | Dokkaebi thách đấu vật ssireum; thua thì bị lấy mất một món đồ, thắng thì được cây gậy thần (dokkaebi bangmangi) | 15 phút |
| Boss: Cây Đa Ngủ | Cây đa bị ma trứng vây kín rễ; người chơi phải đọc tên từng vong để gỡ ra trong khi không nhìn thẳng chúng | 20 phút |
| Side + collectible | 3 side quest, 12 trang Sổ Tên, ảnh voọc | 20 đến 30 phút |

Số 15 thú nhận được cử sang đón vong ông ngoại của nhân vật chính. Ông là kỹ sư Hàn làm việc ở Đà Nẵng những năm 2000, yêu thành phố và muốn được ở lại đây. Ông lái đò biết ông, gọi ông là "ông Hàn hay ăn mì Quảng". Ông ngoại không phải cựu binh; tránh mọi chi tiết ngụ ý chiến tranh.

sau boss, vong ông ngoại hiện ra, đã mất nửa khuôn mặt. Người chơi chọn giao ông cho Số 15 (về Hàn) hay ông lái đò (ở lại Đà Nẵng), hoặc chưa chọn. Chưa chọn là lựa chọn đúng cho kết tốt nhất, nhưng game không nói ra.

hải sản Sơn Trà, bánh xèo, cà phê sáng bên biển; món Hàn: canh rong biển (miyeok-guk).

- : chụp 5 con voọc chà vá chân nâu không làm chúng sợ; mở thông tin bảo tồn thật và quy tắc khi đi Sơn Trà.
- : dùng gậy Dokkaebi đổi đồ với các vong (nói theo tích: gõ gậy để biến ra đồ), mỗi vong muốn một món ăn quê mình.
- : rắc tro ông ngoại đúng lúc mặt trời lên (chỉ mở sau kết, dùng cho NG+).
## Màn 3: Ngũ Hành Sơn và đêm DIFF (lửa Thổ và Hỏa)

Màn 3 đi xuống "âm phủ" thật của Đà Nẵng rồi quay lại sông Hàn cho finale; mọi biến ẩn từ 3 màn được tính ở đây. Thời lượng mục tiêu: 2,5 đến 3 tiếng.

làng đá mỹ nghệ Non Nước, núi Thủy Sơn (động Huyền Không, động Âm Phủ), quán mì Quảng và cơm gà dưới chân núi, tùy chọn một đoạn đường về phố cổ Hội An, finale trên sông Hàn.

truyện Mục Kiền Liên xuống địa ngục cứu mẹ, có trong cả Vu Lan (Việt) và Baekjung (Hàn). Trong game, Rồng mẹ đang ở đáy động Âm Phủ ủ quả trứng mới; người chơi đi theo con đường của Mục Kiền Liên để gặp bà.

| Phần | Nội dung | Thời lượng |
| Ngày 1 | Làng đá Non Nước: học nghề từ thợ đá, tạc mặt cho các vong đã gọi được tên (mechanic "tạc mặt"); ăn mì Quảng, cơm gà | 30 đến 40 phút |
| Đêm 1: Động Huyền Không | Puzzle ánh sáng qua lỗ trần hang, xoay gương đá để lấy lửa Thổ | 25 phút |
| Đêm 2: Động Âm Phủ | Dungeon xuống dần; mỗi tầng là một thử thách đạo đức (không phải cảnh tra tấn); Số 15 và ông lái đò phải hợp sức mới qua được | 40 phút |
| Gặp Rồng mẹ | Cảnh cắt quan trọng: lộ sự thật về quả trứng; nhận nhiệm vụ "mâm cúng trăm món" | 10 phút |
| Ngày 2: Mâm cúng | Gom món ăn Việt và Hàn từ cả 3 màn thành mâm cúng chung (gợi ý từ mâm cúng cô hồn rằm tháng Bảy của Việt và lễ Baekjung của Hàn) | 20 phút |
| Finale: Đêm DIFF | Pháo hoa nổ trên sông Hàn, Quả Trứng Không Mặt nổi lên; 3 pha (bên dưới); lấy lửa Hỏa | 25 đến 30 phút |
| Kết | Cầu Rồng phun lửa lại (hoặc không), cutscene theo kết | 5 đến 10 phút |

mỗi trang Sổ Tên đủ (tên + một kỷ niệm + món ăn yêu thích) cho phép tạc một mặt đá nhỏ. Mặt đá là item dùng trong finale. Nghề đá Non Nước là thật, nên đây là điểm gắn du lịch mạnh (CTA: trải nghiệm tại làng).

- trứng tỏa ra các ma trứng nhỏ; người chơi chỉ nhìn được qua phản chiếu mặt sông hoặc ánh pháo hoa. Mỗi chùm pháo hoa nổ là một cửa sổ vài giây để đặt mặt đá.
- co-op gọi tên theo nhịp, mỗi người giữ một phần Sổ Tên.
- vong ông ngoại xuất hiện lần cuối; quyết định cuối cùng về ông và về Số 15 / ông lái đò khóa kết.
mì Quảng, cơm gà, cao lầu (nếu có đoạn Hội An), chè; món Hàn cho mâm cúng: songpyeon, jeon, japchae.

- : khôi phục một pho tượng bị nứt, mở khoá mặt đá đặc biệt.
- : một vong Việt và một vong Hàn cùng viết thư cho mẹ; người chơi ghép hai bức thư để thấy chúng nói cùng một điều (đạo hiếu, trục Vu Lan / Baekjung).
- : đoạn Hội An, thả đèn trên sông Hoài để nhận thêm trang Sổ Tên (tùy scope).
## Dàn NPC

Mỗi NPC chính có một "bản đối" bên nước kia; các cặp này là nơi giao thoa văn hoá diễn ra qua thoại, không phải qua text giải thích.

| NPC | Nước | Vai trò | Cá tính | Xuất hiện |
| Jeoseung Saja Số 15 | Hàn | Dẫn truyện, hệ thống gợi ý | Công chức âm phủ mẫu mực, chịu nóng kém, mù đường, lén thích cà phê sữa đá | Cả game |
| Ông lái đò sông Hàn | Việt | Người đưa hồn bản địa, di chuyển giữa khu | Nói giọng Quảng, cộc nhưng tốt, cãi nhau suốt với Số 15 | Cả game |
| Dokkaebi Bang-i | Hàn | Bán hàng, đổi đồ, mini-boss Màn 2 | Thích đánh cược, chơi khăm, mê đồ ăn người sống | Màn 1, 2 |
| Cô Ba bán bánh tráng (Chợ Hàn) | Việt | Chủ safe zone, đầu mối tin đồn | Nhanh mồm, nhớ tên mọi người trong chợ (cả vong) | Màn 1 |
| Chú Tư cơm gà, cô Sáu mì Quảng | Việt | Safe zone, dạy “món của người đã khuất” | Hiền, kể chuyện ông ngoại | Màn 3 |
| Bà Kim, khách Hàn đã ở Đà Nẵng 15 năm | Hàn | Cầu nối cộng đồng Hàn hiện tại, biết cúng Baekjung | Nấu kimbap cho cả xóm, nói tiếng Việt lơ lớ | Màn 1, 3 |
| Voọc chà vá chân nâu | Việt (loài thật) | Dẫn đường rừng, phân biệt lửa thật giả | Không nói, chỉ cử chỉ | Màn 2 |
| Tiên ông và Sinseon | Việt / Hàn | Đối thủ ván cờ tiên | Hai ông cụ già cãi nhau luật cờ | Màn 2 |
| Thợ đá ông Năm | Việt | Dạy mechanic tạc mặt | Ít nói, tay nghề cao | Màn 3 |
| Rồng mẹ | Việt (lore) | Sự thật của game | Già, mệt, không ác | Màn 3 |
| Vong ông ngoại | Hàn | Trục cảm xúc | Kỹ sư hiền, mê mì Quảng | Màn 2, 3 |

Số 15 và ông lái đò mỗi người có thanh "tin tưởng" 0 đến 5, tăng khi làm side quest của họ, chọn thoại đứng về phía họ, hoặc dẫn họ đi ăn. Kết tốt nhất cần cả hai đều ≥ 4, tức người chơi phải làm cầu nối chứ không chọn phe.

| Nhân vật | Nước | Kỹ năng riêng |
| Ha-eun, cháu ngoại (nhân vật chính) | Hàn | Đọc được chữ Hán cổ trên bùa và bia |
| Minh, hướng dẫn viên tự do | Việt | Nói chuyện được với cô hồn Việt, biết đường tắt |
| Joon, YouTuber du lịch | Hàn | Camera quay được ma trứng an toàn (mechanic nhìn gián tiếp) |
| Vy, sinh viên Bách khoa Đà Nẵng | Việt | Sửa được máy móc: cầu quay, hệ thống phun lửa |

## Bestiary và quy tắc kinh dị

Kinh dị của game đến từ luật, không từ máu me: mỗi loại ma có một quy tắc lấy từ tích thật, người chơi sống sót bằng cách hiểu quy tắc. Người chơi không có vũ khí giết ma.

| Ma | Gốc | Quy tắc trong game | Cách đối phó | Màn |
| Ma trứng (dalgyal gwishin) | Hàn | Nhìn thẳng quá 2 giây = mất một "hơi" (3 hơi/đêm, hết thì ngất, tỉnh dậy ở safe zone) | Quay camera đi, nhìn qua mặt nước, gương, ống kính camera; đặt mặt đá | Cả game |
| Cô hồn | Việt | Đói, đi theo người có đồ ăn; đông dần theo thời gian | Rải cháo, bỏng, muối gạo để mở đường; hỏi tên để nhận manh mối | Cả game |
| Ma da | Việt | Kéo người đứng sát mép nước | Không đứng mép nước khi mặt sông gợn sóng ngược | Màn 1 |
| Mul gwishin | Hàn | Kêu cứu; ai thò tay xuống bị kéo | Thả hoa đăng, gọi tên | Màn 1 |
| Ma trơi / dokkaebibul | Việt / Hàn | Đốm lửa dẫn sai đường, dẫn vào vòng lặp | Theo dấu chân voọc; lửa thật không in bóng trên nước | Màn 2 |
| Dokkaebi | Hàn | Không hại người, nhưng lấy đồ nếu thua cược | Thắng trò chơi, hoặc cho ăn | Màn 1, 2 |
| Quả Trứng Không Mặt | Hư cấu (ghép ma trứng + trứng rồng) | Hút khuôn mặt, kể cả mặt người sống trong ảnh | Finale 3 pha | Màn 3 |

Màn 1 "rợn nhẹ" (có đèn thành phố, người qua lại); Màn 2 "đỉnh" (rừng tối, lạc, âm thanh 3D); Màn 3 "bi tráng" (ít jump scare, nhiều cảm xúc).

- Jump scare tối đa 2 lần mỗi đêm, ưu tiên sợ do âm thanh, ánh sáng, không gian.
- Không gore, không xác, không tự tử, không chiến tranh. Cái chết của vong chỉ được nói chung chung.
- Có "chế độ bớt sợ" (ít jump scare, ma đứng xa hơn) để khách du lịch không phải fan horror vẫn chơi được.
- Ban ngày không có ma tấn công, chỉ có dấu vết.
## Core loop, co-op và chơi nhiều ngày

Mỗi "đêm" trong game là một session 25 đến 40 phút với điểm dừng tự nhiên, nên người chơi chơi 1 đến 2 đêm mỗi tối và trải 3 màn ra 7 đến 14 ngày.

- đi dạo, ăn, nói chuyện, gom manh mối tên vong, mua item (hoa đăng, muối gạo, bùa).
- chọn món ăn mang theo (mỗi món cho một buff), phân vai co-op.
- vào vùng kinh dị, giải puzzle, né ma, trả tên cho vong.
- tổng kết trang Sổ Tên, mở khoá cảnh kỷ niệm, lưu game tại quán ăn.
Không có XP. Ăn lần đầu mỗi món mở một buff vĩnh viễn nhỏ (thêm 1 hơi, chạy lâu hơn, nghe ma xa hơn) và một trang Sổ Tay Ẩm Thực (tên món, địa chỉ khu vực có bán thật, cách ăn). Mục tiêu: 20 món Việt, 10 món Hàn.

- 1 đến 4 người, drop-in drop-out, tiến trình cốt truyện theo host, Sổ Tên và Sổ Tay Ẩm Thực lưu cho mọi người.
- Puzzle thiết kế cho 2 vai (điều khiển / di chuyển; nhìn phản chiếu / hành động). Chơi solo: Số 15 hoặc ông lái đò đảm nhận vai thứ hai.
- Người Việt và người Hàn chơi chung: thoại song ngữ, ping kiểu biểu tượng (đèn, món ăn, mắt) để không cần chung ngôn ngữ.
| Cơ chế | Cách chạy | Phần thưởng |
| Hoa đăng mỗi ngày | Mỗi ngày thật thả 1 hoa đăng trên sông Hàn | Gợi ý một trang Sổ Tên, item tiêu hao |
| Lịch âm thật | Mùng 1 và rằm âm lịch thật: xuất hiện vong hiếm | Trang Sổ Tên đặc biệt, mặt đá hiếm |
| Giờ thật của Đà Nẵng | Chơi lúc Cầu Rồng phun lửa thật (21h cuối tuần) hoặc cầu quay thật: event nhỏ trong game | Cosmetic, hoạt cảnh đặc biệt |
| Mùa DIFF | Trong mùa DIFF thật, finale có pháo hoa theo chủ đề đêm thi | Skin pháo hoa |
| Collectible | 36 trang Sổ Tên, 30 món ăn, 15 điểm check-in ảnh, 12 mặt đá | Mở kết, mở lore |
| New Game+ | Giữ Sổ Tên, thêm vong mới, đổi vị trí ma | 2 kết ẩn |

Quy tắc: cơ chế theo giờ thật chỉ cho thêm, không bao giờ khoá cốt truyện, để người chơi ở múi giờ khác không bị thiệt.

cốt truyện 8 đến 9 tiếng; hoàn thành 100% khoảng 12 đến 15 tiếng; NG+ thêm 2 tiếng. Đây là ước tính thiết kế, cần playtest.

## Hệ thống nhiều kết

Game có 5 kết (3 ở lần chơi đầu, 2 cần New Game+), quyết định bởi 3 biến ẩn tích luỹ qua cả 3 màn và một lựa chọn cuối. Game không hiện số, chỉ hiện dấu hiệu (số đèn sáng trên sông, thái độ NPC).

- số vong được trả mặt (đủ tên + kỷ niệm + món ăn, đã tạc mặt đá). NG+ thêm 6 vong, lên 42.
- và
- giao Số 15 / giao ông lái đò / để ông tự chọn (chỉ xuất hiện nếu ở Màn 2 người chơi chưa chọn và ông đã được trả mặt).
| Kết | Loại | Điều kiện | Chuyện gì xảy ra |
| 1. Giao Long Nở | Tốt nhất | Ký Ức ≥ 30, cả hai Tin tưởng ≥ 4, để ông tự chọn | Trứng nở thành giao long con, Cầu Rồng phun lửa cùng pháo hoa; Số 15 và ông lái đò đồng ý cùng đưa vong; ông ngoại chọn ngắm bình minh Mỹ Khê rồi đi |
| 2. Bình Minh Lặng | Thường | Ký Ức ≥ 18, giao ông cho Số 15 (hoặc chọn để ông tự chọn nhưng thiếu điều kiện Kết 1) | Lửa trở lại nhưng yếu; trứng ngủ tiếp; ông ngoại về Hàn; vài vong vẫn không mặt trong nền ảnh cuối |
| 3. Ở Lại Bên Sông | Thường | Ký Ức ≥ 18, giao ông cho ông lái đò | Ông ngoại ở lại làm vong giữ sông Hàn; Số 15 về một mình; cảnh cuối Ha-eun ăn mì Quảng với một ghế trống |
| 4. Trứng Không Nở | Xấu | Ký Ức < 18 (bất kể lựa chọn) | Trứng hút hết khuôn mặt; người chơi tỉnh dậy ở sân bay, mọi ảnh trong điện thoại đều không mặt; câu cuối: "Còn một rằm tháng Bảy nữa" |
| 5. Người Đưa Đò Thứ Ba | Ẩn (NG+) | NG+, Ký Ức = 42, cả hai Tin tưởng = 5 | Người chơi nhận cả mũ gat và nón lá, thành người đưa vong của cả hai nước; epilogue nhảy đến rằm tháng Tám (Chuseok và Trung Thu cùng một ngày), cả nhà Ha-eun sang Đà Nẵng |

nếu NG+ giao ông cho Số 15 với Ký Ức = 42, có biến thể "Trạm Dừng Busan" (vong ông về Hàn nhưng mỗi rằm tháng Bảy được sang thăm). Dùng cho một DLC hoặc bản cập nhật nếu có.

kết xấu không được làm người chơi ghét Đà Nẵng; nó phải khiến họ muốn chơi lại để nhớ tên nhiều hơn. Mọi kết đều kết thúc bằng màn hình "Đêm nay ở Đà Nẵng thật" (xem mục Hook du lịch).

## Hook du lịch ngoài đời thật

Mỗi thứ người chơi thấy trong game phải có một đường dẫn ra Đà Nẵng thật, đo được, để game có số liệu khi đi pitch Sở Du lịch hoặc nhà tài trợ.

| Trong game | Ngoài đời | Cách dẫn |
| Cầu Rồng phun lửa (mở đầu, kết) | Phun lửa, nước 21h cuối tuần và dịp lễ (nguồn lệch nhau giữa thứ Sáu đến Chủ nhật và thứ Bảy, Chủ nhật: phải check nguồn chính thức) | Màn hình "Đêm nay ở Đà Nẵng thật" với lịch tuần này |
| Cầu sông Hàn quay (Màn 1) | Theo nguồn du lịch: 23h thứ Bảy, Chủ nhật; 1h sáng ngày thường (cần xác nhận) | Pin trên bản đồ trong game + lịch |
| Du thuyền sông Hàn | Tour du thuyền đêm | Link đối tác, mã giảm giá nếu có hợp tác |
| Đêm DIFF (finale) | Lễ hội pháo hoa quốc tế Đà Nẵng, bấn ở khu vực Cảng sông Hàn; 2026 diễn ra 30/5 đến 11/7 | Countdown tới mùa DIFF tiếp, event trong game cùng mùa |
| Sổ Tay Ẩm Thực (30 món) | Chợ Hàn, Chợ Cồn, quán mì Quảng, cơm gà | Xuất được thành "food map" ngoài game |
| Làng đá Non Nước, tạc mặt (Màn 3) | Làng nghề đá mỹ nghệ | Gợi ý trải nghiệm tại làng |
| Voọc chà vá chân nâu (Màn 2) | Bán đảo Sơn Trà | Thông tin bảo tồn, quy tắc đi Sơn Trà có trách nhiệm |
| Check-in ảnh (15 điểm) | Các điểm tương ứng | Bản PC: quét mã QR tại điểm đối tác; bản mobile: geofence. Mở cosmetic trong game |

số lượt xem màn hình "Đêm nay ở Đà Nẵng thật", số lượt check-in geofence, số food map được xuất, tỷ lệ người chơi Hàn trong tổng người chơi.

Hàn Quốc là thị trường quốc tế số 1 của Đà Nẵng, 5 tháng đầu 2026 hơn 950.000 lượt; thành phố cũng đang xúc tiến tại Seoul, Daegu, Busan và làm chương trình riêng cho mùa Chuseok.

## Nguyên tắc nhạy cảm văn hoá

Game quảng bá cho cả hai nước nên một sai lầm văn hoá có thể làm hỏng mục tiêu; các quy tắc dưới đây là bắt buộc.

- , kể cả quân đội Hàn Quốc ở Quảng Nam, không ám chỉ, không easter egg. Đây là vết thương còn sống với thân nhân nạn nhân; game du lịch không phải chỗ để kể. Vong ông ngoại không phải cựu binh.
- Linh Ứng Bãi Bụt chỉ xuất hiện ban ngày làm hub, không có ma, không có cảnh hù. Động Âm Phủ dùng bản phong cách hoá, không tái hiện 1:1 tượng thờ.
- cúng cô hồn, Vu Lan, Baekjung, jesa được thể hiện trang trọng. Hài chỉ đến từ tính cách NPC (Số 15 mù đường), không từ tín ngưỡng.
- (nghệ sĩ, quan chức, người nổi tiếng), không dùng thương hiệu thật nếu chưa có hợp đồng. Tên quán ăn trong game là hư cấu.
- chỉ dùng làm cảm hứng; vong Jeju trong game là nhân vật hư cấu, không mang tên người có thật.
- các truyền thuyết có yếu tố trầm mình (ví dụ tích sông Cẩm Lệ) không đưa vào. Ma da, mul gwishin được nói là gặp nạn trên sông, không chi tiết.
- thoại Hàn và Việt do người bản ngữ viết hoặc duyệt, giữ giọng Quảng cho NPC Đà Nẵng và cách xưng hô đúng kính ngữ cho NPC Hàn.
- trước khi khoá kịch bản, mời ít nhất một người am hiểu dân gian Hàn và một người am hiểu tín ngưỡng miền Trung đọc lại.
## Art direction

Phong cách đề xuất là : kiến trúc và địa hình Đà Nẵng nhận ra được ngay, nhưng ánh sáng, màu và sinh vật được cách điệu để ra chất "siêu thực". Lý do: đủ thật để người chơi muốn đến tận nơi, đủ cách điệu để team nhỏ làm nổi asset.

| Thế giới | Khí chất | Màu chủ đạo | Ánh sáng |
| Ban ngày (người sống) | Ấm, đông vui, muốn đi | Xanh biển, vàng nắng, đỏ đèn lồng | Nắng mạnh, bóng ngắn |
| Ban đêm (thành phố) | Đẹp nhưng lạnh dần | Lam tím, đèn neon cầu | Đèn đường, đèn cầu, quán ăn là đảo sáng |
| Cõi vong (khi cầu quay) | Siêu thực, lặng | Xanh xám, trắng sữa, lửa cam duy nhất | Sương mù, nước phát sáng, không có bóng người |

- (mảnh lửa, hoa đăng thật, đèn quán an toàn). Người chơi học: thấy cam là an toàn.
- mặt phẳng trơn bóng như vỏ trứng, thân mờ, đứng yên khi bị nhìn. Không máu, không biến dạng kiểu gore. Khi được trả mặt, mặt hiện ra như vân đá cẩm thạch (nối với làng đá Non Nước).
- áo bà ba, nón lá mờ, chân không chạm đất; đối xứng với ma Hàn mặc hanbok trắng.
- hanbok đen, mũ gat, nhưng có chi tiết hài (khuôn mặt đỏ vì nóng, cầm quạt giấy mua ở chợ).
- áo tơi, nón lá, ghe gỗ có mắt thuyền (như ghe miền Trung).
- lấy cảm hứng từ dáng rồng thời Lý như Cầu Rồng, không dùng rồng phương Tây.
- cách điệu hoá hình khối nhưng giữ silhouette nhận diện (Cầu Rồng, cầu sông Hàn, tượng Phật Bà Sơn Trà nhìn từ xa, Ngũ Hành Sơn).
1 moodboard mỗi thế giới, 6 concept key art (mỗi màn 1 ngày + 1 đêm), turnaround 4 NPC chính + ma trứng, style guide 1 trang.

## Âm thanh và âm nhạc

Âm thanh gánh phần lớn nỗi sợ của game (vì không dùng gore), nên cần đầu tư ngang art.

- mỗi theme ghép một nhạc cụ Việt với một nhạc cụ Hàn: đàn bầu với haegeum (theme Số 15 và ông lái đò), đàn tranh với gayageum (theme ông ngoại), trống chiêng với janggu (finale). Hơi hò bài chòi xứ Quảng cho các cảnh địa phương.
- ngày là ambience thật (tiếng chợ, xe máy, sóng, rao hàng); đêm giảm dần tiếng người, tăng tiếng nước và gió; cõi vong gần như im lặng.
- ma trứng có "tiếng vỏ trứng nứt" khi ở gần; cô hồn có tiếng thì thầm gọi tên; ma da có tiếng nước vỗ ngược chiều. Cần âm thanh 3D (HRTF) cho tai nghe.
- Chợ Hàn, bờ sông lúc Cầu Rồng phun lửa, cầu quay, rừng Sơn Trà, tiếng đục đá Non Nước. Đây vừa là chất liệu vừa là nội dung truyền thông (behind the scenes).
- NPC chính lồng tiếng Hàn và Việt (giọng Quảng); thoại phụ dùng text + tiếng âm ngắn để tiết kiệm.
## UI/UX và accessibility

UI cố gắng tối giản trong lúc chơi (kinh dị cần màn hình sạch), và đặt phần lớn thông tin vào các cuốn sổ trong thế giới game.

| Thành phần | Vai trò | Ghi chú |
| HUD | Số "hơi" còn lại, hướng mảnh lửa | Ẩn khi đứng yên; hơi hiển thị bằng đốm sương trước mặt thay vì thanh máu |
| Sổ Tên | Theo dõi từng vong: tên, kỷ niệm, món ăn, đã tạc mặt chưa | Trung tâm của hệ thống kết; trang chưa đủ hiện mặt trứng trống |
| Sổ Tay Ẩm Thực | 30 món, buff, địa chỉ khu vực thật | Xuất food map |
| Bản đồ | Bản đồ vẽ tay kiểu tờ rơi du lịch | Pin địa điểm thật, lịch Cầu Rồng và cầu quay |
| Ping co-op | Biểu tượng: đèn, món ăn, mắt (đừng nhìn), đi đây, cứu | Thay ngôn ngữ chung giữa người Việt và Hàn |
| Màn hình "Đêm nay ở Đà Nẵng thật" | Hiện sau mỗi kết và trong menu | Lịch sự kiện thật tuần này, link |

- Chế độ bớt sợ (ít jump scare, ma đứng xa hơn), cảnh báo jump scare tuỳ chọn.
- Phụ đề mọi thoại, kèm phụ đề cho âm thanh gameplay ("tiếng vỏ trứng nứt bên trái").
- Mechanic "không nhìn thẳng" có chỉ báo rung màn hình / viền màu thay vì chỉ dựa vào âm thanh.
- Không dùng màu đỏ / xanh lá làm tín hiệu duy nhất.
- Ngôn ngữ: Hàn, Việt, Anh; đổi ngôn ngữ thoại và phụ đề độc lập.
## Tech spec

Game làm PC trước (Steam), co-op tối đa 4 người, bản đồ chia 3 khu lớn (không open world), mobile cân nhắc sau khi PC ổn.

| Tiêu chí | Unreal Engine 5 | Unity 6 (URP) |
| Ánh sáng đêm, sương, nước | Mạnh nhất, lợi thế rõ cho horror | Đủ dùng với stylized, cần tự tune nhiều hơn |
| Co-op | Replication có sẵn trong engine | Cần thêm thư viện netcode |
| Port mobile sau này | Khó, phải làm lại nhiều phần đồ hoạ | Dễ hơn |
| Làm không cần code nhiều | Blueprint | Cần C# |

nếu PC là ưu tiên thật sự và mobile chỉ là "có thể", chọn UE5. Nếu mobile là mục tiêu chắc chắn, chọn Unity 6. Quan trọng hơn: chọn engine mà lead programmer đã ship được game.

- host-authoritative, P2P qua Steam (lobby, invite bạn). Host giữ tiến trình cốt truyện; Sổ Tên và Sổ Tay Ẩm Thực lưu riêng cho từng người.
- lưu tại safe zone (quán ăn) + autosave đầu mỗi đêm; Steam Cloud.
- lịch âm tính trên client; lịch Cầu Rồng, cầu quay, DIFF đọc từ một file JSON nhỏ trên CDN để cập nhật không cần patch. Mất mạng thì bỏ qua event, không khoá gì.
- PC không có GPS, nên bản đầu dùng  + một web app nhỏ để nhận mã cosmetic, nhập mã trong game. Geofence để dành cho bản mobile.
- string table ngay từ ngày đầu, font hỗ trợ Hàn + Việt có dấu; không hard-code chữ trong asset.
- đo các chỉ số ở mục Hook du lịch (lượt xem màn hình đêm nay, mã QR đã nhập, food map đã xuất).
| Mức | GPU | RAM | Mục tiêu |
| Tối thiểu | Tầm GTX 1060 6GB | 8 GB | 1080p, low, 30 fps |
| Đề nghị | Tầm RTX 2060 | 16 GB | 1080p, high, 60 fps |

Git + LFS (hoặc Perforce nếu dùng UE5 với nhiều asset), task board, một wiki thiết kế lấy doc này làm gốc.

## Kiếm tiền và tài trợ

Mô hình đề xuất là , không quảng cáo trong game và không gacha, vì cả hai phá không khí kinh dị và làm hỏng hình ảnh Đà Nẵng.

| Nguồn | Cách làm | Khi nào |
| Demo miễn phí | Prologue + Đêm 1 Màn 1 (khoảng 1 tiếng); vừa là marketing game vừa là quảng bá du lịch | Sau vertical slice |
| Bán game (Steam) | Giá đặt sau khi so với các game indie horror co-op cùng thời lượng (agent cần research) | Ra mắt |
| Đối tác du lịch | Khách sạn, du thuyền, hãng bay, quán ăn trả phí để được đặt mã QR, xuất hiện trong food map hoặc màn hình "Đêm nay ở Đà Nẵng thật" (ghi rõ là nội dung tài trợ) | Từ alpha |
| Thành phố / cơ quan du lịch | Đồng quảng bá, hỗ trợ quyền dùng hình ảnh và tên sự kiện, có thể hỗ trợ kinh phí | Pitch bằng vertical slice |
| Grant văn hoá, sáng tạo | Tìm quỹ hỗ trợ nội dung sáng tạo / giao lưu văn hoá Việt Hàn (agent cần research chương trình cụ thể và điều kiện cho team Việt Nam) | Pre-production |
| DLC | "Trạm Dừng Busan" và các đêm event theo mùa | Sau ra mắt |
| Merch và trải nghiệm | Mặt đá ma trứng làm cùng làng đá Non Nước, Sổ Tay Ẩm Thực bản in, tour "Đêm Rồng" theo lộ trình game | Sau ra mắt |

nhà tài trợ không được thay đổi cốt truyện hay nguyên tắc nhạy cảm; mọi nội dung tài trợ được gắn nhãn.

## Team cần có

Team được tuyển theo 3 đợt gắn với lộ trình; đợt 1 chỉ cần 4 đến 5 người để làm xong vertical slice, chưa cần đủ team ngay.

| Đợt | Vai trò | Việc chính | Ghi chú |
| 1. Pre-production + vertical slice | Owner / game director | Giữ tầm nhìn, producer, pitch đối tác | Có sẵn |
| 1 | Lead programmer | Chọn engine, core loop, co-op | Vai trò quan trọng nhất, tuyển trước |
| 1 | Environment artist 3D | Khu sông Hàn, Cầu Rồng, cầu quay | Ưu tiên người biết Đà Nẵng |
| 1 | Concept artist | Moodboard, key art, thiết kế ma và NPC | Có thể part-time |
| 1 | Narrative writer (Việt) + cộng tác viên Hàn | Thoại, Sổ Tên, lore | Cộng tác viên Hàn duyệt văn hoá và kính ngữ |
| 2. Production | Gameplay programmer | Puzzle, ma AI, hệ thống kết |  |
| 2 | Character artist + animator | NPC, ma, người chơi |  |
| 2 | Sound designer / composer | Âm thanh 3D, nhạc giao thoa, thu âm tại Đà Nẵng |  |
| 2 | Level designer | Màn 2, 3; nhịp ngày đêm |  |
| 2 | Partnership / BD | Đối tác du lịch, QR, tài trợ | Có thể là owner kiêm |
| 3. Polish + ra mắt | QA (có người chơi Hàn) | Test co-op, bản địa hoá |  |
| 3 | Community / marketing Hàn và Việt | Steam page, demo, creator Hàn |  |
| 3 | Voice actor Hàn, Việt | Lồng tiếng NPC chính | Thuê theo dự án |

## Lộ trình sản xuất

Dự án đi qua 6 phase, mỗi phase chỉ mở khi qua gate trước đó; vertical slice Màn 1 là mốc quyết định vì nó vừa kiểm chứng core loop vừa là công cụ đi gọi tiền và tuyển người.

Thời lượng tính cho team tuyển dần theo 3 đợt ở mục Team; có đủ team sớm thì phase 3 rút ngắn được nhiều nhất. Agent nên chia mỗi phase thành sprint 2 tuần với một build chơi được cuối mỗi tháng.

## Rủi ro và cách xử lý

Rủi ro lớn nhất là scope vượt sức team trong khi đang tuyển dần; cách xử lý chung là mỗi phase có gate rõ và luôn giữ một bản chơi được.

| Rủi ro | Mức | Dấu hiệu sớm | Cách xử lý |
| Scope quá lớn (3 màn, co-op, 3 ngôn ngữ, 42 vong) | Cao | Vertical slice trễ quá 2 lần dự kiến | Thứ tự cắt: geofence → đoạn Hội An → 4 nhân vật còn 2 → co-op online còn 2 người; không cắt kết và cầu quay |
| Chưa tuyển được lead programmer | Cao | Sau 2 tháng vẫn chưa chốt engine | Làm paper prototype + level greybox trong khi chờ; cân nhắc thuê outsource cho vertical slice |
| Sai văn hoá Hàn hoặc tín ngưỡng Việt | Cao | Phản hồi tiêu cực trong playtest | Duyệt văn hoá trước khi khoá kịch bản (mục Nguyên tắc nhạy cảm) |
| Không được dùng tên DIFF / hình ảnh chính thức | Trung bình | Chưa có trả lời khi làm Màn 3 | Finale dùng "Lễ hội pháo hoa sông Hàn" hư cấu, không dùng logo |
| Lịch thật thay đổi (Cầu Rồng, cầu quay, DIFF) | Thấp | Nguồn mới khác lịch cũ | Lịch nằm trong JSON trên CDN, sửa không cần patch |
| Kinh dị làm khách du lịch sợ Đà Nẵng | Trung bình | Playtest nói "không muốn đến" | Ngày luôn đẹp; kết luôn ấm; chế độ bớt sợ; test riêng với người không chơi horror |
| Team phân tán, làm chậm kéo dài | Trung bình | Không có build mới trong 1 tháng | Build chơi được mỗi tháng, playtest công khai nhỏ để giữ động lực |

## Việc cho agent lập kế hoạch

Agent dùng doc này làm nguồn thiết kế; trước khi lên roadmap cần chốt các câu hỏi dưới đây với owner.

- Game hiện đã có gì (engine, màn, asset, số người làm)? Doc này viết như bản thiết kế đích; agent cần so với hiện trạng để ra kế hoạch sửa.
- Target player và platform chính thức (giả định hiện tại: PC trước, mobile sau).
- Người trả tiền / đối tác: tự phát hành, Sở Văn hoá Thể thao và Du lịch Đà Nẵng, hãng bay, khách sạn? Ảnh hưởng tới việc dùng tên DIFF, hình ảnh Cầu Rồng.
- Quyền dùng tên và nhận diện "DIFF" trong game.
- Scope: có làm đoạn Hội An ở Màn 3 không.
- Co-op online hay chỉ local / solo cho bản đầu.
- Lịch thật của Cầu Rồng và cầu quay: lấy từ nguồn chính thức của thành phố.
(chưa kiểm chứng trong lần research này): dokkaebibul và việc Dokkaebi thách vật ssireum, gậy dokkaebi bangmangi; tích tiều phu xem tiên đánh cờ kiểu Hàn; cây thần làng dangsan namu; nơi đổ bộ cụ thể của nhóm Kim Tae-hwang; cây đa cổ thụ trên Sơn Trà.

vertical slice Màn 1 (Đêm 1 + Cầu quay + boss) để test core loop và mechanic "không nhìn thẳng" trước, rồi mới làm Màn 2, 3 và hệ thống kết.

## Nguồn

Nguồn lấy từ kết quả tìm kiếm ngày 3/11/2026; agent nên mở lại trang gốc trước khi dùng số liệu.

- Rằm tháng Bảy, Vu Lan, cúng cô hồn:
- Baekjung, Ullambana ở Hàn: ,
- Động Âm Phủ và tích Mục Kiền Liên:
- Truyền thuyết trứng rồng:
- Tích Bàn Cờ Tiên Sơn Trà:
- Ma trứng:
- Jeoseung Saja: ,
- Mul gwishin:
- Ma da:
- Kim Tae-hwang 1687:
- Cầu Rồng phun lửa: ,
- Cầu sông Hàn quay, chợ đêm Sơn Trà:
- DIFF 2026: ,
- Khách Hàn tại Đà Nẵng 2026:
