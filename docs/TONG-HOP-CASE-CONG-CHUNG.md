# Tổng hợp các case công chứng: phân tích theo luật, phần đã dựng, lý do dùng blockchain, phần chưa dựng

> Viết cho: tác giả luận văn và hội đồng phản biện, dùng làm tư liệu cho chương phân tích nghiệp vụ và chương lập luận công nghệ.
>
> **Nguyên tắc nguồn (không suy đoán):**
> - **Mục 1 và 4** dựa trên 4 file luật được cung cấp, đã đọc lại toàn văn ở bản chữ (Word → text) để đối chiếu số Điều: `23_2015_ND-CP` (NĐ 23/2015), `104_2025_ND-CP` (NĐ 104/2025, 66 Điều), `280_2025_ND-CP` (NĐ 280/2025), `07_2025_ND-CP` (NĐ 07/2025). Phân tích các case trước đó nằm ở [NOTARIZATION-CASES-V2.md](NOTARIZATION-CASES-V2.md).
> - **Luật Công chứng 2024 (46/2024/QH15) không nằm trong 4 file.** Các số Điều của Luật dẫn dưới đây (nhãn **[L]**) lấy từ V2, vốn đọc trên bản sao của bên thứ ba (caselaw.vn), **chưa được đối chiếu lại ở lần viết này**. Phải kiểm với văn bản gốc trước khi trích vào luận văn.
> - **Nghị định 13/2023/NĐ-CP không nằm trong 4 file và không được phân tích trong repo này.** Trong repo chỉ có ghi chú rằng chưa xác minh quan hệ của nó với Luật Bảo vệ dữ liệu cá nhân 2025 ([THESIS-NOTES.md](THESIS-NOTES.md) mục 5.2). Tài liệu này không dựa vào nó.
> - **Mục 2 và 3** dựa trên mã nguồn hiện tại (hợp đồng thông minh, backend, frontend, test), đã đọc trực tiếp. Chỗ nào chỉ dựa vào tài liệu trong `docs/` mà không tự kiểm lại trong code thì ghi rõ.
> - Nhãn: **[NĐ104]**, **[NĐ23]**, **[NĐ280]**, **[NĐ07]**; **[Suy luận]** = suy ra, không có trong văn bản; **[Chưa có]** = không tìm thấy căn cứ trong nguồn hiện có.
> - Hệ thống là **bằng chứng khái niệm**, không có giá trị pháp lý và không phải nền tảng công chứng điện tử theo Điều 51 NĐ104 ([THESIS-NOTES.md](THESIS-NOTES.md) mục 5.3). Tài liệu này mô tả đúng như vậy, không dùng chữ "tuân thủ".

---

## 1. Tất cả các case đã phân tích theo luật

### 1.0 Văn bản và hiệu lực (đã kiểm trong file)

| Văn bản | Nội dung dùng | Ghi chú đã kiểm trong file |
|---|---|---|
| NĐ 104/2025/NĐ-CP (15/5/2025) | Chi tiết Luật Công chứng: ngoài trụ sở (Đ43), niêm yết di sản (Đ44), công bố di chúc (Đ45), ảnh người ký (Đ46), công chứng điện tử (Đ47–61) | Điều 1: "quy định chi tiết một số điều và biện pháp thi hành Luật Công chứng". **Điều 64 đã bị NĐ 280 bãi bỏ** (Điều 3(2)(c) NĐ280) |
| NĐ 23/2015/NĐ-CP | Chứng thực bản sao (Đ18–22), chữ ký (Đ23–26), chữ ký người dịch (Đ27–33), giao dịch (Đ34–40), lưu trữ (Đ14) | Văn bản gốc 2015, **phải đọc cùng NĐ 280** |
| NĐ 280/2025/NĐ-CP (27/10/2025) | Sửa NĐ 23: Đ5, 6, 9(8)(9), 17, 19, 28, 29, 31, 36(1), 38(3), 39(3), 43, 47 | Hiệu lực **01/11/2025** (Điều 3(1)). Điều 3(2) bãi bỏ Điều 1 NĐ 07/2025, Điều 64 NĐ 104 và một số điều NĐ 120/2025 |
| NĐ 07/2025/NĐ-CP | Điều 1 sửa phần chứng thực; Điều 2–4 là hộ tịch, quốc tịch | Phần chứng thực (Điều 1) **đã bị bãi bỏ** bởi Điều 3(2)(a) NĐ280, nên không dùng. Phần hộ tịch, quốc tịch ngoài phạm vi đề tài |

Hệ quả: chỗ nào V2 hay code ghi "Điều 64 NĐ104" cho thẩm quyền chứng thực của công chứng viên thì căn cứ hiện hành là **Điều 5(4) NĐ23 (sửa bởi Điều 1 NĐ280)**: công chứng viên chứng thực các việc ở điểm a, b, c khoản 1 (bản sao, chữ ký, chữ ký người dịch), ký và đóng dấu của tổ chức hành nghề công chứng.

### 1.1 Phân loại và danh mục case (đánh số C1–C15 theo V2)

**Nhóm A. Công chứng giao dịch (Luật Công chứng, thủ tục chung Điều 42 [L])**

| Case | Nội dung | Căn cứ | Điểm riêng của luật |
|---|---|---|---|
| C1 | Mua bán, tặng cho, chuyển nhượng bất động sản | Đ42, 44, 66 [L]; NĐ104 Đ46, 52, 53 | Bất động sản công chứng trong phạm vi tỉnh/thành nơi tổ chức đặt trụ sở (Đ44 [L]); tra CSDL ngăn chặn (Đ66 [L]); hồ sơ lưu ≥ 30 năm (Đ68 [L]) |
| C2 | Thế chấp bất động sản | Đ56 [L] | Thế chấp tiếp theo phải công chứng tại đúng tổ chức đã công chứng lần đầu |
| C3 | Hợp đồng ủy quyền | Đ57, 53 [L] | Hai bên không cùng đến một tổ chức thì chứng nhận hai đợt trên cùng bản gốc; sửa/chấm dứt theo Đ53 (cần thỏa thuận của các bên) |
| C4 | Lập di chúc | Đ58 [L]; **NĐ104 Đ48(2)**, Đ43 | Người lập tự yêu cầu, không ủy quyền; từ chối nếu mất/hạn chế năng lực hoặc bị ép; nhân chứng khi không đọc/ký được; **không công chứng điện tử trực tuyến** (Đ48(2) NĐ104: "trừ di chúc và giao dịch dân sự là hành vi pháp lý đơn phương khác"); công chứng ngoài trụ sở theo Đ46 [L] và các lý do ở Đ43 NĐ104 (khoản 2: phải có địa chỉ cụ thể) |
| C5 | Gửi giữ và công bố di chúc | Đ61 [L]; **NĐ104 Đ45** | Niêm phong trước mặt người lập. Công bố sau khi người lập mất: người yêu cầu phải là người thừa kế, niêm yết theo Đ44, thông báo ≥ 5 ngày làm việc trước họp, họp công khai hoặc không họp (chờ 5 ngày làm việc không phản hồi), gửi bản sao có dấu cho người liên quan. Thời hạn lưu di chúc: **[Chưa có]** |
| C6 | Phân chia/khai nhận di sản | Đ59 [L]; **NĐ104 Đ44** | Niêm yết 15 ngày tại UBND cấp xã (khoản 1, 2); khiếu nại gửi cho tổ chức công chứng (khoản 5); UBND xác nhận trong 3 ngày làm việc sau khi niêm yết xong; **nhận khiếu nại sau khi UBND xác nhận mà trước lúc công chứng thì công chứng viên phải tạm dừng** (khoản 6) |
| C7 | Từ chối nhận di sản | Đ60 [L] | Một bên; **[Suy luận]** thuộc "hành vi pháp lý đơn phương" nên không trực tuyến (văn bản không liệt kê từng loại). Quy định niêm yết riêng: **[Chưa có]** |
| C8 | Thỏa thuận chế độ tài sản vợ chồng | không có thủ tục riêng; thủ tục chung + Đ44 [L] | Đi theo thủ tục chung |
| C9 | Chuyển nhượng động sản có đăng ký (xe, tàu) | không có điều riêng; Đ42(1)(c) [L] | Không bị ràng buộc phạm vi tỉnh |
| C10 | Giao dịch của doanh nghiệp, tổ chức | Đ49(1), 50(2) [L] | Qua người đại diện; đăng ký chữ ký mẫu để ký trước |

