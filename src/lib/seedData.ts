import { db } from "@/lib/db";

export async function seedSampleData() {
  try {
    // 1. Seed Bao (Tên báo)
    const sampleBao = [
      { stt: 1, ten_bao: "Báo Nhân Dân" },
      { stt: 2, ten_bao: "Báo Quân đội Nhân dân" },
      { stt: 3, ten_bao: "Báo Pháp luật Việt Nam" },
      { stt: 4, ten_bao: "Báo Phụ nữ Việt Nam" },
      { stt: 5, ten_bao: "Báo Tiền Phong" },
      { stt: 6, ten_bao: "Báo Sức khoẻ & Đời sống" },
      { stt: 7, ten_bao: "Báo Thể thao & Văn hoá" },
      { stt: 8, ten_bao: "Báo Văn Nghệ" },
      { stt: 9, ten_bao: "Báo Văn hoá" },
      { stt: 10, ten_bao: "Báo Công an Nhân dân" },
      { stt: 11, ten_bao: "Báo địa phương" },
      { stt: 12, ten_bao: "Tạp chí Văn nghệ Quân đội" },
      { stt: 13, ten_bao: "Tạp chí Xây dựng Đảng" },
      { stt: 14, ten_bao: "Tạp chí Cộng sản" },
      { stt: 15, ten_bao: "Nguyệt san Sự kiện & Nhân chứng" },
      { stt: 16, ten_bao: "Tạp chí Da cam Việt Nam" },
    ];

    const { error: errBao } = await db.from("bao").upsert(sampleBao, { onConflict: "stt" });

    if (errBao) console.error("Lỗi seed báo:", errBao);

    // Get inserted bao list for mapping ID
    const { data: rawBaoList } = await db.from("bao").select("id, ten_bao");
    const baoList = (rawBaoList || []) as { id: string; ten_bao: string }[];

    // 2. Seed Cap Phat Bao
    const sampleCapPhatBao = [
      {
        ten_bao: "Báo Nhân Dân",
        don_vi: "Đại đội 1 - Tiểu đoàn 1",
        ngay_dang_ky: "2024-07-01",
        bao_id:
          baoList?.find((b: { id: string; ten_bao: string }) => b.ten_bao.includes("Nhân Dân"))
            ?.id || null,
      },
      {
        ten_bao: "Báo Quân đội Nhân dân",
        don_vi: "Đại đội 2 - Tiểu đoàn 1",
        ngay_dang_ky: "2024-07-01",
        bao_id:
          baoList?.find((b: { id: string; ten_bao: string }) => b.ten_bao.includes("Quân đội"))
            ?.id || null,
      },
      {
        ten_bao: "Tạp chí Văn nghệ Quân đội",
        don_vi: "Chi đoàn Cơ quan",
        ngay_dang_ky: "2024-07-02",
        bao_id:
          baoList?.find((b: { id: string; ten_bao: string }) =>
            b.ten_bao.includes("Văn nghệ Quân đội"),
          )?.id || null,
      },
      {
        ten_bao: "Tạp chí Cộng sản",
        don_vi: "Ban CHQS Đơn vị",
        ngay_dang_ky: "2024-07-05",
        bao_id:
          baoList?.find((b: { id: string; ten_bao: string }) => b.ten_bao.includes("Cộng sản"))
            ?.id || null,
      },
      {
        ten_bao: "Nguyệt san Sự kiện & Nhân chứng",
        don_vi: "Đại đội 3 - Tiểu đoàn 1",
        ngay_dang_ky: "2024-07-08",
        bao_id:
          baoList?.find((b: { id: string; ten_bao: string }) => b.ten_bao.includes("Sự kiện"))
            ?.id || null,
      },
    ];

    const { error: errCapPhat } = await db.from("cap_phat_bao").insert(sampleCapPhatBao);
    if (errCapPhat) console.error("Lỗi seed cấp phát báo:", errCapPhat);

    // 2b. Seed Vi Tri & Don Vi
    const { INITIAL_VI_TRI_DATA, INITIAL_DON_VI_DATA } = await import("@/lib/db");
    const { error: errViTri } = await db
      .from("vi_tri")
      .upsert(INITIAL_VI_TRI_DATA, { onConflict: "ten" });
    if (errViTri) console.error("Lỗi seed vị trí:", errViTri);

    const { error: errDonVi } = await db
      .from("don_vi")
      .upsert(INITIAL_DON_VI_DATA, { onConflict: "ten" });
    if (errDonVi) console.error("Lỗi seed đơn vị:", errDonVi);

    // 3. Seed Books (Đăng ký sách)
    const sampleBooks = [
      {
        stt: 1,
        ma_so_sach: "MS-001",
        ngay_vao_so: "2024-01-15",
        tac_gia: "Hồ Chí Minh",
        ten_sach: "Hồ Chí Minh toàn tập - Tập 1",
        xuat_ban_noi: "NXB Chính trị Quốc gia Sự thật",
        xuat_ban_nam: 2021,
        so_luong_kho: "16x24 cm",
        so_luong_trang: 650,
        tien: 250000,
        vi_tri: "Kệ Bác Hồ",
        ghi_chu: "Sách quý, bài trí tại tủ sách truyền thống",
      },
      {
        stt: 2,
        ma_so_sach: "MS-002",
        ngay_vao_so: "2024-02-10",
        tac_gia: "Hồ Chí Minh",
        ten_sach: "Nhật ký trong tù",
        xuat_ban_noi: "NXB Văn học",
        xuat_ban_nam: 2020,
        so_luong_kho: "13x19 cm",
        so_luong_trang: 240,
        tien: 95000,
        vi_tri: "Tủ 1 - Tầng 1",
        ghi_chu: "Phục vụ đọc tại chỗ và nghiên cứu",
      },
      {
        stt: 3,
        ma_so_sach: "MS-003",
        ngay_vao_so: "2024-03-05",
        tac_gia: "Viện Lịch sử Quân sự",
        ten_sach: "Bác Hồ với lực lượng vũ trang nhân dân",
        xuat_ban_noi: "NXB Quân đội nhân dân",
        xuat_ban_nam: 2022,
        so_luong_kho: "14.5x20.5 cm",
        so_luong_trang: 480,
        tien: 180000,
        vi_tri: "Tủ sách Truyền thống",
        ghi_chu: "Tài liệu sinh hoạt chính trị truyền thống",
      },
      {
        stt: 4,
        ma_so_sach: "MS-004",
        ngay_vao_so: "2024-04-12",
        tac_gia: "Nhiều tác giả",
        ten_sach: "Đại tướng Võ Nguyên Giáp - Danh tướng thời đại",
        xuat_ban_noi: "NXB Quân đội nhân dân",
        xuat_ban_nam: 2023,
        so_luong_kho: "16x24 cm",
        so_luong_trang: 520,
        tien: 210000,
        vi_tri: "Tủ 1 - Tầng 2",
        ghi_chu: "Sách tham khảo lịch sử quân sự",
      },
      {
        stt: 5,
        ma_so_sach: "MS-005",
        ngay_vao_so: "2024-05-19",
        tac_gia: "Bộ Quốc phòng",
        ten_sach: "Lịch sử Quân đội Nhân dân Việt Nam (1944-2024)",
        xuat_ban_noi: "NXB Quân đội nhân dân",
        xuat_ban_nam: 2024,
        so_luong_kho: "19x27 cm",
        so_luong_trang: 890,
        tien: 350000,
        vi_tri: "Tủ 2 - Tầng 1",
        ghi_chu: "Bổ sung dịp kỷ niệm ngày 19/5",
      },
    ];

    const { error: errBooks } = await db.from("books").upsert(sampleBooks, { onConflict: "stt" });
    if (errBooks) console.error("Lỗi seed sách:", errBooks);

    // 4. Seed Vat Tu (Vật tư)
    const sampleVatTu = [
      {
        stt: 1,
        ten_vat_tu: "Tượng Bác Hồ bằng đồng",
        so_the_tai_san: "TS-2022-001",
        tinh_trang: 1,
        so_luong: 1,
        nam_nhan: 2022,
        nien_han: 20,
        don_vi_nhan: "c1",
        lich_su_cap_phat: [{ don_vi: "c1", ngay_thay_doi: "15/01/2022 08:00" }],
        ghi_chu: "Đặt tại vị trí trang trọng giữa Phòng Hồ Chí Minh",
      },
      {
        stt: 2,
        ten_vat_tu: "Tủ sách gỗ gụ 4 cánh kính",
        so_the_tai_san: "TS-2021-008",
        tinh_trang: 2,
        so_luong: 2,
        nam_nhan: 2021,
        nien_han: 15,
        don_vi_nhan: "c3",
        lich_su_cap_phat: [
          { don_vi: "c2", ngay_thay_doi: "10/02/2021 09:00" },
          { don_vi: "c3", ngay_thay_doi: "15/05/2024 14:30" },
        ],
        ghi_chu: "Đựng tài liệu và sách lịch sử",
      },
      {
        stt: 3,
        ten_vat_tu: "Bộ bàn ghế đọc sách (1 bàn 6 ghế)",
        so_the_tai_san: null,
        tinh_trang: 2,
        so_luong: 3,
        nam_nhan: 2023,
        nien_han: 10,
        don_vi_nhan: "c2",
        lich_su_cap_phat: [{ don_vi: "c2", ngay_thay_doi: "01/03/2023 10:00" }],
        ghi_chu: "Phục vụ cán bộ chiến sĩ đọc sách, học tập",
      },
      {
        stt: 4,
        ten_vat_tu: "Tivi Samsung 65 inch trình chiếu tư liệu",
        so_the_tai_san: "TS-2023-045",
        tinh_trang: 1,
        so_luong: 1,
        nam_nhan: 2023,
        nien_han: 8,
        don_vi_nhan: "c3",
        lich_su_cap_phat: [
          { don_vi: "c1", ngay_thay_doi: "10/01/2023 08:30" },
          { don_vi: "c2", ngay_thay_doi: "12/08/2024 10:15" },
          { don_vi: "c3", ngay_thay_doi: "20/01/2026 16:00" },
        ],
        ghi_chu: "Trình chiếu video truyền thống và tin tức",
      },
      {
        stt: 5,
        ten_vat_tu: "Hệ thống loa phát thanh âm thanh nội bộ",
        so_the_tai_san: "TS-2020-012",
        tinh_trang: 3,
        so_luong: 1,
        nam_nhan: 2020,
        nien_han: 5,
        don_vi_nhan: "c1",
        lich_su_cap_phat: [{ don_vi: "c1", ngay_thay_doi: "05/05/2020 07:30" }],
        ghi_chu: "Phát thanh tin tức buổi sáng và buổi chiều",
      },
    ];

    const { error: errVatTu } = await db.from("vat_tu").upsert(sampleVatTu, { onConflict: "stt" });
    if (errVatTu) console.error("Lỗi seed vật tư:", errVatTu);

    // 5. Seed Muon Tra (Mượn trả sách)
    const sampleMuonTra = [
      {
        stt: 1,
        ma_the: "TM-001",
        ho_ten: "Trung úy Nguyễn Văn An",
        ten_sach: "Hồ Chí Minh toàn tập - Tập 1",
        ma_so_sach: "MS-001",
        thoi_gian_muon: "2024-06-01",
        thoi_gian_tra: "2024-06-10",
        ky_ten: "An",
        ghi_chu: "Đã trả đúng hạn, sách nguyên vẹn",
      },
      {
        stt: 2,
        ma_the: "TM-002",
        ho_ten: "Đại úy Trần Thị Bình",
        ten_sach: "Nhật ký trong tù",
        ma_so_sach: "MS-002",
        thoi_gian_muon: "2024-06-15",
        thoi_gian_tra: null,
        ky_ten: "Bình",
        ghi_chu: "Đang mượn phục vụ viết bài thu hoạch",
      },
      {
        stt: 3,
        ma_the: "TM-003",
        ho_ten: "Thiếu úy Lê Hoàng Cường",
        ten_sach: "Bác Hồ với lực lượng vũ trang nhân dân",
        ma_so_sach: "MS-003",
        thoi_gian_muon: "2024-07-01",
        thoi_gian_tra: null,
        ky_ten: "Cường",
        ghi_chu: "Mượn nghiên cứu chuyên đề",
      },
      {
        stt: 4,
        ma_the: "TM-004",
        ho_ten: "Thượng úy Phạm Minh Đức",
        ten_sach: "Đại tướng Võ Nguyên Giáp",
        ma_so_sach: "MS-004",
        thoi_gian_muon: "2024-05-20",
        thoi_gian_tra: "2024-05-28",
        ky_ten: "Đức",
        ghi_chu: "Đã trả",
      },
    ];

    const { error: errMuonTra } = await db
      .from("muon_tra")
      .upsert(sampleMuonTra, { onConflict: "stt" });
    if (errMuonTra) console.error("Lỗi seed mượn trả:", errMuonTra);

    // 6. Seed Hoat Dong (Hoạt động phòng)
    const sampleHoatDong = [
      {
        stt: 1,
        thoi_gian: "2024-05-19",
        noi_dung:
          "Tổ chức sinh hoạt chuyên đề kỷ niệm 134 năm Ngày sinh Chủ tịch Hồ Chí Minh (19/5/1890 - 19/5/2024)",
        quan_so: 45,
        ket_qua:
          "100% cán bộ, chiến sĩ tham gia đầy đủ, lắng nghe báo cáo chuyên đề và xem phim tư liệu. Đạt loại Giỏi.",
      },
      {
        stt: 2,
        thoi_gian: "2024-06-05",
        noi_dung:
          "Tọa đàm thanh niên 'Học tập và làm theo tư tưởng, đạo đức, phong cách Hồ Chí Minh'",
        quan_so: 38,
        ket_qua:
          "Có 8 ý kiến phát biểu chất lượng, trao đổi sôi nổi. Đơn vị biểu dương 3 cá nhân tiêu biểu.",
      },
      {
        stt: 3,
        thoi_gian: "2024-07-10",
        noi_dung:
          "Kiểm tra, rà soát và vệ sinh bảo quản hệ thống vật tư, sách báo Phòng Hồ Chí Minh",
        quan_so: 12,
        ket_qua:
          "Hoàn thành phân loại 150 đầu sách, lau chùi bảo quản tủ sách và thiết bị âm thanh.",
      },
    ];

    const { error: errHoatDong } = await db
      .from("hoat_dong")
      .upsert(sampleHoatDong, { onConflict: "stt" });
    if (errHoatDong) console.error("Lỗi seed hoạt động:", errHoatDong);

    // 7. Seed Phat Thanh (Phát thanh nội bộ)
    const nowYear = new Date().getFullYear();
    const nowMonth = new Date().getMonth() + 1;

    const samplePhatThanh = [
      {
        tieu_de: "Bản tin phát thanh tuyên truyền Kỷ niệm Ngày sinh Chủ tịch Hồ Chí Minh",
        tuan: 3,
        thang: 5,
        nam: 2024,
        file_url: "https://res.cloudinary.com/demo/video/upload/sample.mp3",
        file_name: "ban-tin-19-5.mp3",
        ghi_chu: "Phát sóng lúc 06h00 và 17h30",
      },
      {
        tieu_de: "Chương trình đọc truyện đêm khuya: Những câu chuyện về Bác Hồ",
        tuan: 1,
        thang: nowMonth,
        nam: nowYear,
        file_url: "https://res.cloudinary.com/demo/video/upload/sample.mp3",
        file_name: "doc-truyen-bac-ho.mp3",
        ghi_chu: "Phát sóng tối thứ 6",
      },
      {
        tieu_de: "Bản tin thi đua Quyết thắng tháng hiện tại",
        tuan: 2,
        thang: nowMonth,
        nam: nowYear,
        file_url: "https://res.cloudinary.com/demo/video/upload/sample.mp3",
        file_name: "thi-dua-quyet-thang.mp3",
        ghi_chu: "Thông báo kết quả thi đua đợt 1",
      },
    ];

    const { error: errPhatThanh } = await db.from("phat_thanh").insert(samplePhatThanh);
    if (errPhatThanh) console.error("Lỗi seed phát thanh:", errPhatThanh);

    return true;
  } catch (err) {
    console.error("Lỗi import dữ liệu mẫu:", err);
    throw err;
  }
}
