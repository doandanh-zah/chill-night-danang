import {STREET_COPY} from './copy.js';
// Only neutral shell controls may fall back to the retained compatibility table.
export const MIQUANG_SHELL_KEYS=new Set(`
name solo host join code settings howto back sensitivity
volume ambientVolume quality q_low q_medium q_high fpsCap lang
lobby roomCode copy copied players start waitingHost leave you hostTag
micOn micOff micAsk micDenied connecting creating loading
errJoin errHost errFull errStarted hostLost errMap
navMap navWest navEast navRiverside holdKey holdTouch nobody noDismount
left spectating nextHint again menu resume paused clickToPlay rotate
time breath holdBreath holdBreathTouch bikeHint
b_interact b_crouch b_flash b_sprint b_breath b_mic
`.trim().split(/\s+/));
// New neutral controls/status codes live in V2; no retired-story fallback.
export const MIQUANG_SHELL_COPY={
 vi:{ready:'Sẵn sàng',notReady:'Chưa sẵn sàng',waitingReady:'Đang chờ mọi người sẵn sàng…',retry:'Thử lại',cancel:'Hủy',reconnect:'Kết nối lại',deafen:'Tắt tiếng nhóm',undeafen:'Bật tiếng nhóm',retryAudio:'Thử phát âm thanh',voiceDevices:'Thiết bị âm thanh',defaultDevice:'Mặc định hệ thống',
  'secure-context-required':'Mic cần trang HTTPS.',
  'permission-denied':'Quyền mic bị từ chối. Cho phép mic trong cài đặt trình duyệt rồi thử lại.',
  'device-not-found':'Không tìm thấy mic đã chọn. Chọn thiết bị khác rồi thử lại.',
  'device-busy':'Mic đang bận hoặc không mở được. Kiểm tra thiết bị rồi thử lại.',
  'capture-aborted':'Việc mở mic đã bị hủy. Bấm thử lại khi sẵn sàng.',
  'microphone-unavailable':'Không mở được mic. Kiểm tra thiết bị và quyền truy cập.',
  'track-replacement-retrying':'Đang kết nối lại mic với nhóm…',
  'microphone-disconnected':'Mic đã ngắt. Chọn thiết bị rồi bật lại.',
  'output-selection-unsupported':'Trình duyệt này dùng loa mặc định của hệ thống.',
  'output-selection-failed':'Chưa đổi được loa. Kiểm tra thiết bị rồi thử lại.',
  'ice-refresh-failed':'Chưa lấy được cấu hình kết nối âm thanh. Kiểm tra mạng rồi thử lại.'},
 en:{ready:'Ready',notReady:'Not ready',waitingReady:'Waiting for everyone to be ready…',retry:'Retry',cancel:'Cancel',reconnect:'Reconnect',deafen:'Mute group audio',undeafen:'Unmute group audio',retryAudio:'Retry audio playback',voiceDevices:'Audio devices',defaultDevice:'System default',
  'secure-context-required':'Microphone access requires HTTPS.',
  'permission-denied':'Microphone permission denied. Allow it in browser settings, then retry.',
  'device-not-found':'The selected microphone was not found. Choose another device and retry.',
  'device-busy':'The microphone is busy or could not open. Check the device and retry.',
  'capture-aborted':'Microphone capture was cancelled. Retry when ready.',
  'microphone-unavailable':'The microphone could not open. Check the device and browser permission.',
  'track-replacement-retrying':'Reconnecting the microphone to the group…',
  'microphone-disconnected':'The microphone disconnected. Choose a device and enable it again.',
  'output-selection-unsupported':'This browser uses the system default speaker.',
  'output-selection-failed':'The speaker could not be changed. Check the device and retry.',
  'ice-refresh-failed':'Audio connection settings could not load. Check your connection and retry.'},
};
export const MIQUANG_COPY={
 vi:{...MIQUANG_SHELL_COPY.vi,...STREET_COPY.vi,tagline:'Đà Nẵng về khuya. Mua đồ, nấu mì Quảng, dựng bàn thờ trước Cầu Rồng.',introFeed:STREET_COPY.vi.team_intro,howtoText:'<b>Mục tiêu:</b> cả đội cùng mua nguyên liệu, nấu mì Quảng và dựng bàn thờ trước Cầu Rồng. Bánh bao là lễ vật bắt buộc.<br><b>Tiền và nước:</b> nhặt tiền, mua nước rồi thương lượng bán cho khách vong để kiếm tiền mua đồ.<br><b>Nguy hiểm:</b> tránh ma đuổi; lên vỉa hè khi nhóm xe tới. Cả đội chỉ có chung ba mạng.',caught:'{n} bị bắt.',youDied:'CẢ ĐỘI MẤT MỘT MẠNG',win:'LỄ VẬT ĐÃ ĐỦ',lose:'CẢ ĐỘI ĐÃ HẾT BA MẠNG',survivors:'Mạng chung còn lại',pickWater:'Nhặt chai nước',gotWater:'{n} nhặt một chai nước',gotCash:'{n} nhặt {v}',nav_item:'Vật phẩm',nav_shrine:'Bàn thờ trước Cầu Rồng',journal:'Hướng dẫn',journalBtn:'Hướng dẫn',journalHint:'J / nút Hướng dẫn để đóng'},
 en:{...MIQUANG_SHELL_COPY.en,...STREET_COPY.en,tagline:'Late-night Da Nang. Shop, cook mì Quảng and set an altar at Dragon Bridge.',introFeed:STREET_COPY.en.team_intro,howtoText:'<b>Goal:</b> shop for ingredients, cook mì Quảng and build an altar at Dragon Bridge. Buns are a required offering.<br><b>Cash and water:</b> collect cash, buy bottled water and negotiate with ghost tourists to fund supplies.<br><b>Danger:</b> avoid the ghost and use the sidewalk when the convoy approaches. The whole team shares exactly three lives.',caught:'{n} was caught.',youDied:'THE TEAM LOST ONE LIFE',win:'THE OFFERINGS ARE READY',lose:'ALL THREE TEAM LIVES ARE GONE',survivors:'Shared lives remaining',pickWater:'Pick up bottled water',gotWater:'{n} picked up bottled water',gotCash:'{n} picked up {v}',nav_item:'Item',nav_shrine:'Dragon Bridge altar',journal:'Guide',journalBtn:'Guide',journalHint:'J / Guide to close'},
};