**Nhóm B. Công chứng điện tử (khung áp dụng cho các case ở nhóm A khi làm trên nền tảng điện tử)**

| Nội dung | Căn cứ (đã kiểm trong NĐ104) |
|---|---|
| Hai hình thức: trực tiếp và trực tuyến | Đ65 [L]; NĐ104 Đ52 (trực tiếp), Đ53 (trực tuyến) |
| Phạm vi: trực tiếp áp dụng cho mọi giao dịch dân sự; trực tuyến trừ di chúc và hành vi pháp lý đơn phương khác | NĐ104 Đ48(1)(2) |
| Trực tuyến = **cầu truyền hình giữa các công chứng viên tại các điểm cầu**; công chứng viên khởi tạo kiểm tra chữ ký số của tất cả rồi ký, gắn dấu thời gian | NĐ104 Đ53(2)(6)(7) |
| Người dân dùng chữ ký số công cộng của Việt Nam; có thể được cấp chứng thư chữ ký số qua VNeID tại thời điểm giao dịch | NĐ104 Đ50(1)(2) |
| Chữ ký số của công chứng viên và tổ chức có dấu thời gian của nhà cung cấp dịch vụ tin cậy Việt Nam; đăng ký tại Sở Tư pháp | NĐ104 Đ49(2) |
| Ảnh chụp công chứng viên chứng kiến việc ký là bắt buộc (nhận diện được người ký và công chứng viên, không chỉnh sửa, kể cả nhân chứng/phiên dịch); quay phim chỉ khi các bên và công chứng viên thấy cần | NĐ104 Đ46(1)(3)(6) |
| Văn bản điện tử có QR/link/mã tham chiếu; sửa lỗi kỹ thuật, sửa/hủy giao dịch là trang riêng có chữ ký số của công chứng viên và tổ chức, đính kèm và luôn hiện cùng văn bản gốc | NĐ104 Đ47(2)(5)(6) |
| Nền tảng: định danh điện tử tối thiểu mức 2, đối chiếu bản sao điện tử với bản chính, video call + chụp ảnh, kết nối CSDL công chứng địa phương theo thời gian thực, an toàn thông tin cấp độ 3; cổng tham chiếu là điểm truy cập chính thức | NĐ104 Đ51 |
| Tham chiếu văn bản cho cơ quan nhà nước, công chứng viên, người tham gia hoặc người liên quan khi người tham gia đồng ý | NĐ104 Đ61(3) |

**Nhóm C. Chứng thực (NĐ 23/2015 đã sửa bởi NĐ 280/2025), công chứng viên chỉ làm bản sao, chữ ký, chữ ký người dịch**

| Case | Căn cứ | Điểm riêng đã kiểm trong file |
|---|---|---|
| C11 Chứng thực bản sao từ bản chính | NĐ23 Đ18–22, Đ7, Đ14; NĐ280 Đ5(4)(5)(a), Đ6, Đ9(8)(9), Đ19 | Phải có **bản chính** để đối chiếu; không phụ thuộc nơi cư trú; thời hạn trong ngày (nhận sau 15 giờ thì ngày làm việc kế tiếp, Đ7); cơ quan nhận không được đòi bản sao có chứng thực, phải nhận giấy tờ cấp dạng điện tử (Đ6 sửa); không đòi giấy tờ đã tích hợp VNeID khi người dân đã xuất trình thông tin từ VNeID (Đ9(8)); chỉ lưu sổ chứng thực vĩnh viễn (Đ14(1)) |
| C12 Chứng thực chữ ký | NĐ23 Đ23–26, Đ14(2); NĐ280 Đ2(1)(a)(b)(c) | **Ký trước mặt** người chứng thực; giấy tờ tùy thân gồm Căn cước điện tử, CCCD, Thẻ căn cước, Giấy chứng nhận căn cước, hộ chiếu… còn hạn; **không được chứng thực chữ ký** nếu người yêu cầu không nhận thức được hành vi, giấy tờ tùy thân hết hạn/giả, nội dung trái pháp luật, hoặc văn bản là giao dịch (Đ25(1)–(4), trừ giấy ủy quyền ở Đ24(4)(d)); lưu một bản giấy tờ 2 năm |
| C13 Chứng thực chữ ký người dịch | NĐ23 Đ27–33; NĐ280 Đ28, 29, 31 sửa | Người dịch phải đủ điều kiện (Đ27); hai đường: cộng tác viên của UBND xã/tổ chức công chứng (có hợp đồng cộng tác viên, danh sách Sở Tư pháp phê duyệt, chữ ký mẫu) hoặc người tự dịch cho mục đích cá nhân (bằng cấp, ký trước mặt); công chứng viên chỉ chịu trách nhiệm về **chữ ký**, không về độ chính xác bản dịch (Đ30) |
| C15 Chứng thực giao dịch (ở UBND cấp xã) | NĐ23 Đ34–40; NĐ280 Đ5(1)(d)–(i), Đ36(1), 38(3), 39(3) | **Thẩm quyền Chủ tịch UBND cấp xã**, không phải công chứng viên (Đ5(1), Đ5(4) chỉ giao công chứng viên điểm a, b, c). Người yêu cầu chịu toàn bộ trách nhiệm về nội dung, tính hợp pháp (Đ35(1)); người chứng thực chỉ chịu trách nhiệm về thời gian, địa điểm, năng lực, ý chí, chữ ký (Đ35(2)). NĐ280 cho phép thực hiện trực tiếp, qua bưu chính hoặc **trực tuyến** (Đ36(1), 38(3), 39(3)) |

**Nhóm D. Vòng đời văn bản đã công chứng**

| Case | Căn cứ | Nội dung |
|---|---|---|
| Sửa lỗi kỹ thuật | Đ52 [L]; NĐ104 Đ47(5) | Chỉ lỗi không ảnh hưởng quyền, nghĩa vụ; thông báo bằng văn bản trong 3 ngày làm việc [L]; văn bản điện tử: trang riêng, ký số của công chứng viên và tổ chức, đính kèm bản gốc |
| Sửa đổi, bổ sung, chấm dứt, hủy | Đ53 [L]; NĐ104 Đ47(6) | Cần thỏa thuận của tất cả người đã ký [L]; văn bản đính kèm và luôn hiện cùng bản gốc |
| Tuyên vô hiệu | Đ54 [L] | Do Tòa án |
| Cấp bản sao | Đ69 [L]; NĐ104 Đ61(3) | Cho cơ quan nhà nước, các bên, người có quyền; với người liên quan phải có sự đồng ý của người tham gia; chỉ tổ chức đang lưu bản gốc cấp |

