-- ============================================================
-- FILE DỮ LIỆU MẪU (SAMPLE DATA SEED) CHO PHÒNG HỒ CHÍ MINH
-- Bạn có thể chạy trực tiếp SQL này tại Supabase SQL Editor
-- ============================================================

-- 1. Dữ liệu mẫu bảng: Tên Báo (bao)
INSERT INTO public.bao (stt, ten_bao) VALUES
  (1, 'Báo Nhân Dân'),
  (2, 'Báo Quân đội Nhân dân'),
  (3, 'Báo Pháp luật Việt Nam'),
  (4, 'Báo Phụ nữ Việt Nam'),
  (5, 'Báo Tiền Phong'),
  (6, 'Báo Sức khoẻ & Đời sống'),
  (7, 'Báo Thể thao & Văn hoá'),
  (8, 'Báo Văn Nghệ'),
  (9, 'Báo Văn hoá'),
  (10, 'Báo Công an Nhân dân'),
  (11, 'Báo địa phương'),
  (12, 'Tạp chí Văn nghệ Quân đội'),
  (13, 'Tạp chí Xây dựng Đảng'),
  (14, 'Tạp chí Cộng sản'),
  (15, 'Nguyệt san Sự kiện & Nhân chứng'),
  (16, 'Tạp chí Da cam Việt Nam')
ON CONFLICT DO NOTHING;

-- 2. Dữ liệu mẫu bảng: Cấp Phát Báo (cap_phat_bao)
INSERT INTO public.cap_phat_bao (ten_bao, don_vi, ngay_dang_ky) VALUES
  ('Báo Nhân Dân', 'Đại đội 1 - Tiểu đoàn 1', '2024-07-01'),
  ('Báo Quân đội Nhân dân', 'Đại đội 2 - Tiểu đoàn 1', '2024-07-01'),
  ('Tạp chí Văn nghệ Quân đội', 'Chi đoàn Cơ quan', '2024-07-02'),
  ('Tạp chí Cộng sản', 'Ban CHQS Đơn vị', '2024-07-05'),
  ('Nguyệt san Sự kiện & Nhân chứng', 'Đại đội 3 - Tiểu đoàn 1', '2024-07-08')
ON CONFLICT DO NOTHING;

-- 3. Dữ liệu mẫu bảng: Đăng Ký Sách (books)
INSERT INTO public.books (stt, ngay_vao_so, tac_gia, ten_sach, xuat_ban_noi, xuat_ban_nam, so_luong_kho, so_luong_trang, tien, ghi_chu) VALUES
  (1, '2024-01-15', 'Hồ Chí Minh', 'Hồ Chí Minh toàn tập - Tập 1', 'NXB Chính trị Quốc gia Sự thật', 2021, '16x24 cm', 650, 250000, 'Sách quý, bài trí tại tủ sách truyền thống'),
  (2, '2024-02-10', 'Hồ Chí Minh', 'Nhật ký trong tù', 'NXB Văn học', 2020, '13x19 cm', 240, 95000, 'Phục vụ đọc tại chỗ và nghiên cứu'),
  (3, '2024-03-05', 'Viện Lịch sử Quân sự', 'Bác Hồ với lực lượng vũ trang nhân dân', 'NXB Quân đội nhân dân', 2022, '14.5x20.5 cm', 480, 180000, 'Tài liệu sinh hoạt chính trị truyền thống'),
  (4, '2024-04-12', 'Nhiều tác giả', 'Đại tướng Võ Nguyên Giáp - Danh tướng thời đại', 'NXB Quân đội nhân dân', 2023, '16x24 cm', 520, 210000, 'Sách tham khảo lịch sử quân sự'),
  (5, '2024-05-19', 'Bộ Quốc phòng', 'Lịch sử Quân đội Nhân dân Việt Nam (1944-2024)', 'NXB Quân đội nhân dân', 2024, '19x27 cm', 890, 350000, 'Bổ sung dịp kỷ niệm ngày 19/5')
ON CONFLICT DO NOTHING;

