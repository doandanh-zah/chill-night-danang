# Reference map finalist — 29/11/2026

Mục đích: định hướng hình học và nhịp phố; không dùng ảnh làm texture. Ảnh gốc nằm ngoài repo ở `../finalist-map-artifacts/references/`, không được đưa vào `public/`.

| Nguồn đã mở | Quyền và niên đại | Quan sát trực tiếp | Không suy ra từ ảnh |
|---|---|---|---|
| [Bạch Đằng hướng bắc](https://commons.wikimedia.org/wiki/File:Bach_Dang_DN_northward.JPG), Dragfyre | CC BY-SA 3.0, 15/09/2010; ảnh tải về đối chiếu bằng mắt | Hàng cây lớn, vỉa hè ven sông khá mở; mép đường có bó vỉa; khối thấp phía đối diện bị cây che nhiều; đèn thân mảnh | Không đo được chiều rộng bằng mét, chiều cao nhà sau cây hoặc hiện trạng năm 2026 |
| [Bạch Đằng hướng nam](https://commons.wikimedia.org/wiki/File:Bach_Dang_DN_southward.JPG), Dragfyre | CC BY-SA 3.0, 15/09/2010; ảnh tải về đối chiếu bằng mắt | Sông và dải đi bộ một phía, dãy mặt tiền khác cao độ phía kia; tầng trệt thương mại, biển ngang, mái che nhỏ; nhà thấp và khối khách sạn xen nhau; mặt bên/đỉnh nhà nhìn thấy rõ | Không xem tên file/hướng EXIF là trắc địa chính xác; không áp chiều cao/tầng của ảnh này lên một footprint nhiệm vụ cụ thể |

Giấy phép ảnh: [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Tác giả, nguồn và giấy phép phải đi cùng nếu sau này phân phối ảnh/biến thể; gói khảo sát hiện chỉ lưu link và ghi chú. Hai ảnh cũ dùng để nhận diện ngôn ngữ phố, không chứng minh vị trí cầu hay hiện trạng mặt tiền. Chưa có ảnh đã kiểm theo từng cửa hàng Trần Phú/bờ đông; các khu này vẫn cần reference bổ sung.

[Cổng du lịch thành phố: Cầu Rồng](https://danangfantasticity.com/en/places-to-visit/dragon-bridge) mô tả liên kết sông Hàn với trục Bạch Đằng/Trần Phú. Dùng làm kiểm tra tương quan tổng thể, không sao chép hình và không lấy lịch sự kiện/luật giao thông làm gameplay.

Nguồn hình học đang có: `public/assets/data/danang-map.json`, OpenStreetMap, ODbL-1.0, credit `© OpenStreetMap contributors`, mốc dữ liệu 08/10/2026; giữ [copyright/attribution OSM](https://www.openstreetmap.org/copyright). `danang-streets.json` là bake tương ứng cùng source hash. Các hash đầy đủ nằm trong `evidence/survey.json`.

## Phân biệt quan sát và ước lượng

- Quan sát từ dữ liệu: footprint, trục đường/sông/cầu, ID, hình học và chiều cao đang bake. Đây là số liệu của source, không phải đo hiện trường mới.
- Quan sát từ ảnh: nhịp mặt tiền, chênh cao mái, hàng cây, dải đi bộ và bề mặt kín nhìn thấy được.
- Ước lượng nghệ thuật: chiều cao nhà không có tag, khoảng lùi, độ sâu mái che, màu/sự cũ của sơn, số tầng và các nhà `infill/*`. Hàm `buildingHeight` hiện có fallback 9,9–19,8 m, một số loại/địa danh có ngoại lệ. Không gọi các giá trị này là chiều cao quan sát thực tế.
- Đề xuất sau base chung: giữ đường–sông–cầu từ cặp dữ liệu đã ghim; thay nhịp silhouette/mái/khối kín trong sáu khu ưu tiên theo reference phù hợp. Không mở diện tích hoặc dời nhiệm vụ để làm đẹp góc chụp.