### 1.2 Quy tắc chung R1–R13 (trích từ V2, dùng khi đối chiếu ở mục 2 và 4)
R1 không phải nộp giấy tờ khai thác được từ CSDL (Đ42(1) [L]); R2 từ chối có giải thích (Đ42(2)); R3 nghi cưỡng ép/mất năng lực thì xác minh hoặc từ chối (Đ42(4)); R4 soạn thảo, sửa dự thảo nhiều vòng (Đ42(5), 43); R5 ký từng trang, chụp ảnh người ký (Đ42(6)(7), 50 [L]; NĐ104 Đ46); R6 lời chứng đủ nội dung (Đ48 [L]); R7 công chứng viên ký và tổ chức đóng dấu (Đ6(1), 64(2) [L]); R8 địa điểm ngoại lệ (Đ46 [L]; NĐ104 Đ43); R9 người làm chứng, phiên dịch (Đ49 [L]); R10 xung đột lợi ích (Đ9(1)(c) [L]); R11 lưu hồ sơ ≥ 30 năm (bất động sản), ≥ 10 năm (khác) (Đ68(2) [L]); R12 cấp bản sao có điều kiện (Đ69 [L]); R13 sửa/hủy cần mọi người đã ký (Đ53 [L]).

---

## 2. Các case đã dựng trong hệ thống

Chỉ liệt kê những gì có thật trong mã nguồn. Mỗi quy trình là chuỗi thao tác theo thứ tự thực thi trong code (`case.service.ts`, `NotarizationWorkflow.sol`, `certification.service.ts`) và giao diện (`packages/frontend/app`).

**Các actor:** *Người dân* (mỗi bên là một ví + một DID, có VC giả lập từ mock-vneid-issuer), *Công chứng viên* (đăng nhập tài khoản, có chứng thư số X.509 do CA giả lập cấp), *UBND cấp xã* (giả lập, chỉ ở case phân chia di sản), *Bất kỳ ai* (tra cứu công khai, nộp khiếu nại).

**Bốn "profile" (bộ quy tắc) hiện có** nằm ở [case-profile.ts](../packages/backend/src/modules/cases/case-profile.ts): `POA`, `REAL_ESTATE_SALE`, `WILL`, `INHERITANCE_DIVISION`. Mọi hồ sơ nhiều bên chạy cùng một khung, khác nhau ở profile. Mỗi profile được đăng ký trên chain cùng một mã băm toàn bộ quy tắc, nên chứng thư chứng minh được nó được cấp theo bộ quy tắc nào.

### 2.0 Khung chung của hồ sơ nhiều bên (các bước lặp lại ở mục 2.1–2.4)

```
[Người mở] đăng nhập danh tính (VC) --> dựng bằng chứng tuổi ≥ 18 (ZKP, trong trình duyệt) --> chọn loại giao dịch + kênh
 --> chọn/tải tài liệu (băm SHA-256 ở trình duyệt) --> mời các bên (ví) --> ký thách thức bằng ví --> mở hồ sơ (ghi lên chain)
--> [Các bên được mời] vào ghế: mỗi bên có VC + ZKP riêng (một người không ngồi hai ghế)
--> [Công chứng viên] gặp từng bên qua video (mỗi bên một phòng) --> niêm phong video (một băm chung ghi lên chain)
--> [Tài liệu] lưu mã hóa (phải đúng tệp đã băm khi mở hồ sơ)
--> [Mỗi bên] chụp ảnh lúc ký --> (nếu ký từng trang: xác nhận từng trang) --> ký EIP-712 trên chain
--> [Công chứng viên] kiểm tra điều kiện của profile --> ký (dấu tổ chức + chữ ký công chứng viên + dấu thời gian) --> cấp chứng thư (SBT) + số CC-năm-số
--> hệ thống ghi sự kiện "giao bản điện tử" (giả lập) --> [Bất kỳ ai] tra cứu tại /verify
```
Công chứng viên có thể **từ chối hồ sơ bất cứ lúc nào trước khi cấp**, bắt buộc nêu lý do ≥ 10 ký tự (`reject`).

### 2.1 Ủy quyền — profile `POA` (đối ứng C3)
- **Căn cứ trong profile:** Luật CC 2024 Đ57, Đ53; NĐ104 Đ46, Đ52.
- **Vai và quy tắc:** `PRINCIPAL` (bên ủy quyền) 1, `AGENT` (bên được ủy quyền) 1; ký **nối tiếp** (bên ủy quyền trước); kênh `IN_PERSON`, `E_DIRECT`, `E_REMOTE`; `maxValidityDays = 0` (không giới hạn tối đa; giao diện tạo hồ sơ cho chọn hạn chung cho mọi profile: không hạn, 30 ngày, 1 năm, 5 năm); không niêm yết, không tra sổ tài sản.
- **Quy trình:**
`Bên ủy quyền: xác thực danh tính + ZKP tuổi --> chọn POA, kênh, (tùy chọn) hạn hiệu lực --> tải tài liệu --> mời ví bên được ủy quyền --> mở hồ sơ --> Bên được ủy quyền: xác thực danh tính + ZKP tuổi --> vào ghế --> Công chứng viên: gặp từng bên qua video, niêm phong --> tài liệu lưu --> Bên ủy quyền: chụp ảnh --> ký --> Bên được ủy quyền: chụp ảnh --> ký (chain từ chối nếu ký trước) --> Công chứng viên: ký + dấu tổ chức + dấu thời gian --> cấp SBT + số CC --> tra cứu (có ngày hết hạn nếu đặt hạn)`

### 2.2 Mua bán bất động sản — profile `REAL_ESTATE_SALE` (đối ứng C1)
- **Căn cứ trong profile:** Luật CC 2024 Đ42, 44, 66; NĐ104 Đ46, 52.
- **Vai và quy tắc:** `SELLER` 1–2, `BUYER` 1–2; ký **song song**, **ký từng trang**; kênh `IN_PERSON`, `E_DIRECT` (**không** có từ xa); gắn **tài sản** (loại `LAND`, nhập số thửa/số giấy chứng nhận); tra **sổ tài sản (giả lập)**; khóa tài sản trên chain.
- **Quy trình:**
`Bên bán: xác thực + ZKP --> chọn REAL_ESTATE_SALE --> nhập số thửa (ví dụ BD100001) --> tải PDF --> mời bên bán còn lại/bên mua --> hệ thống tra sổ tài sản (tồn tại, không bị ngăn chặn/thế chấp, người bán đúng chủ ghi trong sổ) --> mở hồ sơ + khóa tài sản trên chain (hồ sơ thứ hai cùng tài sản bị từ chối) --> các bên còn lại: xác thực + ZKP --> vào ghế (người bán thêm bị kiểm là chủ sở hữu) --> Công chứng viên: gặp từng bên, niêm phong video --> PDF lưu, tách băm từng trang --> mỗi bên: chụp ảnh --> xác nhận đã đọc từng trang --> ký tài liệu và ký danh sách băm các trang --> Công chứng viên: tra sổ lần nữa (chặn nếu có lệnh ngăn chặn mới hoặc bỏ sót đồng sở hữu) --> ký + dấu tổ chức + dấu thời gian --> cấp SBT + số CC (tài sản vẫn khóa khi chứng thư còn hiệu lực) --> tra cứu (hiện số thửa đã được tra sổ)`

