# Khảo sát lại các case công chứng và thao tác cần có trong hệ thống (bản 2)

> Viết cho: tác giả luận văn, dùng để chỉnh sửa và hoàn thiện hệ thống. Chỉ là nghiên cứu, không có thay đổi code. Bản này **thay thế** [NOTARIZATION-CASES.md](NOTARIZATION-CASES.md) ở các chỗ hai bản khác nhau (bản 1 dựa vào bài tổng hợp; bản 2 dựa vào toàn văn luật).
>
> **Mức tin cậy của nguồn** (quan trọng khi trích dẫn):
> - **[L]** = đọc toàn văn **Luật Công chứng 46/2024/QH15** trên [caselaw.vn](https://caselaw.vn/van-ban-phap-luat/411477-luat-cong-chung-so-46-2024-qh15-ngay-26-11-2024-cua-quoc-hoi) (bản sao bên thứ ba, không phải Công báo; bản Công báo [luat46.pdf](https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/01/luat46.pdf) không đọc được dạng chữ). Số Điều ghi theo bản này.
> - **[NĐ]** = **Nghị định 104/2025/NĐ-CP**, **đã đọc toàn văn** từ file bạn cung cấp (104_2025_ND-CP_643159.doc, 66 Điều). Số Điều ghi theo file này. Lưu ý: nguồn phapluat.gov.vn ghi "hết hiệu lực một phần" (cập nhật 23/11/2026), chưa kiểm tra phần nào đã hết hiệu lực.
> - **[NĐ23]** = **Nghị định 23/2015/NĐ-CP** (chứng thực), bản gốc 2015, đã đọc toàn văn từ file bạn gửi. **Phải đọc cùng NĐ 280.**
> - **[NĐ280]** = **Nghị định 280/2025/NĐ-CP** (27/10/2025, **hiệu lực 01/11/2025**), sửa NĐ 23/2015, **đã đọc toàn văn**. Đây là văn bản hiện hành cần dùng khi hai bản mâu thuẫn.
> - **NĐ 07/2025/NĐ-CP**: đã đọc; phần chứng thực (Điều 1) **đã bị NĐ 280 bãi bỏ** (Điều 3(2)(a)), nên không dùng; các phần hộ tịch, quốc tịch ngoài đề tài.
> - **Hệ quả cho các mục trước:** NĐ 280 Điều 3(2)(c) **bãi bỏ Điều 64 NĐ 104/2025**. Các chỗ tôi dẫn "Điều 64 NĐ 104" cho chứng thực nay phải đọc là **Điều 5(4) NĐ 280** (nội dung giống: công chứng viên chứng thực bản sao, chữ ký, chữ ký người dịch).
> - **[Suy luận]** = tôi suy ra, không có trong văn bản.
> - **[Chưa có]** = không tìm thấy.

---

## 1. Điều chỉnh so với bản 1

| Bản 1 nói | Bản 2 (sau khi đọc luật) |
|---|---|
| Danh mục giao dịch bắt buộc công chứng nằm trong luật | **Không.** Luật chỉ nêu nguyên tắc (Điều 3 [L]) và giao Bộ Tư pháp đăng danh mục; Điều 76 khoản 13 giao Chính phủ rà soát trong 1 năm. Danh mục cụ thể nằm ở luật chuyên ngành (đất đai, nhà ở...). **[Chưa có]** |
| Thủ tục chung 9 bước (phỏng đoán) | Có thủ tục thật, Điều 42 [L]; thời hạn **2 ngày làm việc, giao dịch phức tạp 10 ngày** (Điều 45) |
| Có nhóm "hôn nhân" riêng và "doanh nghiệp" riêng như hai thủ tục khác nhau | Luật **không có thủ tục riêng** cho hai nhóm này. Chỉ có: thế chấp (Điều 56), ủy quyền (57), di chúc (58), phân chia di sản (59), từ chối di sản (60), lưu giữ di chúc (61). Còn lại theo thủ tục chung |
| Niêm yết "có thể 15 ngày" | Luật chỉ nói phải niêm yết và chờ xác nhận không có khiếu nại (Điều 59 khoản 4 [L]). **15 ngày tại UBND cấp xã** là Điều 44 NĐ 104 [NĐ], kèm quy trình xác nhận và tạm dừng (xem C6) |
| Thiếu | Có 3 case **vòng đời** mà bản 1 bỏ sót: sửa/hủy giao dịch đã công chứng (Điều 53), sửa lỗi kỹ thuật (Điều 52), cấp bản sao (Điều 69) |
| Giao dịch "mua bán" mặc định tại nơi bất kỳ | **Bất động sản phải công chứng trong phạm vi tỉnh/thành** nơi tổ chức đặt trụ sở (Điều 44 [L]), có ngoại lệ |

---

## 2. Những quy tắc luật có hiệu lực **chung cho mọi case** (hệ thống phải thể hiện)

| # | Quy tắc | Nguồn | Hệ quả cho hệ thống |
|---|---|---|---|
| R1 | Người yêu cầu nộp hồ sơ: dự thảo giao dịch, giấy tờ tùy thân, giấy tờ tài sản (hoặc bản án/quyết định thay thế), giấy tờ liên quan. **Nếu tổ chức tự khai thác được từ CSDL quốc gia về dân cư hoặc CSDL khác thì người dân không phải nộp** (nhưng trả phí khai thác) | Điều 42(1) [L] | Đây chính là chỗ ZKP/VC có lý do tồn tại: thay vì nộp bản sao CCCD, nộp bằng chứng từ nguồn dữ liệu. Hệ thống cần ý niệm "nguồn dữ liệu được khai thác" |
| R2 | Công chứng viên được từ chối tiếp nhận và phải giải thích lý do | Điều 42(2) | Cần trạng thái `REJECTED` có lý do, hiện chỉ có `REVOKED` |
| R3 | Có dấu hiệu bị đe dọa, cưỡng ép, nghi ngờ năng lực hành vi, đối tượng chưa rõ → công chứng viên yêu cầu làm rõ, xác minh, giám định; không làm rõ được thì **từ chối** | Điều 42(4) | Cần bước `VERIFICATION` (có thời gian, **không tính vào thời hạn công chứng**, Điều 45(1)) |
| R4 | Công chứng viên soạn thảo theo đề nghị, hoặc xem xét dự thảo của người dân; chỉ rõ điều khoản sai để sửa | Điều 42(5), 43 | Cần bước soạn thảo/sửa dự thảo nhiều vòng, hiện chỉ có "tải tài liệu lên" |
| R5 | Đọc lại dự thảo; **ký từng trang** trước mặt công chứng viên; **chụp ảnh người ký lưu hồ sơ**; công chứng viên **đối chiếu bản chính** trước khi ký lời chứng | Điều 42(6)(7), 50 | Hiện hệ thống băm cả video, chưa có "ảnh người ký" và "ký theo trang" |
| R6 | Lời chứng có nội dung bắt buộc: thời điểm, địa điểm, tự nguyện, có năng lực hành vi, nội dung không vi phạm | Điều 48 | Chứng nhận cần có đúng các trường này, không chỉ hash |
| R7 | Hiệu lực khi công chứng viên ký **và tổ chức đóng dấu** | Điều 6(1), 64(2) | Cần hai chữ ký: công chứng viên **và tổ chức hành nghề** (hiện chỉ có công chứng viên) |
| R8 | Công chứng phải thực hiện tại trụ sở, trừ: lập di chúc tại chỗ ở / không đi lại được vì sức khỏe, đang bị tạm giữ-tạm giam-thi hành án, lý do khác Chính phủ quy định | Điều 46 | Cần thuộc tính "địa điểm thực hiện" và lý do ngoại lệ |
| R9 | Phải có **người làm chứng** nếu người yêu cầu không đọc / không nghe / không ký-điểm chỉ được; phải có **phiên dịch** nếu không thông thạo tiếng Việt hoặc là người khuyết tật nhìn/nghe-nói. Tiêu chuẩn: đủ năng lực, không có quyền lợi liên quan | Điều 49(2)(3) | Cần vai `WITNESS`, `INTERPRETER` trong phiên; chụp ảnh họ (NĐ Điều 46(3) [NĐ]) |
| R10 | Công chứng viên **không được** công chứng giao dịch liên quan tài sản/lợi ích của chính mình hoặc người thân | Điều 9(1)(c) | Kiểm tra xung đột lợi ích khi phân công |
| R11 | Hồ sơ lưu **≥ 30 năm** (bất động sản), **≥ 10 năm** (khác). Thời hạn riêng cho di chúc lưu giữ: **[Chưa có]** | Điều 68(2) | Chính sách lưu trữ, đối chiếu với giới hạn "không xóa được" trên chain |
| R12 | Cấp bản sao cho cơ quan nhà nước, các bên, người có quyền; với người liên quan phải được người yêu cầu đồng ý (hoặc người thừa kế nếu đã mất); **chỉ tổ chức đang lưu bản gốc cấp** | Điều 69 | Quyền truy cập/đọc có điều kiện, theo từng vai |
| R13 | Hợp đồng đã công chứng sửa/hủy/chấm dứt cần **thỏa thuận của tất cả người đã ký** | Điều 53 | Case vòng đời, xem C14 |

### 2.1 Riêng công chứng điện tử (nền tảng, điều kiện) — yêu cầu mà hệ thống hiện chưa đáp ứng

| Yêu cầu | Nguồn | Hiện trạng hệ thống |
|---|---|---|
| Hai hình thức: **trực tiếp** (các bên có mặt) và **trực tuyến** (không cùng địa điểm, **công chứng viên vẫn chứng kiến trực tiếp** qua phương tiện trực tuyến) | Điều 65 [L] | Hệ thống chỉ có kiểu trực tuyến |
| **Trực tuyến theo NĐ là cầu truyền hình giữa các công chứng viên tại các điểm cầu**; mỗi bên ký số trước sự chứng kiến của công chứng viên tại điểm cầu của mình; tổ chức nơi khởi tạo lưu hồ sơ; các công chứng viên **thỏa thuận bằng văn bản** phạm vi công việc, phí, trách nhiệm bồi thường | Điều 53(2)(6)(7)(8), 54 [NĐ] | **Khác hẳn mô hình hiện tại** (người dân ở nhà, một công chứng viên). Theo đúng văn bản, mỗi bên phải đang ở một điểm có công chứng viên. Việc một bên tham gia một mình tại nhà **không thấy được cho phép rõ** **[Suy luận]** |
| **Điện tử trực tiếp áp dụng cho mọi giao dịch dân sự** (kể cả di chúc); **trực tuyến áp dụng cho giao dịch dân sự trừ di chúc và hành vi pháp lý đơn phương khác** | Điều 48(1)(2) [NĐ] | `WILL` đang chạy trực tuyến = **sai**; di chúc chỉ hợp lệ ở dạng điện tử **trực tiếp** |
| Công chứng viên cần tài khoản, chữ ký số, dịch vụ dấu thời gian; tổ chức cũng vậy | Điều 63 [L] | X.509 thật nhưng CA giả lập; chưa có dấu thời gian |
| Chữ ký số của công chứng viên và tổ chức có **dấu thời gian** do nhà cung cấp dịch vụ tin cậy **của Việt Nam** cấp; **đăng ký chữ ký số tại Sở Tư pháp** | Điều 49(2) [NĐ] | Chưa có (thời gian do server tự ghi, CA giả lập) |
| Người dân dùng **chữ ký số công cộng của CA Việt Nam** (hoặc nước ngoài được công nhận); có thể **được cấp chứng thư chữ ký số qua VNeID ngay lúc giao dịch**. Nền tảng dùng **định danh điện tử tối thiểu mức 2**; riêng trực tuyến phải có giải pháp **xác thực** tài khoản mức 2 trở lên | Điều 50(1)(2), 51(1)(a)(b) [NĐ] | Ví Ethereum + VC giả lập; người dân **không có chữ ký số theo luật**. Hướng gần luật nhất: chứng thư số cấp tức thời qua VNeID |
| Nền tảng phải có giải pháp **đối chiếu bản sao điện tử với bản chính**; công chứng viên đối chiếu giấy tờ với CSDL rồi **chuyển giấy tờ thành thông điệp dữ liệu** và tải lên | Điều 51(1)(c), 52(5), 53(5) [NĐ] | Không có (hệ thống chỉ nhận một tệp) |
| **Ảnh** chụp công chứng viên chứng kiến việc ký là **bắt buộc**: nhận diện được người ký **và** công chứng viên, không chỉnh sửa; nhiều bên ký khác lúc/khác nơi thì chụp theo từng lúc/nơi; cả nhân chứng, phiên dịch. **Quay phim chỉ khi các bên và công chứng viên thấy cần thiết** | Điều 46, 51(1)(d) [NĐ] | Hệ thống **bắt buộc video, chưa có ảnh** (ngược với luật: ảnh bắt buộc, video tùy chọn). Video bắt buộc là lựa chọn thiết kế, không phải yêu cầu luật |
| **Thứ tự (trực tiếp, Điều 52):** công chứng viên khởi tạo giao dịch (tài khoản của công chứng viên + các bên) → tải văn bản lên → người yêu cầu **tự đọc trên nền tảng hoặc nghe đọc** → đồng ý thì **xuất trình giấy tờ gốc** → công chứng viên đối chiếu CSDL, số hóa → **nhận diện, xác thực nhân thân, chứng kiến các bên ký số** → công chứng viên kiểm tra chữ ký số, **ký số + dấu thời gian vào lời chứng** → **tổ chức** ghi số, ký số, dấu thời gian, thu phí, **gửi văn bản qua email/nơi lưu người dân đăng ký** → vào sổ, lập hồ sơ. **Trực tuyến (Điều 53):** như trên, thêm điểm cầu; công chứng viên điểm cầu ký xác nhận, công chứng viên khởi tạo kiểm tra **toàn bộ** chữ ký rồi ký sau cùng | Điều 52, 53 [NĐ] | Hệ thống chỉ có chữ ký công chứng viên: **không có chữ ký các bên, không có chữ ký tổ chức**, không có bước gửi bản điện tử cho người dân |
| Văn bản điện tử có **QR/đường link/mã số tra cứu**; **cổng tham chiếu dữ liệu công chứng** là điểm truy cập chính thức; người ký số vào văn bản **trước sự chứng kiến của công chứng viên**, trừ người đã đăng ký chữ ký mẫu | Điều 47(2)(3), 51(2) [NĐ] | Có số chứng nhận `CC-năm-số`, chưa có QR; trang `/verify` không phải cổng tham chiếu chính thức |
| **Sửa lỗi kỹ thuật** và **sửa/hủy giao dịch** là một trang/văn bản riêng, có chữ ký số của công chứng viên **và** tổ chức, **đính kèm và luôn xuất hiện cùng văn bản gốc** khi tham chiếu | Điều 47(5)(6) [NĐ] | Khớp hướng liên kết, không sửa bản gốc; `REVOKED` hiện chưa theo mô hình này |
| Tham chiếu văn bản cho cơ quan có thẩm quyền, công chứng viên, **người tham gia hoặc người có quyền lợi liên quan khi người tham gia đồng ý** | Điều 61(3) [NĐ] | Quyền đọc theo vai và theo sự đồng ý (hiện chỉ chủ yêu cầu và công chứng viên) |
| Nền tảng và CSDL đạt **an toàn thông tin cấp độ 3**, **kết nối CSDL công chứng địa phương theo thời gian thực**; CSDL công chứng được kết nối với CSDL dân cư, đất đai, nhà ở, thuế | Điều 51(1)(đ)(3), 56(2), 60(3) [NĐ] | Không |
| Giá trị: văn bản điện tử là chứng thư điện tử, có hiệu lực khi ký số của công chứng viên **và** tổ chức | Điều 64 [L] | SBT không đủ điều kiện này |

> Hai phát hiện quan trọng nhất cho phần thiết kế: luật coi **chữ ký của các bên** là phần cốt lõi của văn bản công chứng (Điều 50 [L], Điều 52–53 NĐ). Hệ thống hiện chứng minh "người dân đủ tuổi" và "công chứng viên ký", nhưng **chưa có bước người dân ký vào nội dung văn bản**. Đây là khoảng trống lớn nhất ở mọi case.
>
> Phát hiện thứ hai: **"trực tuyến" trong Nghị định là cầu truyền hình giữa các công chứng viên** (Điều 53), không phải người dân tự ở nhà gặp một công chứng viên. Điều này đổi cách mô tả hệ thống trong luận văn.

---

## 3. Từng case: thao tác và công việc để hệ thống phục vụ đúng

Cách đọc mỗi case: **Ai · Kênh · Hồ sơ · Các bước · Kiểm tra đặc thù · Hệ thống cần**. Phần "các bước" viết theo thứ tự thực tế, mỗi bước có chủ thể.

### C1. Mua bán / tặng cho / chuyển nhượng bất động sản
- **Ai:** bên chuyển nhượng, bên nhận, vợ/chồng nếu là tài sản chung (**[Suy luận]** từ luật hôn nhân, không có trong luật công chứng), công chứng viên. **Kênh:** trực tiếp hoặc điện tử (trực tiếp/trực tuyến) **[NĐ]**; **trong phạm vi tỉnh/thành** nơi tổ chức đặt trụ sở (Điều 44 [L]).
- **Hồ sơ (Điều 42(1) [L]):** dự thảo, giấy tờ tùy thân các bên, giấy chứng nhận quyền sở hữu/sử dụng. Giấy tờ khai thác được từ CSDL thì không phải nộp.
- **Các bước:**
  1. Bên bất kỳ nộp hồ sơ (trực tuyến, trực tiếp, bưu chính).
  2. Công chứng viên kiểm tra hồ sơ; **tra CSDL: nguồn gốc tài sản, tình trạng giao dịch, biện pháp ngăn chặn, cảnh báo** (Điều 66 [L]); tiếp nhận hoặc từ chối có giải thích.
  3. Xác minh nếu có nghi vấn (cưỡng ép, năng lực, đối tượng mơ hồ) — Điều 42(4).
  4. Soạn thảo hoặc xem xét dự thảo; sửa với các bên đến khi thống nhất.
  5. Công chứng viên giải thích quyền, nghĩa vụ, hậu quả; từng bên đọc/nghe đọc lại.
  6. Mọi bên ký từng trang trước công chứng viên; chụp ảnh.
  7. Công chứng viên đối chiếu bản chính, ký lời chứng; tổ chức đóng dấu.
  8. Ghi số, vào sổ, lưu hồ sơ ≥ 30 năm; giao bản gốc.
  9. Văn bản là căn cứ **đăng ký biến động** ở cơ quan đăng ký đất (ngoài phạm vi).
- **Đặc thù:** đây là ca rủi ro giả mạo cao nhất (cảnh báo của [Bộ Tư pháp](https://moj.gov.vn/qt/tintuc/Pages/nghien-cuu-trao-doi.aspx?ItemID=1863): giả giấy tờ chủ yếu ở giao dịch nhà đất; nguồn cũ).
- **Hệ thống cần:** nhiều bên, mỗi bên có danh tính + chữ ký riêng; bước tra cứu tài sản/ngăn chặn (giả lập registry); chặn cùng một tài sản có hai công chứng hiệu lực (theo **định danh tài sản**, không chỉ hash tệp); ký từng trang; ảnh người ký.

### C2. Thế chấp bất động sản (thường có ngân hàng)
- **Ai:** bên thế chấp, bên nhận thế chấp (ngân hàng), công chứng viên. **Kênh:** như C1, theo Điều 56(1).
- **Khác C1:** thế chấp tiếp theo **phải công chứng tại đúng tổ chức đã công chứng thế chấp lần đầu** (Điều 56(2)). Nếu tổ chức đó chấm dứt thì tổ chức đang lưu hồ sơ làm.
- **Các bước:** như C1, thêm kiểm tra các lần thế chấp trước (từ CSDL ngăn chặn) và bắt buộc đúng tổ chức.
- **Hệ thống cần:** gắn công chứng viên/tổ chức theo **tài sản**; bên có vai tổ chức (ngân hàng, người đại diện); chuỗi thế chấp theo thứ tự thời gian.

### C3. Hợp đồng ủy quyền
- **Ai:** bên ủy quyền, bên được ủy quyền, công chứng viên. **Kênh:** trực tiếp hoặc điện tử; ngoại lệ phạm vi tỉnh khi ủy quyền liên quan quyền bất động sản (Điều 44).
- **Các bước:** như thủ tục chung (Điều 42), cộng:
  1. Nếu **hai bên không cùng đến một tổ chức** (Điều 57(1) [L]): bên ủy quyền được công chứng viên **chứng nhận đề nghị ủy quyền**; sau đó bên được ủy quyền đến tổ chức khác, được chứng nhận **tiếp vào chính bản gốc** để xác nhận chấp nhận. Văn bản hiệu lực khi công chứng viên ký và tổ chức đóng dấu.
  2. Sửa đổi, chấm dứt theo Điều 53, tức cần thỏa thuận của cả hai bên (Điều 57(2)).
- **Hệ thống cần:** **chứng nhận hai đợt, có thể do hai công chứng viên ở hai tổ chức khác nhau**, trên cùng một bản gốc. Đây là mẫu "ký nối tiếp bất đồng bộ", rất hợp với hệ thống số. Thời hạn ủy quyền; quyền hủy theo vai.

### C4. Lập di chúc
- **Ai:** người lập (một bên), người làm chứng nếu thuộc diện, công chứng viên. **Kênh:** **chỉ trực tiếp** (truyền thống hoặc điện tử trực tiếp, Điều 48(1) NĐ). Trực tuyến bị loại **[NĐ Điều 48(2)]**; tiếp theo, công chứng tại **chỗ ở** hoặc nơi giam giữ/bệnh viện được phép (Điều 46(2) [L]; lý do chính đáng khác theo Điều 43 NĐ: phụ nữ có thai/nuôi con dưới 12 tháng, người cao tuổi/khuyết tật/đi lại khó, người đang làm nhiệm vụ không rời vị trí được, bất khả kháng; **địa điểm phải có địa chỉ cụ thể**).
- **Các bước:**
  1. Người lập **tự mình** yêu cầu, **không được ủy quyền** (Điều 58(1)).
  2. Công chứng viên kiểm tra năng lực, minh mẫn, tự nguyện. Có dấu hiệu mất/hạn chế năng lực, bị lừa dối/đe dọa/cưỡng ép mà không làm rõ được → **từ chối** (Điều 58(2)).
  3. Người lập tự ký hoặc ký + điểm chỉ; nếu không ký được, không điểm chỉ được → có người làm chứng chứng kiến trực tiếp (Điều 58(1), 49(2)). Điểm chỉ có thể làm cùng với ký (Điều 50(4)).
  4. Lời chứng, ký, đóng dấu, lưu hồ sơ.
  5. (Tùy chọn) gửi giữ: xem C5.
- **Trường hợp đặc biệt:** tính mạng bị đe dọa bởi cái chết → người lập **không phải nộp đủ giấy tờ**, phải ghi rõ; sau **3 tháng** không còn nguy hiểm mà chưa nộp đủ thì **văn bản mất hiệu lực** (Điều 58(3)). Sửa/thay/hủy di chúc có thể làm ở **bất kỳ tổ chức nào**; nếu bản trước lưu nơi khác thì phải **thông báo** nơi đó (Điều 58(4)).
- **Hệ thống cần:** vai `TESTATOR` không thể ủy quyền; cấm kênh từ xa ở **cả backend lẫn contract**; **hạn 3 tháng** tự động vô hiệu; **nội dung kín**: chứng nhận công khai không được lộ người thừa kế, tài sản; di chúc là case có thể có **thời gian giữa các bản** (bản sau thay bản trước, quan hệ liên kết).

### C5. Gửi giữ và công bố di chúc
- **Ai:** người lập (gửi), người thừa kế (công bố), tổ chức. **Kênh:** trực tiếp.
- **Các bước:**
  1. Công chứng viên **niêm phong** di chúc **trước mặt** người lập, lập giấy nhận lưu giữ (ghi tổ chức, công chứng viên, người lập), giao cho người lập (Điều 61(1) [L]).
  2. Lưu qua nhiều năm. Tổ chức giải thể/chuyển đổi: chuyển cho tổ chức khác hoặc **trả lại** cùng phí; không liên hệ được người lập thì chuyển cho tổ chức tiếp nhận hồ sơ (Điều 61(2)).
  3. Khi người lập mất: **công bố** (Điều 45 NĐ). Tổ chức đang lưu phân công một công chứng viên (hoặc người lập đã chỉ định). **Người yêu cầu phải là người thừa kế**, xuất trình giấy chứng tử và giấy tờ quan hệ, chịu chi phí.
     - **Công bố qua họp công khai:** (a) di chúc tiếng nước ngoài phải dịch và **chứng thực chữ ký người dịch**; (b) **niêm yết 15 ngày** (theo Điều 44) để xác định người liên quan: người thừa kế, người quản lý di sản, người quản lý di sản thờ cúng, người có quyền lợi nghĩa vụ nêu trong di chúc; (c) thông báo văn bản **≥ 5 ngày làm việc** trước họp; (d) họp tại trụ sở, **có mặt trực tiếp hoặc trực tuyến** (không đến vẫn họp); (đ) công chứng viên **đọc toàn bộ** di chúc; (e) gửi **bản sao có xác nhận, đóng dấu** cho mọi người liên quan, kể cả người vắng; (g) giao bản gốc cho người được chỉ định giữ (hoặc buổi họp thống nhất chỉ định); (h) lập biên bản.
     - **Công bố không họp:** làm (a), (b), gửi bản sao có dấu; **5 ngày làm việc** không có phản hồi thì bàn giao bản gốc cho người được chỉ định.
     - Hồ sơ công bố lưu cùng hồ sơ gửi giữ: giấy tờ tùy thân người họp, giấy chứng tử, giấy nhận lưu giữ, hồ sơ niêm yết (Điều 45(5)).
- **Hệ thống cần:** vòng đời dài; **bản niêm phong = đối tượng mã hóa**, chỉ giải mã sau sự kiện xác nhận người lập đã mất (giấy chứng tử); thao tác "chuyển tổ chức/trả lại"; **thời hạn lưu di chúc là [Chưa có]**, phải tra thêm.

### C6. Phân chia di sản / khai nhận di sản
- **Ai:** những người thừa kế (theo di chúc hoặc theo pháp luật; **cũng áp dụng khi chỉ có một người**, Điều 59(5)), công chứng viên, UBND cấp xã (nơi niêm yết). **Kênh:** trực tiếp hoặc điện tử; ngoại lệ phạm vi tỉnh (Điều 44).
- **Hồ sơ (Điều 59(2) [L]):** hồ sơ thông thường + **giấy chứng tử**, **di chúc hoặc giấy tờ chứng minh quan hệ thừa kế**, giấy tờ tài sản.
- **Các bước:**
  1. Người thừa kế nộp hồ sơ; công chứng viên kiểm tra việc phân chia theo Bộ luật Dân sự (Điều 59(1)).
  2. Tổ chức **niêm yết** việc tiếp nhận (Điều 59(4) [L]). Theo **Điều 44 NĐ**: **15 ngày** kể từ ngày niêm yết, tại **UBND cấp xã nơi thường trú cuối cùng** của người mất (không xác định được thì nơi tạm trú cuối cùng; ở nước ngoài thì nơi cuối cùng ở Việt Nam; không có thì Sở Tư pháp đăng cổng điện tử, **trong 3 ngày làm việc**). Có bất động sản thì **niêm yết thêm ở xã nơi có bất động sản**. Khác tỉnh thì tổ chức có thể nhờ UBND xã niêm yết. **Nội dung niêm yết:** họ tên người mất và người thừa kế, quan hệ thừa kế, danh mục di sản, ghi rõ nơi gửi khiếu nại (bỏ sót/giấu giếm người thừa kế, di sản không thuộc quyền người mất). UBND xã **bảo quản**, không đòi giấy tờ khác, **ra văn bản xác nhận thời gian và kết quả trong 3 ngày làm việc** sau khi kết thúc.
  3. Công chứng viên chỉ công chứng **sau khi có xác nhận đã niêm yết xong và không nhận khiếu nại, tố cáo** (Điều 59(4) [L]). Thời gian niêm yết **không tính** vào thời hạn công chứng (Điều 45(1) [L]). **Nếu khiếu nại đến sau khi UBND xã đã xác nhận nhưng trước lúc công chứng, công chứng viên phải tạm dừng** để xử lý (Điều 44(6) NĐ).
  4. Các người thừa kế họp, đọc, **mọi người ký**; công chứng viên ký.
  5. Văn bản là căn cứ **đăng ký chuyển quyền** (Điều 59(6)).
- **Hệ thống cần:** bước `NOTICE_PERIOD` có hạn; **sự kiện bên ngoài** (xác nhận của UBND xã, khiếu nại) làm chuyển hoặc chặn trạng thái; danh sách người thừa kế khai báo, mọi người phải ký; xác thực giấy chứng tử (nguồn hộ tịch, giả lập); chi phí niêm yết là chi phí riêng (Điều 72).
- **Kênh:** điện tử trực tiếp được (Điều 48(1) NĐ). Trực tuyến: phân chia di sản là thỏa thuận nhiều người nên **chưa rõ có là "đơn phương" không**; khai nhận khi chỉ có một người thừa kế (Điều 59(5) [L]) thì gần với đơn phương **[Suy luận]**. Cần hỏi công chứng viên hoặc Sở Tư pháp.

### C7. Từ chối nhận di sản
- **Ai:** người thừa kế từ chối. **Kênh:** trực tiếp; **là hành vi đơn phương** nên **[Suy luận mạnh]** bị loại khỏi trực tuyến vì là hành vi pháp lý đơn phương (Điều 48(2) NĐ); văn bản không liệt kê từng loại. Có ngoại lệ phạm vi tỉnh (Điều 44).
- **Hồ sơ (Điều 60(2)):** hồ sơ chung + giấy chứng tử + giấy tờ quan hệ hoặc di chúc.
- **Các bước:** thủ tục chung (Điều 42) có thêm bước kiểm tra theo Bộ luật Dân sự (Điều 60(1)). Không có quy định về niêm yết riêng trong luật **[Chưa có]**.
- **Hệ thống cần:** một bên; cùng khung chặn kênh với C4.

### C8. Thỏa thuận chế độ tài sản vợ chồng / phân chia tài sản chung
- **Luật công chứng không có thủ tục riêng.** Đi theo **thủ tục chung**; chỉ có ngoại lệ phạm vi tỉnh với thỏa thuận chế độ tài sản về bất động sản (Điều 44 [L]).
- **Ai:** hai vợ chồng, công chứng viên.
- **Các bước:** như C1 (đọc, ký từng trang), thêm **kiểm tra tự nguyện** theo Điều 42(4) (có dấu hiệu cưỡng ép thì xác minh hoặc từ chối). Việc "hỏi riêng từng người" tôi đề xuất ở bản 1 là **thực hành tốt [Suy luận]**, không phải yêu cầu của luật.
- **Hệ thống cần:** hai bên cùng ký; cơ chế phát hiện cưỡng ép (video, hỏi riêng); gắn với tài sản. **Bỏ nhãn `MARRIAGE_CERTIFICATE`** (không phải đối tượng công chứng giao dịch).

### C9. Chuyển nhượng động sản có đăng ký (xe, tàu)
- **Luật không có điều riêng.** Thủ tục chung (Điều 42), giấy tờ tài sản là **bản sao giấy đăng ký** (Điều 42(1)(c)). Không bị ràng buộc phạm vi tỉnh (Điều 44 chỉ nói bất động sản).
- **Các bước:** như C1 nhưng tra cứu là đăng ký và tình trạng thế chấp/ngăn chặn. **[Chưa có]** quy định chi tiết trong tài liệu đã đọc.
- **Hệ thống cần:** loại tài sản là tham số của case, không phải case riêng.

### C10. Giao dịch của doanh nghiệp / tổ chức
- **Luật không có thủ tục riêng.** Điều 49(1) [L]: tổ chức yêu cầu qua **người đại diện theo pháp luật hoặc theo ủy quyền**. Đăng ký chữ ký mẫu cho phép người đại diện ký trước (Điều 50(2)).
- **Các bước:** thủ tục chung + kiểm tra tư cách pháp nhân và thẩm quyền người đại diện (**[Suy luận]**, theo thực hành).
- **Hệ thống cần:** vai `ORG_REPRESENTATIVE`; kiểm tra thẩm quyền; **chữ ký mẫu đăng ký** (khái niệm đáng đưa vào thiết kế).

### C11. Chứng thực bản sao từ bản chính  [NĐ23 Điều 18–22, sửa bởi NĐ280 Điều 6, 9, 19]
- **Ai:** người yêu cầu, công chứng viên (ký chứng thực + đóng dấu tổ chức; NĐ280 Điều 5(4)). **Không phụ thuộc nơi cư trú** (Điều 5(5)(a) NĐ280). Công chứng viên chỉ làm bản sao/chữ ký/chữ ký người dịch (Điều 5(1)(a)(b)(c)).
- **Hồ sơ:** **bản chính** + bản sao cần chứng thực (Điều 20 NĐ23, không bị NĐ280 sửa). Chỉ có bản chính thì cơ quan tự chụp. Bản chính nước ngoài phải **hợp pháp hóa lãnh sự** (trừ miễn).
- **Các bước:** (1) xuất trình bản chính + bản sao; (2) công chứng viên kiểm tra bản chính, đối chiếu; (3) ghi lời chứng (Mẫu 01), ký, đóng dấu, **ghi sổ chứng thực** (SCT/BS); nhiều bản sao cùng lúc từ một bản chính chỉ một số chứng thực.
- **Thời hạn:** ngay trong ngày; nhận sau 15 giờ thì ngày làm việc kế tiếp (Điều 7); phức tạp thì thêm ≤ 2 ngày làm việc (Điều 21).
- **Từ chối** nếu bản chính: tẩy xóa; hư hỏng; dấu mật/không được sao chụp; trái pháp luật; nước ngoài chưa hợp pháp hóa; cá nhân tự lập không có xác nhận và dấu (Điều 22). Nghi giả mạo thì lập biên bản tạm giữ (Điều 9(6)). Người thực hiện chứng thực **hướng dẫn** nếu pháp luật không yêu cầu chứng thực bản sao (Điều 19(2) NĐ280).
- **Giá trị và nơi tiếp nhận (NĐ280 Điều 6):** nơi nhận khi luật yêu cầu nộp bản sao **không được đòi bản sao có chứng thực**; **giấy tờ được cấp dạng điện tử thì phải nhận, không đòi bản giấy/bản sao chứng thực** (trừ nghi giả mạo).
- **Giảm giấy tờ (NĐ280 Điều 9(8)(9)):** **không đòi** giấy tờ đã tích hợp trên **VNeID** khi người yêu cầu đã xuất trình thông tin từ VNeID; người yêu cầu đề nghị thì **người chứng thực phải tự khai thác từ CSDL quốc gia về dân cư** và các CSDL khác. Trùng với tinh thần Điều 42(1) Luật Công chứng.
- **Bản sao điện tử:** **NĐ 280 chỉ nhắc, không có thủ tục riêng.** Dấu vết trong văn bản: Điều 36(1) NĐ280 liệt kê "bản sao điện tử được chứng thực từ bản chính" là một dạng giấy tờ hợp lệ; ghi chú Mẫu 01: *"mẫu lời chứng dùng cho bản sao từ bản chính **và bản sao điện tử từ bản chính**"*. Điều 20 NĐ23 (xuất trình **bản chính**) không bị sửa. Nghĩa là: **có thể chứng thực bản sao điện tử, nhưng vẫn phải đối chiếu bản chính**; thủ tục chứng thực từ **văn bản điện tử** chưa có (khớp công văn của Hiệp hội Công chứng viên mà tôi tìm thấy ở nguồn thứ cấp). Chi tiết thực thi theo Công văn 31/KSTT-P4 (14/01/2026) chưa đọc.
- **Chuyển giao thẩm quyền:** UBND cấp tỉnh có thể chuyển **toàn bộ hoặc một phần chứng thực bản sao, chữ ký** cho tổ chức công chứng ở địa bàn cấp xã đủ điều kiện (Điều 43(1)(h) NĐ280).
- **Lưu trữ:** không lưu bản giấy tờ, chỉ **sổ chứng thực** lưu vĩnh viễn (Điều 14). Sổ cũ dùng đến hết 31/12/2025 (Điều 47(2) NĐ280).
- **Hệ thống cần:** (a) chứng thực bản sao **giấy** từ bản chính giấy: **không làm được từ xa** (bản chính phải được xem), chỉ có thể ghi nhận; (b) bản sao **điện tử** từ bản chính: cần bước đối chiếu bản chính, vẫn khó làm từ xa trừ khi bản chính đã là dữ liệu điện tử tin cậy (VNeID, CSDL dân cư) → khi đó **không cần chứng thực** (Điều 6(3), 9(8)(9)): đây là **hướng ZKP/VC có giá trị nhất**. Số chứng thực theo sổ (quyển, năm, ký hiệu loại việc); hệ thống ứng dụng CNTT phải **đủ nội dung theo mẫu sổ**, in và đóng sổ hằng tháng, ghép sổ cuối năm (Điều 13(3) NĐ23).

### C12. Chứng thực chữ ký trong giấy tờ, văn bản  [NĐ23 Điều 23–26, giấy tờ tùy thân sửa bởi NĐ280 Điều 2]
- **Hồ sơ:** **một trong**: Căn cước điện tử; bản chính hoặc bản sao Thẻ căn cước công dân / Thẻ căn cước / Giấy chứng nhận căn cước / Hộ chiếu / giấy tờ xuất nhập cảnh / giấy tờ có giá trị đi lại quốc tế **còn hạn** (NĐ280 Điều 2(1)(a), thay cho "CMND/hộ chiếu" của NĐ23) + giấy tờ sẽ ký.
- **Các bước:** (1) kiểm tra giấy tờ; (2) xác định người yêu cầu **minh mẫn, nhận thức, làm chủ hành vi**; (3) **ký trước mặt**; (4) lời chứng (Mẫu 02; nhiều người Mẫu 04; điểm chỉ Mẫu 06), ký, đóng dấu, ghi sổ (SCT/CK,ĐC) (Điều 24). Áp dụng cho: nhiều người ký, người khai lý lịch, văn bản cá nhân tự lập, **giấy ủy quyền không thù lao, không bồi thường, không liên quan chuyển quyền sở hữu/sử dụng bất động sản** (Điều 24(4)).
- **Không được chứng thực chữ ký** khi: người yêu cầu không nhận thức được; giấy tờ tùy thân hết hạn/giả (Điều 25(2) sửa); nội dung trái pháp luật; **văn bản là giao dịch** (trừ giấy ủy quyền đơn giản nêu trên) (Điều 25(4), cụm "hợp đồng, giao dịch" đổi thành "giao dịch" theo NĐ280 Điều 2(1)(c)).
- **Thời hạn:** như C11. **Lưu:** một bản giấy tờ **2 năm** (Điều 14(2)).
- **Trực tuyến:** NĐ280 **không đưa** thủ tục chứng thực chữ ký trực tuyến; Điều 24(2) vẫn yêu cầu **ký trước mặt**. Chỉ **chứng thực giao dịch, sửa/hủy, sửa lỗi** có thủ tục trực tuyến (xem C15).
- **Hệ thống cần:** **chặn dùng chứng thực chữ ký cho giao dịch** (chỉ cho ủy quyền đơn giản); giấy tờ tùy thân điện tử (Căn cước điện tử); ký trước mặt là bước bắt buộc (khớp video/ảnh của hệ thống). **[Chưa có]** căn cứ cho chứng thực chữ ký từ xa.

### C13. Chứng thực chữ ký người dịch  [NĐ23 Điều 27–33, Điều 28, 29, 31 sửa bởi NĐ280]
- **Căn cứ:** Điều 18(1)(c), 76(11) [L]: bản dịch đã công chứng trước 1/7/2025 vẫn có giá trị; muốn dùng tiếp thì chứng thực chữ ký người dịch.
- **Người dịch (Điều 27):** năng lực hành vi đầy đủ; bằng cử nhân ngoại ngữ trở lên hoặc đại học trở lên với thứ tiếng cần dịch; ngôn ngữ không phổ biến thì thông thạo là đủ.
- **Hai đường:**
  1. **Cộng tác viên** của UBND cấp xã hoặc **tổ chức hành nghề công chứng** (NĐ280 Điều 28): tổ chức kiểm tra tiêu chuẩn, **ký hợp đồng cộng tác viên** (xác định trách nhiệm về chất lượng bản dịch), lập danh sách báo **Sở Tư pháp phê duyệt**; **niêm yết và đăng tải** trên cổng điện tử của Sở. Đăng ký **chữ ký mẫu** tại tổ chức, **ký 3 chữ ký giống nhau trước mặt Trưởng Phòng/Trưởng Văn phòng công chứng** (Điều 29). Khi chứng thực: xuất trình **bản dịch + giấy tờ gốc**; **đối chiếu chữ ký với chữ ký mẫu**, nghi ngờ thì yêu cầu ký trước mặt (Điều 31(1)).
  2. **Người tự dịch cho mục đích cá nhân** (Điều 31(2) sửa): giấy tờ tùy thân (như C12), **bằng cấp** chứng minh trình độ (trừ ngôn ngữ không phổ biến: chứng minh đã/đang sống, học, làm việc trong môi trường dùng ngôn ngữ đó, **cam kết thông thạo và chịu trách nhiệm**), bản dịch + bản gốc; **ký trước mặt** công chứng viên.
- **Lời chứng và sổ:** lời chứng theo mẫu, ký, đóng dấu, ghi sổ (SCT/CKND). **Bản dịch ≥ 2 trang: mỗi trang đánh số, có chữ ký của người dịch **và** người thực hiện chứng thực**; số trang/tờ và lời chứng ở trang cuối hoặc trang liền sau; nhiều tờ thì đóng dấu giáp lai (Điều 31(3) sửa).
- **Không được dịch để chứng thực** nếu giấy tờ gốc: tẩy xóa; hư hỏng; mật/không được dịch; trái pháp luật; nước ngoài chưa hợp pháp hóa (Điều 32). Người dịch chịu trách nhiệm về **độ chính xác bản dịch**; công chứng viên chỉ về **chữ ký** (Điều 30).
- **Thời hạn:** như Điều 7, hoặc thỏa thuận văn bản (Điều 33). **Lưu:** 2 năm.
- **Hệ thống cần:** vai `TRANSLATOR` có hồ sơ: bằng cấp, **trạng thái cộng tác viên, danh sách phê duyệt của Sở**, **chữ ký mẫu đã đăng ký** (khóa công khai đăng ký trước mặt); bản dịch liên kết với bản gốc (hai hash); **ký từng trang** (khớp quy tắc ký từng trang của hệ thống); chứng thực chỉ về chữ ký, không về nội dung dịch.

### C15. Chứng thực giao dịch (ở UBND cấp xã) *(ngoài phạm vi công chứng viên; ghi để phân biệt đúng)*  [NĐ23 Điều 34–40, sửa bởi NĐ280 Điều 2, 5, 36, 38, 39]
- **Đổi so với 2015:** **không còn Phòng Tư pháp** (chính quyền hai cấp); **Chủ tịch UBND cấp xã** là người chứng thực (Điều 2(9), 5(1) NĐ280). Thuật ngữ "hợp đồng, giao dịch" đổi thành **"giao dịch"**; "chứng thực giao dịch" là chứng thực **thời gian, địa điểm giao kết, năng lực hành vi, ý chí tự nguyện, chữ ký/điểm chỉ** (Điều 2(4)).
- **Phạm vi UBND xã (Điều 5(1))**: giao dịch về **động sản**; **quyền sử dụng đất**; **nhà ở**; **di chúc**; **từ chối nhận di sản**; **phân chia di sản** là tài sản thuộc ba nhóm trên. **Không phụ thuộc nơi cư trú** cho: bản sao, chữ ký, giao dịch động sản, di chúc, từ chối nhận di sản, **ủy quyền liên quan quyền sử dụng đất/nhà ở**, sửa/hủy các giao dịch đó (Điều 5(5)); còn lại giao dịch đất/nhà phải ở **xã nơi có đất/nhà** (Điều 5(6)).
- **Thủ tục (Điều 36 sửa):** giấy tờ tùy thân (như C12) + **dự thảo giao dịch** + giấy chứng nhận quyền sở hữu/sử dụng (**bản chính, bản sao có chứng thực, hoặc bản sao điện tử được chứng thực từ bản chính**); **thực hiện trực tiếp, qua bưu chính hoặc trực tuyến trên môi trường điện tử**. Sửa/hủy (Điều 38(3)) và sửa lỗi (Điều 39(3)) cũng **trực tiếp, bưu chính hoặc trực tuyến**. Vẫn: các bên **ký trước mặt**; không ký được thì điểm chỉ; không đọc/nghe/ký/điểm chỉ được thì **02 người làm chứng**; hợp đồng ≥ 2 trang **đánh số, ký từng trang**; người phiên dịch **ký từng trang**; tổ chức tín dụng/doanh nghiệp **đăng ký chữ ký mẫu** thì được ký trước (Điều 36(3)(4)(5)). Thời hạn ≤ 2 ngày làm việc (Điều 37). Lưu 20 năm (Điều 14(3)).
- **Khác biệt pháp lý cốt lõi với công chứng:** chứng thực **chỉ chứng thực các yếu tố hình thức** nêu trên; **người yêu cầu chịu toàn bộ trách nhiệm về nội dung, tính hợp pháp** (Điều 35(1)). Công chứng viên chứng nhận **tính xác thực, hợp pháp của giao dịch** (Điều 2(1) [L]). Hệ thống làm **công chứng**, không làm chứng thực giao dịch.
- **Điểm đáng chú ý cho luận văn:** NĐ280 cho phép chứng thực giao dịch **trực tuyến** mà văn bản **không loại trừ di chúc** (Điều 36 áp dụng cho "giao dịch", đã nhắc người lập di chúc ở khoản 1(b)); trong khi **công chứng** trực tuyến loại trừ di chúc (Điều 48(2) NĐ104). Đây là **khác biệt giữa hai chế độ** **[Suy luận]**, cần xác nhận với cơ quan có thẩm quyền trước khi viết.

### C14. Các case vòng đời của văn bản đã công chứng *(bản 1 bỏ sót)*
| Case | Căn cứ | Thao tác |
|---|---|---|
| **Sửa lỗi kỹ thuật** | Điều 52 [L] | Chỉ cho lỗi không ảnh hưởng quyền, nghĩa vụ; **thông báo bằng văn bản trong 3 ngày làm việc**. Văn bản điện tử (Điều 47(5)(6) NĐ): trang riêng có chữ ký số của công chứng viên **và** tổ chức, đính kèm và luôn hiện cùng bản gốc. Hệ thống cần: bản đính chính liên kết bản gốc, không sửa bản gốc |
| **Sửa đổi, bổ sung, chấm dứt, hủy** | Điều 53 | Cần **thỏa thuận của tất cả người đã ký**. Hệ thống cần: quy trình mới, mọi bên cũ ký lại; `REVOKED` hiện là hành động admin, **không đúng mô hình** |
| **Tuyên vô hiệu** | Điều 54 | Do Tòa án; hệ thống cần nhập quyết định của tòa làm căn cứ thu hồi (nguồn ngoài) |
| **Cấp bản sao** | Điều 69 | Cấp cho cơ quan nhà nước, các bên, người có quyền; **cần sự đồng ý của người yêu cầu** (hoặc người thừa kế khi đã chết). Hệ thống cần: quyền đọc có điều kiện, nhật ký ai đã xin |

---

## 4. Ma trận tổng hợp (cập nhật)

| Case | Số bên | Trực tuyến? | Bước đặc thù | Chờ ngoài hệ thống | Mint/ghi nhận |
|---|---|---|---|---|---|
| C1 mua bán BĐS | ≥2 (+vợ/chồng) | Có **[NĐ]** | tra ngăn chặn, ký từng trang | CSDL tài sản | đầy đủ |
| C2 thế chấp | 2 (có tổ chức) | Có | đúng tổ chức lần đầu | CSDL ngăn chặn | đầy đủ |
| C3 ủy quyền | 2 | Có | **chứng nhận hai đợt hai nơi** | — | đầy đủ + hủy theo thỏa thuận |
| C4 di chúc | 1 | **Không** | từ chối nếu nghi cưỡng ép; nhân chứng; hạn 3 tháng (khẩn cấp) | — | đầy đủ, nội dung kín |
| C5 lưu giữ di chúc | 1→n | Không | niêm phong, công bố sau khi mất | giấy chứng tử | khóa theo sự kiện |
| C6 phân chia di sản | ≥1 | Có thể **[Chưa xác nhận]** | **niêm yết 15 ngày**, mọi người cùng ký | UBND xã, khiếu nại | đầy đủ |
| C7 từ chối di sản | 1 | **Có thể không** [Suy luận] | giấy chứng tử | hộ tịch | đầy đủ |
| C8 tài sản vợ chồng | 2 | Có | kiểm tra tự nguyện | — | đầy đủ |
| C9 động sản | ≥2 | Có | tra đăng ký xe | CSDL xe | đầy đủ |
| C10 doanh nghiệp | ≥2 (pháp nhân) | Có | thẩm quyền đại diện, chữ ký mẫu | đăng ký kinh doanh | đầy đủ |
| C11 bản sao | 1 | **Chưa có thủ tục từ xa**; bản sao điện tử vẫn cần đối chiếu bản chính | **bản chính** (hoặc VNeID/CSDL thì khỏi chứng thực) | CSDL dân cư | nhẹ |
| C12 chữ ký | 1 | **Không** (phải ký trước mặt) | chặn dùng cho giao dịch | — | nhẹ |
| C13 chữ ký người dịch | 1 | **Không** (ký trước mặt hoặc đối chiếu chữ ký mẫu) | bằng cấp, chữ ký mẫu, ký từng trang | danh sách Sở Tư pháp | nhẹ |
| C14 vòng đời | tất cả bên cũ | tùy | thỏa thuận chung | Tòa án (vô hiệu) | bản liên kết |

---

## 5. Thực trạng và vấn đề thực tế (có nguồn)

| Điều rút ra | Nguồn | Giới hạn |
|---|---|---|
| Công chứng viên còn yếu nhận diện giấy tờ giả; nhiều tổ chức thiếu công nghệ hỗ trợ; giả mạo tập trung ở giao dịch nhà đất | [Bộ Tư pháp: cảnh báo giả mạo](https://moj.gov.vn/qt/tintuc/Pages/nghien-cuu-trao-doi.aspx?ItemID=1863), [Thanh Niên](https://thanhnien.vn/canh-bao-nan-gia-mao-cong-chung-185240121230857193.htm) | Một số nguồn từ nhiều năm trước; chưa có số liệu |
| CSDL công chứng tập trung chậm; Bộ Tư pháp phải xin lùi lộ trình sang 2026; còn e ngại về giá trị pháp lý văn bản điện tử | [Lai Châu](https://laichau.gov.vn/tin-tuc-su-kien/chuyen-de/chuyen-doi-so/chuyen-doi-so-hoat-dong-cong-chung-moi-dat-ket-qua-buoc-dau.html), [Hiệp hội công chứng](https://vietnamnotary.org/day-manh-chuyen-doi-so-nganh-tu-phap-khan-truong-hoan-thanh-co-so-du-lieu-cong-chung-tap-trung-va-trien-khai-cong-chung-dien-tu/) | Chưa kiểm tra trạng thái hiện tại |
| Giả mạo chữ ký người yêu cầu bị phạt 20–30 triệu theo NĐ 82/2020 | một nguồn tổng hợp | Chưa đối chiếu; NĐ có thể đã đổi |

**Chưa có:** số liệu tranh chấp công chứng, tỷ lệ hồ sơ theo nhóm, thời gian làm thực tế, tình trạng công chứng chồng chéo. Cần phỏng vấn công chứng viên hoặc xin báo cáo Bộ Tư pháp.

---

## 6. Kết luận cho việc hoàn thiện hệ thống

1. **Đổi mô hình từ "một luồng" sang "thủ tục chung + 6 thủ tục riêng của luật"**: thế chấp (C2), ủy quyền (C3), di chúc (C4), lưu giữ di chúc (C5), phân chia di sản (C6), từ chối di sản (C7). Các nhóm còn lại (mua bán, tài sản vợ chồng, động sản, doanh nghiệp) **là thủ tục chung với tham số khác nhau**, không phải luồng riêng. Bản 1 đã chia quá chi tiết ở điểm này.
2. **Ba khoảng trống lớn nhất, ảnh hưởng mọi case:** (a) **chữ ký của các bên** vào văn bản (luật coi là cốt lõi); (b) **nhiều bên** và vai (nhân chứng, phiên dịch, đại diện tổ chức); (c) **hai chữ ký phía công chứng** (công chứng viên **và** tổ chức) + dấu thời gian.
3. **Hai lỗi nghiệp vụ cần sửa ngay:** `WILL` chạy trực tuyến (trái Điều 48(2) NĐ), nhãn `MARRIAGE_CERTIFICATE` (không phải giao dịch công chứng).
4. **Bốn mẫu quy trình khác nhau căn bản** (đủ để chọn phạm vi luận văn): **ký nối tiếp bất đồng bộ hai nơi** (C3); **chờ niêm yết ngoài hệ thống** (C6); **bị cấm kênh từ xa và khóa theo sự kiện** (C4, C5); **chứng thực nhẹ phụ thuộc bản chính vật lý** (C11–C13).
5. **Điểm ZKP có lý do tồn tại nhất theo luật:** Điều 42(1) cho phép **không nộp giấy tờ nếu tổ chức khai thác được từ CSDL**. ZKP giải bài toán "chứng minh thuộc tính (đủ tuổi, đúng chủ) mà không trao cả giấy tờ", khớp với tinh thần này. Hãy dựa vào đây khi lập luận.

## 7. Việc còn phải làm trước khi chốt (theo thứ tự ưu tiên)

1. **Đã đọc NĐ 104/2025 toàn văn** (file bạn gửi). Còn lại: kiểm tra phần nào đã "hết hiệu lực một phần" (nguồn ghi cập nhật 23/11/2026), và hỏi chuyên gia hai điểm văn bản không nói rõ: **phân chia/khai nhận di sản có công chứng trực tuyến được không**; **một bên có tham gia trực tuyến một mình tại nhà được không** (Điều 53 nói về điểm cầu của công chứng viên).
2. ~~Đọc NĐ 23/2015, 07/2025, 280/2025~~ **Đã đọc cả ba.** Còn lại: **Công văn 31/KSTT-P4** (14/01/2026) hướng dẫn chứng thực bản sao điện tử, và kiểm tra xem sau 01/11/2025 còn văn bản nào sửa tiếp; hỏi chuyên gia **chứng thực di chúc trực tuyến có được không**.
3. **Tra danh mục giao dịch bắt buộc công chứng** (Bộ Tư pháp đăng theo Điều 3(2) [L]) để biết case nào "phải" và case nào "tùy chọn".
4. **Thời hạn lưu di chúc** và điều kiện cấp bản sao di chúc: chưa có.
5. **Phỏng vấn thực địa** 2–3 công chứng viên để kiểm tra bước nào thực tế khác với luật (ví dụ ký từng trang, tra ngăn chặn thực hiện thế nào).