-- 4. Dữ liệu mẫu bảng: Quản Lý Vật Tư (vat_tu)
INSERT INTO public.vat_tu (stt, ten_vat_tu, tinh_trang, so_luong, nam_nhan, nien_han, ghi_chu) VALUES
  (1, 'Tượng Bác Hồ bằng đồng', 1, 1, 2022, 20, 'Đặt tại vị trí trang trọng giữa Phòng Hồ Chí Minh'),
  (2, 'Tủ sách gỗ gụ 4 cánh kính', 2, 2, 2021, 15, 'Đựng tài liệu và sách lịch sử'),
  (3, 'Bộ bàn ghế đọc sách (1 bàn 6 ghế)', 2, 3, 2023, 10, 'Phục vụ cán bộ chiến sĩ đọc sách, học tập'),
  (4, 'Tivi Samsung 65 inch trình chiếu tư liệu', 1, 1, 2023, 8, 'Trình chiếu video truyền thống và tin tức'),
  (5, 'Hệ thống loa phát thanh âm thanh nội bộ', 3, 1, 2020, 5, 'Phát thanh tin tức buổi sáng và buổi chiều')
ON CONFLICT DO NOTHING;

-- 5. Dữ liệu mẫu bảng: Mượn Trả Sách (muon_tra)
INSERT INTO public.muon_tra (stt, ho_ten, ten_sach, thoi_gian_muon, thoi_gian_tra, ky_ten, ghi_chu) VALUES
  (1, 'Trung úy Nguyễn Văn An', 'Hồ Chí Minh toàn tập - Tập 1', '2024-06-01', '2024-06-10', 'An', 'Đã trả đúng hạn, sách nguyên vẹn'),
  (2, 'Đại úy Trần Thị Bình', 'Nhật ký trong tù', '2024-06-15', NULL, 'Bình', 'Đang mượn phục vụ viết bài thu hoạch'),
  (3, 'Thiếu úy Lê Hoàng Cường', 'Bác Hồ với lực lượng vũ trang nhân dân', '2024-07-01', NULL, 'Cường', 'Mượn nghiên cứu chuyên đề'),
  (4, 'Thượng úy Phạm Minh Đức', 'Đại tướng Võ Nguyên Giáp', '2024-05-20', '2024-05-28', 'Đức', 'Đã trả')
ON CONFLICT DO NOTHING;

-- 6. Dữ liệu mẫu bảng: Hoạt Động Phòng (hoat_dong)
INSERT INTO public.hoat_dong (stt, thoi_gian, noi_dung, quan_so, ket_qua) VALUES
  (1, '2024-05-19', 'Tổ chức sinh hoạt chuyên đề kỷ niệm 134 năm Ngày sinh Chủ tịch Hồ Chí Minh (19/5/1890 - 19/5/2024)', 45, '100% cán bộ, chiến sĩ tham gia đầy đủ, lắng nghe báo cáo chuyên đề và xem phim tư liệu. Đạt loại Giỏi.'),
  (2, '2024-06-05', 'Tọa đàm thanh niên "Học tập và làm theo tư tưởng, đạo đức, phong cách Hồ Chí Minh"', 38, 'Có 8 ý kiến phát biểu chất lượng, trao đổi sôi nổi. Đơn vị biểu dương 3 cá nhân tiêu biểu.'),
  (3, '2024-07-10', 'Kiểm tra, rà soát và vệ sinh bảo quản hệ thống vật tư, sách báo Phòng Hồ Chí Minh', 12, 'Hoàn thành phân loại 150 đầu sách, lau chùi bảo quản tủ sách và thiết bị âm thanh.')
ON CONFLICT DO NOTHING;

-- 7. Dữ liệu mẫu bảng: Phát Thanh Nội Bộ (phat_thanh)
INSERT INTO public.phat_thanh (tieu_de, tuan, thang, nam, file_url, file_name, ghi_chu) VALUES
  ('Bản tin phát thanh tuyên truyền Kỷ niệm Ngày sinh Chủ tịch Hồ Chí Minh', 3, 5, 2024, 'https://res.cloudinary.com/demo/video/upload/sample.mp3', 'ban-tin-19-5.mp3', 'Phát sóng lúc 06h00 và 17h30'),
  ('Chương trình đọc truyện đêm khuya: Những câu chuyện về Bác Hồ', 1, 7, 2026, 'https://res.cloudinary.com/demo/video/upload/sample.mp3', 'doc-truyen-bac-ho.mp3', 'Phát sóng tối thứ 6'),
  ('Bản tin thi đua Quyết thắng tháng 7/2026', 2, 7, 2026, 'https://res.cloudinary.com/demo/video/upload/sample.mp3', 'thi-dua-quyet-thang.mp3', 'Thông báo kết quả thi đua đợt 1')
ON CONFLICT DO NOTHING;