### 2.3 Di chúc — profile `WILL` (đối ứng C4)
- **Căn cứ trong profile:** Luật CC 2024 Đ58; NĐ104 Đ48(2); Bộ luật Dân sự 2015 Đ630.
- **Vai và quy tắc:** `TESTATOR` 1, `WITNESS` 0–2 (bắt buộc ít nhất một khi người mở đánh dấu "cần người làm chứng"); ký **nối tiếp**; kênh `IN_PERSON`, `E_DIRECT`, **từ xa bị chặn cả ở backend lẫn trên chain**; **hồ sơ kín** (token ghi loại `SEALED`, không ghi DID); công chứng viên phải ghi hai nhận định `CAPACITY` (năng lực hành vi) và `FREE_WILL` (tự nguyện); tùy chọn **khẩn cấp** (hiệu lực chỉ 90 ngày); sửa/hủy chỉ cần người lập (`amendRoles: TESTATOR`).
- **Quy trình:**
`Người lập: xác thực + ZKP --> chọn WILL, kênh (không có từ xa), tùy chọn cần người làm chứng/khẩn cấp --> tải tài liệu --> (mời người làm chứng nếu có) --> mở hồ sơ --> Người làm chứng: xác thực + ZKP --> vào ghế --> Công chứng viên: gặp từng người, niêm phong video --> tài liệu lưu --> Công chứng viên: ghi nhận định năng lực + tự nguyện (chọn "không đạt" kèm lý do thì hồ sơ bị từ chối và dừng) --> Người lập: chụp ảnh --> ký --> Người làm chứng: chụp ảnh --> ký --> Công chứng viên: ký (chỉ khi đã có đủ hai nhận định đạt) + dấu tổ chức + dấu thời gian --> cấp SBT (loại SEALED) + số CC --> tra cứu công khai chỉ báo có chứng thư hợp lệ, không hiện loại giao dịch, người, tài liệu, danh sách bên`

### 2.4 Phân chia di sản — profile `INHERITANCE_DIVISION` (đối ứng C6)
- **Căn cứ trong profile:** Luật CC 2024 Đ59; NĐ104 Đ44.
- **Vai và quy tắc:** `HEIR` 2–8; ký **song song, từng trang**; kênh `IN_PERSON`, `E_DIRECT`; gắn **di sản** (loại `ESTATE`, nhập số giấy chứng tử); tra **sổ di sản (giả lập)**; **niêm yết 15 ngày**, hạn do hợp đồng tính từ lúc mở hồ sơ; khiếu nại làm tạm dừng.
- **Quy trình:**
`Một người thừa kế: xác thực + ZKP --> chọn INHERITANCE_DIVISION --> nhập số giấy chứng tử (ví dụ CT100001) --> tải PDF --> mời các người thừa kế còn lại --> hệ thống tra sổ di sản (chứng tử có thật, không tranh chấp, người thừa kế có tên trong sổ) --> mở hồ sơ; hợp đồng ghi mốc kết thúc niêm yết = lúc mở + 15 ngày --> các người thừa kế khác: xác thực + ZKP --> vào ghế (bỏ sót người thừa kế ghi trong sổ thì không niêm phong được) --> Công chứng viên: gặp từng người, niêm phong video --> [Niêm yết] UBND (giả lập) xác nhận đã niêm yết bằng khóa riêng, mỗi hồ sơ một lần --> Bất kỳ ai: có thể gửi khiếu nại ở trang công khai /notice/<id> --> Công chứng viên: bác khiếu nại (hồ sơ tiếp tục) hoặc chấp nhận (hồ sơ bị từ chối) --> khi đồng thời đã xác nhận, qua mốc 15 ngày (theo thời gian chain) và không còn khiếu nại: mỗi người thừa kế chụp ảnh --> xác nhận từng trang --> ký --> Công chứng viên: ký (chain từ chối nếu chưa tới mốc niêm yết) + dấu tổ chức + dấu thời gian --> cấp SBT + số CC (di sản bị khóa theo chứng thư)`
- **Phân biệt chỗ nào chain bảo đảm, chỗ nào chỉ backend:** mốc 15 ngày được hợp đồng kiểm (lỗi `NoticeNotOver`); **xác nhận của UBND và khiếu nại chỉ nằm ở backend/DB**, hợp đồng không biết (ghi ở [EVALUATION.md](EVALUATION.md) T21, T22 và thể hiện trong `noticeBlock` của `case.service.ts`).

### 2.5 Chứng thực bản sao từ bản chính (đối ứng C11)
Luồng nhẹ, **không** hồ sơ nhiều bên, không video, không SBT (`certification.service.ts`).
`Công chứng viên: vào trang certify --> chọn "Certified copy" --> tải tệp (băm), nhập số trang --> xác nhận đã đối chiếu bản chính (bắt buộc, không tick thì bị từ chối) --> hệ thống cấp số SAO-năm-số, chỉ lưu băm của tệp --> bản ghi chờ neo --> (xem 2.7) --> tra cứu bằng số SAO-...`

### 2.6 Chứng thực chữ ký (đối ứng C12)
`Công chứng viên: chọn "Signature" --> chọn loại giấy (cho phép: APPLICATION, DECLARATION, COMMITMENT, PERSONAL_PAPER), nhập DID người ký --> xác nhận người ký ký trước mặt (bắt buộc) --> loại giấy là CONTRACT, TRANSACTION, WILL, POWER_OF_ATTORNEY, PROPERTY_TRANSFER thì hệ thống từ chối (phải công chứng đầy đủ) --> cấp số CTCK-năm-số --> bản ghi chờ neo --> tra cứu`

### 2.7 Neo lô Merkle cho chứng thực nhẹ (hợp đồng `CertificationAnchor`)
`Công chứng viên: bấm "neo lô" --> hệ thống gom mọi bản ghi chưa neo, mỗi bản ghi là một lá (keccak256 của nội dung chuẩn hóa), dựng cây Merkle --> ghi một gốc lên chain trong một giao dịch --> mỗi bản ghi nhận chứng minh Merkle --> Bất kỳ ai tra SAO-/CTCK-: băm lại bản ghi, kiểm chứng minh với gốc đọc từ chain; sửa bản ghi thì băm đổi và chứng minh sai`
Bản ghi **chưa neo** chưa được chain bảo vệ. Neo là thao tác tay của công chứng viên.

### 2.8 Vòng đời sau khi cấp (đối ứng nhóm D)
Chứng thư đã cấp không bị sửa; mọi thay đổi là **hồ sơ mới liên kết bản gốc**.
- **Sửa đổi/hủy (đối ứng Đ53):** `Người dân: bấm "Amend…"/"Cancel…" ở trang chứng thư --> form mở với đúng các bên của bản gốc --> chạy lại đủ khung chung (mở, vào ghế, video, ký, công chứng viên ký, cấp) --> khi cấp, "sửa": hai chứng thư liên kết nhau, bản gốc vẫn hợp lệ; "hủy": bản gốc bị đánh dấu hủy, và thu hồi trên chain nếu tài khoản relayer có quyền admin`. Điều kiện: bản gốc còn hiệu lực, cùng profile, mọi người đã ký bản gốc phải có mặt (di chúc chỉ cần người lập).
- **Sửa lỗi kỹ thuật (đối ứng Đ52 [L], NĐ104 Đ47(5)):** `Công chứng viên: gọi API ghi bản đính chính (≥ 10 ký tự) --> gắn vào chứng thư --> trang tra cứu hiện số lần đính chính`. **Chỉ có API, chưa có giao diện** (đã kiểm: không có hàm tương ứng trong `frontend/lib/api.ts`).
- **Cấp bản sao (đối ứng Đ69 [L]):** `Một bên của hồ sơ: bấm xin bản sao --> cấp ngay, số <số chứng nhận>/BS-n`; công chứng viên xin phải nêu lý do ≥ 10 ký tự; chứng thư đã hủy/hết hạn thì không cấp; di chúc: công chứng viên không cấp cho người ngoài.
- **Thu hồi theo quyết định tòa (đối ứng Đ54 [L]):** `Công chứng viên: gọi API nhập số quyết định + lý do --> chứng thư hết hiệu lực, quyết định hiện ở trang tra cứu`. Hệ thống **chỉ ghi lại**, không xác minh quyết định. **Chỉ có API.**

