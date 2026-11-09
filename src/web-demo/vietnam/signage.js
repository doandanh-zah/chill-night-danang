const FOLK = ['Cô Ba', 'Chú Tư', 'Bà Sáu', 'Dì Bảy', 'Ông Tám', 'Út Mười', 'Thím Hai', 'Cô Chín', 'Bà Năm', 'Cô Lài'];
const PLACE = ['Gió Sông', 'Hiên Nhà', 'Lá Me', 'Ghế Đẩu', 'Hạt Mưa', 'Ngõ Nhỏ', 'Hoa Sứ', 'Mây Chiều', 'Bờ Kè', 'Nắng Sớm'];
const FOOD = ['BÁNH CANH', 'BÚN CHẢ CÁ', 'MÌ QUẢNG', 'BÁNH TRÁNG', 'CHÈ', 'CƠM NIÊU', 'NƯỚC MÍA'];
const TRADE = {
  books: 'NHÀ SÁCH', clothes: 'MAY ĐO', sewing: 'MAY VÁ', jewelry: 'NỮ TRANG',
  bakery: 'BÁNH MÌ', pastry: 'BÁNH NGỌT', confectionery: 'BÁNH KẸO', chocolate: 'BÁNH KẸO',
  guest_house: 'NHÀ NGHỈ', travel_agency: 'DU LỊCH', computer: 'MÁY TÍNH',
  car_repair: 'SỬA XE', car_parts: 'PHỤ TÙNG', tyres: 'VÁ VỎ', bicycle: 'XE ĐẠP', motorcycle: 'SỬA XE', car: 'GARA',
  beauty: 'LÀM ĐẸP', massage: 'CHĂM SÓC SỨC KHỎE', hairdresser: 'CẮT TÓC',
  mobile_phone: 'SỬA ĐIỆN THOẠI', electronics: 'ĐIỆN GIA DỤNG', radiotechnics: 'SỬA RADIO',
  greengrocer: 'RAU QUẢ', butcher: 'THỰC PHẨM', beverages: 'NƯỚC GIẢI KHÁT',
  shoes: 'GIÀY DÉP', bag: 'TÚI VẢI', furniture: 'BÀN GHẾ', watches: 'ĐỒNG HỒ',
  stationery: 'VĂN PHÒNG PHẨM', cosmetics: 'MỸ PHẨM', baby_goods: 'ĐỒ EM BÉ',
  copyshop: 'PHOTOCOPY', laundry: 'GIẶT ỦI', toys: 'ĐỒ CHƠI', photo: 'ẢNH MÀU',
  gift: 'QUÀ LƯU NIỆM', art: 'TRANH', optician: 'KÍNH MẮT', sports: 'THỂ THAO',
};
export function fictionalSign(id, kind = '', original = '') {
  let hash = 2166136261;
  for (const c of String(id)) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  const who = FOLK[hash % FOLK.length], place = PLACE[(hash >>> 8) % PLACE.length];
  if (TRADE[kind]) return `${TRADE[kind]} ${place}`;
  const category = `${kind} ${original}`.toLowerCase();
  if (/hotel|hostel|khách sạn/.test(category)) return `NHÀ NGHỈ ${place}`;
  if (/bank|ngân hàng/.test(category)) return `NGÂN HÀNG ${place}`;
  if (/cafe|coffee|cà phê/.test(category)) return `CÀ PHÊ ${place}`;
  if (/restaurant|food|quán|bún|bánh|mì/.test(category)) return `${FOOD[(hash >>> 16) % FOOD.length]} ${who}`;
  if (/pharmacy|thuốc/.test(category)) return `HIỆU THUỐC ${place}`;
  if (/shop|store|tạp hóa|convenience/.test(category)) return `TẠP HÓA ${who}`;
  return `GÓC PHỐ ${place}`;
}