### 2.9 Luồng đơn lẻ ban đầu (profile dựng sẵn `LEGACY_SINGLE`)
Có trong code ([notarization.service.ts](../packages/backend/src/modules/notarization/notarization.service.ts), `initiateRequest` trong hợp đồng) và trong giao diện `/citizen/request`. Một người dân, loại tài liệu chỉ gồm giấy tờ một bên: `DECLARATION`, `COMMITMENT`, `APPLICATION`, `PERSONAL_PAPER` (trùng danh sách chữ ký được phép ở chứng thực nhẹ; giấy tờ nhiều bên đi qua luồng nhiều bên); không ký bên, không tra sổ; **chặn** các loại `WILL`, `DI_CHUC`, `MARRIAGE_CERTIFICATE`, `GIAY_CHUNG_NHAN_KET_HON` ở kênh này. Đây là luồng khái quát, **không ứng với một case cụ thể của luật** nên không được tính vào danh mục C1–C15.
`Người dân: xác thực + ZKP tuổi --> chọn loại tài liệu, tải tệp --> ký thách thức bằng ví --> gửi yêu cầu (ghi lên chain) --> vào phòng video --> Công chứng viên: niêm phong video --> ký (chữ ký công chứng viên, chưa có dấu tổ chức) --> tài liệu lưu mã hóa --> cấp SBT + số CC --> tra cứu`

### 2.10 Tổng hợp đối chiếu case đã dựng với luật

| Case luật | Hệ thống | Mức khớp (nêu thật) |
|---|---|---|
| C1 | `REAL_ESTATE_SALE` | Có hai bên trở lên, ký từng trang, tra sổ giả lập, khóa tài sản, chặn từ xa. **Chưa** có thế chấp, tặng cho, chuyển nhượng riêng; chưa ràng buộc phạm vi tỉnh (Đ44 [L]) |
| C3 | `POA` | Có ký nối tiếp, hạn hiệu lực, sửa/hủy cần cả hai bên. **Chưa** có chứng nhận hai đợt hai tổ chức (Đ57(1) [L]) |
| C4 | `WILL` | Có chặn từ xa trên chain, nhân chứng, hai nhận định, hồ sơ kín, khẩn cấp 90 ngày. Hạn 90 ngày là **xấp xỉ**: Đ58(3) [L] (theo V2) nói văn bản mất hiệu lực sau 3 tháng nếu người lập hết nguy hiểm mà chưa nộp đủ giấy tờ; code không mô hình hóa điều kiện "hết nguy hiểm/nộp bổ sung", chỉ đặt hạn cứng 90 ngày |
| C6 | `INHERITANCE_DIVISION` | Có niêm yết 15 ngày, khiếu nại, tạm dừng. Địa điểm niêm yết (UBND cấp xã nơi thường trú cuối cùng, thêm xã nơi có bất động sản, Sở Tư pháp…) **không** mô hình hóa theo Đ44(2)(3)(4); `location` chỉ là một chuỗi do UBND giả lập nhập |
| C11 | chứng thực bản sao | Chỉ băm và cờ "đã thấy bản chính"; không kiểm bản chính |
| C12 | chứng thực chữ ký | Có chặn giao dịch (Đ25(4) NĐ23). Chữ ký trong bản ghi là lời xác nhận của công chứng viên, không phải chữ ký ví của người ký |
| Nhóm D | vòng đời | Sửa/hủy, bản sao: có. Sửa lỗi kỹ thuật, thu hồi theo tòa: chỉ API |

Các quy tắc chung R1–R13 đã làm/chưa làm: xem [EVALUATION.md](EVALUATION.md) mục 6.1. Tóm tắt: có R2, R5 (ảnh người ký và ký từng trang), R7 (CA giả lập), R12, R13; một phần R3, R6, R9 (chỉ nhân chứng); chưa R4, R8, R10, R11.

---

## 3. Vì sao hệ thống dùng blockchain và các thành phần đi kèm

> Chỉ nêu những gì code thực sự làm. Chỗ nào là giới hạn của prototype được ghi ngay cạnh lập luận, vì một lập luận thiếu giới hạn sẽ không đứng được trước hội đồng.

### 3.1 Bài toán và vì sao cơ sở dữ liệu thông thường không đủ
Một chứng thư công chứng chỉ có giá trị khi **ai cũng kiểm được mà không phải tin nhà vận hành**. Với cơ sở dữ liệu tập trung, người có quyền quản trị (hoặc kẻ chiếm quyền) có thể sửa một bản ghi, xóa một chứng thư, hoặc cấp một chứng thư giả mà dấu vết chỉ nằm trong chính hệ thống đó. Những tính chất cần có và cách hệ thống đạt được:

| Tính chất cần có | CSDL thông thường | Cách hệ thống làm (có trong code) |
|---|---|---|
| Bản ghi đã cấp không sửa được | Quản trị viên sửa được, dấu vết do chính hệ thống giữ | `NotarizationSBT` lưu bản ghi (`docHash`, `videoSessionHash`, `ipfsCid`, chữ ký công chứng viên, thời gian, số khối). **Không có hàm sửa hay xóa bản ghi**; hàm duy nhất đụng tới bản ghi là `revoke`, chỉ đổi trạng thái `ACTIVE → REVOKED` (và chỉ khi đang `ACTIVE`). Thời gian và số khối do chính hợp đồng SBT điền, không nhận từ người gọi |
| Không ai tự cấp được chứng thư | Ai có quyền ghi DB là cấp được | Chỉ hợp đồng workflow mới gọi được `mint` (`onlyWorkflow`); sau `lockWorkflow` thì ngay cả chủ sở hữu hợp đồng cũng không đổi được địa chỉ này. `mintNotarization` chỉ chạy được khi trạng thái là `SIGNED_CA`, do đúng công chứng viên đã mang hồ sơ từ bước video, và chỉ khi mọi bên đã vào ghế, đã ký |
| Một tài liệu chỉ có một công chứng hiệu lực | Phải tin ứng dụng kiểm | `activeRequestOf[docHash]`: hợp đồng từ chối hồ sơ thứ hai cùng `docHash` dù backend có sai |
| Một tài sản chỉ có một hồ sơ đang mở | Dễ chồng chéo khi hai ứng dụng/hai bản ghi | `activeRequestOfAsset[assetKey]` khóa theo băm mã tài sản, **bất kể tài liệu là gì**; khóa chỉ nhả khi thu hồi |
| Quy tắc nghiệp vụ không lách được bằng cách sửa backend | Logic nằm trong ứng dụng | Kênh cho phép, vai và số lượng bên, thứ tự ký, mốc niêm yết, hạn hiệu lực tối đa được hợp đồng kiểm lúc mở hồ sơ và khi chuyển bước. Ví dụ: `initiateCase` revert `ChannelNotAllowed` khi di chúc mở bằng kênh từ xa; `submitCASignature` revert `NoticeNotOver` khi chưa hết niêm yết |
| Chứng minh "chứng thư này theo bộ quy tắc nào" | Không có | Mỗi profile đăng ký kèm `profileHash` (băm JSON chuẩn hóa của toàn bộ quy tắc, gồm `version`); `profileHash` nằm trong thông điệp EIP-712 mà các bên ký và trong chữ ký của công chứng viên |
| Kiểm tra độc lập, công khai | Phải tin API của nhà vận hành | `/verify` đọc bản ghi, trạng thái hiệu lực và chữ ký **từ chain** rồi so với dữ liệu trong DB; khác nhau thì báo lỗi (`Signature differs from the one recorded on-chain`, `not recorded on the current blockchain`) |

### 3.2 Điểm nhấn: toàn vẹn và bảo mật của tài liệu và các case trong cấp phát và thu hồi — nhờ lưu mã hash trên blockchain

**Cơ chế cốt lõi (đã đọc trong code):**
1. Khi mở hồ sơ, tài liệu được băm SHA-256 ở trình duyệt; `docHash` được ghi lên chain ngay lúc mở (`initiateCase`).
2. Khi tải tài liệu lên, backend **tự băm lại** và từ chối nếu khác `docHash` đã cam kết (`This file is not the document the case was created for (hash mismatch)`).
3. Tài liệu được mã hóa AES-256-GCM theo từng đối tượng (khóa dữ liệu ngẫu nhiên được bọc bằng khóa chủ, ngữ cảnh `case:<id>` làm dữ liệu xác thực bổ sung) rồi lưu theo CID (`rawCidV1`, sha2-256) của **bản mã hóa**; khi đọc lại hệ thống kiểm CID và kiểm xác thực mã hóa. Bản mã bị đổi một byte hoặc bị đánh tráo sang hồ sơ khác thì giải mã thất bại. Mặc định lưu cục bộ; ghim lên IPFS có mã nhưng **chưa kiểm chứng với node thật** ([THESIS-NOTES.md](THESIS-NOTES.md) mục 2).
4. Khi cấp, SBT ghi `docHash`, `videoSessionHash` (băm chung các phiên video), `ipfsCid`, chữ ký công chứng viên; hợp đồng workflow tự tính `partiesRoot` (gốc Merkle của `keccak(ví, vai, cam kết danh tính)` của các bên) và backend đối chiếu với gốc đã ký, lệch thì ghi sự kiện `PARTIES_ROOT_MISMATCH`.
5. Người ký ký EIP-712 trên `(requestId, partyIndex, docHash, profileHash)`; ký từng trang thì ký thêm danh sách băm các trang. Hợp đồng kiểm chữ ký thuộc đúng ví của bên đó.

**Hệ quả cho từng kiểu tấn công vào tài liệu và chứng thư:**

| Kẻ tấn công làm gì | Kết quả | Dựa vào |
|---|---|---|
| **Sửa nội dung** tài liệu đã công chứng (kể cả một ký tự) | Băm đổi → không khớp `docHash` trên chain → tra cứu theo băm không ra chứng thư; tệp lưu trữ bị sửa thì giải mã/CID thất bại | SHA-256 + `docHash` bất biến trong SBT; AEAD + CID khi đọc |
| **Xóa** chứng thư | Bản ghi on-chain không có hàm xóa; xóa dữ liệu trong DB thì `/verify` vẫn đọc được bản ghi từ chain khi chain kết nối | Không có hàm xóa trong `NotarizationSBT`; token không chuyển nhượng, không burn công khai |
| **Làm giả** chứng thư (tự dựng bản ghi, tự cấp) | Không mint được nếu không có `NOTARY_ROLE`, không qua đủ các bước (ZKP của mọi bên, chữ ký EIP-712 của mọi bên, chữ ký công chứng viên); số chứng nhận giả không có bản ghi trên chain nên bị từ chối | `onlyWorkflow`, `onlyRole(NOTARY_ROLE)`, máy trạng thái, `exists` |
| **Đổi trạng thái** trong DB để một chứng thư đã hủy trông còn hiệu lực | `/verify` lấy hiệu lực từ `isValid` và `status` trên chain, không từ DB | `isValid`, `status == ACTIVE` |
| **Thay chữ ký** công chứng viên trong DB | `caValidation.matchesOnChain` so với `notarySignature` lưu trong SBT; lệch thì `valid = false` | So sánh với chữ ký trên chain |
| **Giả mạo ví/người ký** | Chữ ký EIP-712 phải khôi phục ra đúng ví của bên đó; ZKP gắn với ví và DID | `ECDSA.recover`, `holderAddress`, `didHash` |
| **Cấp hai lần** cho cùng tài liệu hay tài sản | Bị hợp đồng từ chối | `activeRequestOf`, `activeRequestOfAsset` |

**Thu hồi (không xóa, mà thêm dấu vết không sửa được):**
- `revokeNotarization` (chỉ `ADMIN_ROLE`) đặt `REVOKED`, **nhả** khóa tài liệu và khóa tài sản, gọi `sbt.revoke(tokenId, reason)` và phát sự kiện kèm lý do. Bản ghi gốc **vẫn còn**: ai cũng thấy chứng thư từng tồn tại và bị thu hồi lúc nào, vì sao. Không có đường "khôi phục" `REVOKED → ACTIVE`.
- Sửa/hủy giao dịch là **hồ sơ mới liên kết** bản gốc, cần mọi người đã ký bản gốc (di chúc: chỉ người lập); chứng thư gốc không bị ghi đè. Điều này khớp hướng của Đ47(5)(6) NĐ104 (văn bản sửa/hủy đính kèm và hiện cùng văn bản gốc) ở mức nguyên lý.
- Hết hạn (nếu có `expiresAt`) do hợp đồng tính theo thời gian khối: `isValid` trả `false` mà không cần ai thao tác.

**Lưu ý trung thực về "không thể sửa, xóa, làm giả":** đúng cho **bản ghi trên chain** và cho khả năng **phát hiện** khi dữ liệu ngoài chain bị đụng tới. Chưa đúng ở các điểm sau, và phải nói rõ khi bảo vệ:
- Chạy trên **Hardhat cục bộ**, không phải mạng công khai/liên minh; hợp đồng **chưa được kiểm toán**.
- **Backend/relayer là điểm tin cậy tập trung** (T13 trong [THESIS-NOTES.md](THESIS-NOTES.md)): relayer giữ `NOTARY_ROLE`, master key lưu trữ và khóa CA giả lập. Kẻ chiếm backend có thể đọc tài liệu và mint chứng thư. Chain bảo đảm hệ quả của việc đó **không thể xóa dấu vết**, chứ không ngăn được nó.
- **Thu hồi cần quyền admin** (một ví EOA, T19). Nếu relayer không có quyền này thì backend chỉ đánh dấu hủy trong DB và chain vẫn coi là còn hiệu lực (`endCertificate`, T24).
- Khi chain không kết nối, `/verify` rơi về đọc DB (`source: 'database'`), lúc đó không còn bảo đảm của chain.
- Hash trên chain chứng minh **"văn bản này đã qua quy trình này vào thời điểm này"**, không chứng minh nội dung hợp pháp, và không tự có giá trị pháp lý.
- Nhận định của công chứng viên (năng lực, tự nguyện), xác nhận niêm yết và khiếu nại, kết quả tra sổ tài sản chỉ là bản ghi DB, không được chain bảo vệ (T20–T22).
- Xung đột với yêu cầu xóa/lưu trữ theo luật: dữ liệu trên chain không xóa được; thiết kế chỉ đưa băm và CID của bản mã hóa lên chain; "xóa khóa từng đối tượng" **chưa cài đặt** ([THESIS-NOTES.md](THESIS-NOTES.md) mục 5.4). R11 (lưu 30/10 năm) chỉ được ghi trong profile (`retentionYears`), **không được thi hành**.

### 3.3 Lý do cho từng thành phần công nghệ

**DID, VC và ZKP (chứng minh tuổi ≥ 18 mà không lộ dữ liệu)**
- Nhu cầu nghiệp vụ: mỗi bên phải là người đủ năng lực; Điều 42(1) [L] cho phép **không nộp giấy tờ khai thác được từ CSDL** (R1). Thay vì nộp bản sao CCCD, người dân chứng minh một thuộc tính.
- Cách làm (circuit [AgeAndIdentityProof.circom](../packages/zkp-circuits/circuits/AgeAndIdentityProof.circom), Groth16): chứng minh (1) issuer tin cậy đã ký (năm sinh, số CCCD, băm DID) bằng EdDSA-Poseidon, (2) `birthYear + minAge ≤ currentYear`, (3) `commitment = Poseidon(citizenId, secret)`, (4) bằng chứng gắn với một ví (`holderAddress`), (5) gắn với DID (`didHash`). Năm sinh và số CCCD **không** lộ lên chain.
- Được kiểm ở **ba tầng**: trong circuit, ở backend (`ZkpService`) và trong hợp đồng (`_verifyProof`: khóa issuer, năm hiện tại, tuổi tối thiểu 18, ví, DID, rồi verifier Groth16). Một người không chiếm được hai ghế của cùng hồ sơ vì cùng `commitment` bị từ chối (`SamePersonAlreadyInThisCase`).
- Giới hạn: trusted setup một bên với entropy cố định (chỉ chấp nhận cho demo); tuổi tính theo **năm** nên người sinh năm 2007 qua được từ 1/1/2025 (T4); `secret` do người dùng chọn nên một người dùng hai `secret` khác vẫn lọt (T29); issuer là mock-vneid-issuer, không phải VNeID.
- **Không tuyên bố** ZKP làm hệ thống đạt "định danh mức 2" theo Đ51(1)(a) NĐ104.

**Hợp đồng thông minh và máy trạng thái (`NotarizationWorkflow`)**
- Mã hóa quy trình thành luật chơi không lách được: `INITIATED → VIDEO_VERIFIED → SIGNED_CA → NOTARIZED_MINTED`, `REVOKED`; `exists` chặn thao tác trên hồ sơ không tồn tại; một công chứng viên (`notaryAddress`) mang hồ sơ từ video tới mint; `pause` dừng việc mới nhưng vẫn cho thu hồi; admin đổi qua chuyển giao hai bước có độ trễ (`AccessControlDefaultAdminRules`).
- Giá trị so với kiểm ở ứng dụng: **kiểm ở backend là để báo lỗi dễ hiểu, kiểm ở hợp đồng là thẩm quyền cuối**; backend sai hoặc bị lách thì hợp đồng vẫn từ chối (xem [CASE-FLOWS.md](CASE-FLOWS.md) mục 1.2).
- Giới hạn: nhãn kênh do client tự khai, chain chỉ buộc nhãn khớp profile chứ không chứng minh người ngồi ở đâu (T23); `notaryAddress` thực tế là relayer dùng chung (T10).

**SBT (ERC-5192, token không chuyển nhượng)**
- Chứng thư công chứng gắn với **người được cấp** và không được mua bán: `transferFrom`, `approve`, `setApprovalForAll` đều revert; `_update` chỉ cho mint hoặc burn; `locked()` luôn `true`.
- Cấp phát có kiểm soát: chỉ workflow được mint; hồ sơ kín (di chúc) ghi `documentType = "SEALED"` và `citizenDid = ""` (hợp đồng, `hidden`).
- Giới hạn: SBT **không phải** văn bản công chứng điện tử theo luật (Đ64 [L] cần ký số của công chứng viên và tổ chức); "kín" chỉ ở token và trang tra cứu, người đọc chain vẫn thấy mã profile, ví, `docHash` nên suy ra được đó là di chúc (T28).

**Dấu của tổ chức, chữ ký công chứng viên, dấu thời gian (PKI)**
- Phản ánh yêu cầu "công chứng viên **và** tổ chức hành nghề cùng ký, có dấu thời gian" (R7; NĐ104 Đ49(2), Đ52(7)(8)): `submitSignature` tạo dấu tổ chức, chữ ký công chứng viên cam kết vào dấu đó, rồi dấu thời gian, và **tự kiểm cả ba** trước khi ghi chữ ký lên chain; thiếu dấu tổ chức hoặc dấu thời gian thì **backend** (`mintNotarization`) không cho cấp. Hợp đồng chỉ kiểm chữ ký công chứng viên có mặt, không kiểm dấu tổ chức hay dấu thời gian.
- Giới hạn: X.509 thật nhưng **CA và dịch vụ dấu thời gian là giả lập**, khóa nằm trong file, ký từ xa trên server; chữ ký chỉ được kiểm **ngoài chain**.

**Bằng chứng video và ảnh người ký**
- Server ghi hiện diện từ kết nối đã xác thực, tự nhận và băm chuỗi các đoạn ghi hình, đóng dấu bằng băm; `videoSessionHash` chung ghi lên chain. Ảnh lúc ký là bắt buộc cho mọi bên (R5; NĐ104 Đ46), lưu mã hóa kèm SHA-256.
- Giới hạn: không kiểm tra sống, không so khớp khuôn mặt (T8); bắt buộc video là **lựa chọn thiết kế**, luật chỉ bắt buộc ảnh, video tùy chọn (Đ46(6) NĐ104).

**Lưu trữ mã hóa, định danh nội dung (CID)**
- Mã hóa phía server (AES-256-GCM, khóa bọc), CID là băm của bản mã: cho kiểm toàn vẹn khi đọc và cho khả năng ghim lên IPFS. Giới hạn: không phải mã hóa đầu-cuối, server giải mã được; lộ khóa chủ là lộ tất cả (T12).

**Neo lô Merkle cho chứng thực nhẹ**
- Chứng thực bản sao/chữ ký có khối lượng lớn, giá trị đơn lẻ thấp; ghi từng bản ghi lên chain là phí phạm. Ghi **một gốc cho cả lô** vẫn khiến mỗi bản ghi kiểm được độc lập bằng chứng minh Merkle với gốc trên chain. Số đo gas: [EVALUATION.md](EVALUATION.md) mục 3.3 (không chạy lại ở lần viết này). Giới hạn: chỉ bản ghi đã neo mới được bảo vệ (T27).

**Sổ đăng ký profile on-chain (dữ liệu hóa quy tắc luật)**
- Quy tắc từng loại giao dịch là **dữ liệu** (`CASE_PROFILES`), không hard-code trong luồng. Thêm một case mới là thêm một profile, đăng ký với `profileHash`; profile bất biến, đổi quy tắc là phiên bản mới. Lý do: luật thay đổi (xem NĐ 280 bãi bỏ Điều 64 NĐ 104), cần chứng minh một chứng thư cũ được cấp theo bản quy tắc nào.

---

## 4. Các case chưa dựng và lý do

Nguồn lý do: [EVALUATION.md](EVALUATION.md) mục 6, [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md) mục 3.2 và 8, đối chiếu với code (không có profile nào khác trong `CASE_PROFILES`; không có API tương ứng trong `case.controller.ts`/`certification.controller.ts`).

### 4.1 Case có trong luật nhưng chưa có trong hệ thống

| Case | Căn cứ | Lý do chưa dựng | Ràng buộc kỹ thuật/nghiệp vụ còn thiếu |
|---|---|---|---|
| **C2 Thế chấp** | Đ56 [L] | Kế hoạch xếp vào "hướng mở rộng cùng khuôn profile" | Cần **vai tổ chức tín dụng** và quy tắc "thế chấp tiếp theo phải đúng tổ chức đã công chứng lần đầu" (gắn công chứng viên/tổ chức theo **tài sản**) và chuỗi thế chấp theo thời gian; hệ thống hiện chỉ biết một tổ chức giả lập |
| **C5 Gửi giữ, công bố di chúc** | Đ61 [L]; NĐ104 Đ45 | Kế hoạch ghi rõ cần **cơ chế khóa theo sự kiện** (chỉ mở sau khi xác nhận người lập đã mất) mà hệ thống chưa có; "chưa làm" | Niêm phong bản mã theo sự kiện giấy chứng tử; họp công bố, thông báo ≥ 5 ngày làm việc, giao bản gốc cho người được chỉ định; chuyển/trả khi tổ chức giải thể; **thời hạn lưu di chúc [Chưa có]** trong nguồn đã tra, `retentionYears` của profile `WILL` để 0 |
| **C7 Từ chối nhận di sản** | Đ60 [L] | Gần C6, chưa làm | Một bên; cần sổ hộ tịch giả lập; **[Suy luận]** thuộc hành vi pháp lý đơn phương nên không được trực tuyến; quy định niêm yết riêng **[Chưa có]** |
| **C8 Chế độ tài sản vợ chồng** | không có thủ tục riêng | Chưa làm | Cùng khung, thêm profile hai bên; cơ chế nhận định tự nguyện (`FREE_WILL`) đã có sẵn trong khung nhưng chưa gắn vào profile này. Nhãn `MARRIAGE_CERTIFICATE` đã bị chặn vì không phải giao dịch công chứng |
| **C9 Động sản có đăng ký** | Đ42(1)(c) [L] | Chưa làm | Cần **sổ đăng ký xe/tàu** (cùng dạng `AssetRegistryService`, chỉ khác dữ liệu) và `assetRef.kind` mới; luật không có điều riêng |
| **C10 Giao dịch doanh nghiệp/tổ chức** | Đ49(1), 50(2) [L] | Chưa làm | **Chưa có mô hình pháp nhân**: vai đại diện theo pháp luật/ủy quyền, kiểm thẩm quyền đại diện, **chữ ký mẫu đăng ký** |
| **C13 Chứng thực chữ ký người dịch** | NĐ23 Đ27–33 (sửa bởi NĐ280) | Kế hoạch ghi rõ "không làm" | Cần danh sách cộng tác viên dịch thuật Sở Tư pháp phê duyệt, **chữ ký mẫu** đăng ký trước mặt trưởng phòng/văn phòng, bằng cấp người dịch, bản dịch liên kết bản gốc (hai băm), ký từng trang bản dịch từ 2 trang trở lên; luật yêu cầu ký trước mặt hoặc đối chiếu chữ ký mẫu |
| **C15 Chứng thực giao dịch (UBND cấp xã)** | NĐ23 Đ34–40; NĐ280 Đ5(1), 36 | **Ngoài thẩm quyền công chứng viên**: Đ5(4) NĐ23 (sửa) chỉ giao công chứng viên bản sao, chữ ký, chữ ký người dịch; kế hoạch xác định ngoài phạm vi | Chủ thể là Chủ tịch UBND cấp xã; trách nhiệm pháp lý khác công chứng (người yêu cầu chịu trách nhiệm nội dung, Đ35(1)). Hệ thống làm **công chứng**, không làm chứng thực giao dịch |

### 4.2 Case đã dựng nhưng thiếu một phần so với luật

| Phần thiếu | Căn cứ | Lý do và ràng buộc |
|---|---|---|
| **Công chứng điện tử trực tuyến theo điểm cầu** | NĐ104 Đ53(2)(6)(7) | Luật mô tả trực tuyến là cầu truyền hình giữa **các công chứng viên tại các điểm cầu**, mỗi bên ký trước công chứng viên tại điểm của mình. Hệ thống chạy mô hình **một công chứng viên, người dân ở bất kỳ đâu**. Việc một bên tham gia **một mình tại nhà** có được luật cho phép không: **không thấy rõ trong văn bản (đã đọc Đ53)**, V2 và EVALUATION ghi là điểm cần hỏi chuyên gia. Kênh `E_REMOTE` của `POA` vì vậy chỉ là nhãn kỹ thuật, không khẳng định là hợp pháp |
| **Chữ ký số của người dân** (chữ ký số công cộng/chứng thư cấp qua VNeID) | NĐ104 Đ50(1)(2) | Người dân ký bằng **ví Ethereum (EIP-712)**, không phải chữ ký số theo luật; VNeID, CA không tích hợp (giả lập) |
| **Công chứng viên và tổ chức dùng chữ ký số của nhà cung cấp tin cậy Việt Nam, đăng ký tại Sở Tư pháp, có dấu thời gian** | NĐ104 Đ49(2) | Dùng CA và dịch vụ dấu thời gian tự sinh |
| **Nền tảng công chứng điện tử đủ điều kiện** | NĐ104 Đ51 | Thiếu: định danh mức 2 thật, giải pháp đối chiếu bản sao điện tử với bản chính (Đ51(1)(c)), kết nối CSDL công chứng địa phương theo thời gian thực, an toàn thông tin cấp độ 3; trang `/verify` không phải cổng tham chiếu chính thức (Đ51(2)) |
| **QR/mã tham chiếu trên văn bản** | NĐ104 Đ47(2) | Có số chứng nhận `CC-năm-số` và đường link tra cứu (ghi trong sự kiện giao bản), chưa có QR |
| **Soạn thảo, sửa dự thảo nhiều vòng** (R4) | Đ42(5), 43 [L] | Hệ thống nhận **một tệp** đã soạn sẵn |
| **Phiên dịch** (R9) | Đ49 [L]; NĐ104 Đ46(3) | Chỉ có nhân chứng (di chúc), chưa có vai phiên dịch |
| **Xung đột lợi ích của công chứng viên** (R10) | Đ9(1)(c) [L] | Chưa có kiểm tra khi phân công |
| **Địa điểm ngoại lệ ngoài trụ sở** (R8) | Đ46 [L]; NĐ104 Đ43 | Chỉ có nhãn kênh, không có địa chỉ cụ thể và lý do |
| **Lưu hồ sơ ≥ 30 / ≥ 10 năm** (R11) | Đ68(2) [L] | Chỉ ghi `retentionYears`; chain không xóa được; chưa có chính sách lưu trữ/xóa |
| **Lời chứng đủ nội dung** (R6) | Đ48 [L] | Chứng thư có thời điểm và nhận định, chưa phải văn bản lời chứng đầy đủ |
| **Chứng nhận hai đợt của ủy quyền ở hai tổ chức** | Đ57(1) [L] | `POA` làm một hồ sơ hai bên; mẫu "ký nối tiếp bất đồng bộ hai nơi" chưa có |
| **Phạm vi tỉnh/thành của công chứng bất động sản** | Đ44 [L] | Chưa ràng buộc nơi tổ chức đặt trụ sở |
| **Địa điểm và thủ tục niêm yết đầy đủ** | NĐ104 Đ44(2)(3)(4) | Chỉ có một bước xác nhận chung của UBND giả lập |
| **Sửa lỗi kỹ thuật và thu hồi theo tòa trên giao diện** | Đ52, 54 [L] | Chỉ có API |
| **Đối chiếu bản chính khi chứng thực bản sao** | NĐ23 Đ20 (không bị NĐ280 sửa) | Chỉ có cờ do công chứng viên khai, hệ thống không kiểm được |

### 4.3 Các giới hạn chung khiến chưa thể đưa các case này vào thực tế
- Mọi nguồn dữ liệu ngoài (VNeID, sổ tài sản, sổ di sản, UBND, CSDL dân cư, CA) là **giả lập**.
- Một số điểm luật chưa xác nhận được, đang chờ chuyên gia: phân chia/khai nhận di sản có công chứng trực tuyến được không; một bên trực tuyến một mình tại nhà; chứng thực di chúc trực tuyến có được không; phần nào của NĐ104 "hết hiệu lực một phần" ([NOTARIZATION-CASES-V2.md](NOTARIZATION-CASES-V2.md) mục 7).
- Danh mục giao dịch bắt buộc công chứng **nằm ngoài Luật Công chứng** (Bộ Tư pháp đăng theo Đ3(2) [L]) và chưa được tra (**[Chưa có]**), nên chưa thể nói case nào "bắt buộc" so với "tùy chọn".
- Chưa phỏng vấn công chứng viên để kiểm tra các bước thực tế.
