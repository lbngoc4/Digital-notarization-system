# Đánh giá hệ thống (GĐ 7)

Tài liệu này là phần số liệu và phân tích cho chương đánh giá. Mọi con số dưới đây **đo thật** bằng lệnh ghi kèm, trừ chỗ ghi "chưa đo". Phần "thật/giả lập" của từng thành phần vẫn nằm ở [THESIS-NOTES.md](THESIS-NOTES.md) mục 2; mối đe dọa T1–T19 ở mục 3 của file đó, T20–T30 ở mục 4 dưới đây.

## 1. Phạm vi đã làm

Năm case chính của [kế hoạch](IMPLEMENTATION-PLAN.md) cộng vòng đời:

| Case | Mẫu quy trình mà nó thể hiện | GĐ |
|---|---|---|
| Ủy quyền (POA) | hai bên, ký nối tiếp | 1 |
| Mua bán bất động sản | nhiều bên, khóa theo tài sản, tra cứu sổ, ký từng trang | 3 |
| Di chúc | chặn kênh trực tuyến trên chain, nhân chứng tùy chọn, hồ sơ kín, lời xác nhận của công chứng viên | 4 |
| Phân chia di sản | niêm yết 15 ngày, khiếu nại, danh sách người thừa kế | 5 |
| Chứng thực bản sao, chữ ký | quy trình nhẹ, neo lô bằng cây Merkle | 6 |
| Sửa, hủy, sửa lỗi kỹ thuật, bản sao, thu hồi theo tòa | vòng đời | 6 |

## 2. Kiểm thử

| Tầng | Số lượng | Lệnh |
|---|---|---|
| Contract (Hardhat, proof Groth16 thật) | 60 test | `npm test --workspace=packages/smart-contracts` |
| Backend (jest) | 240 test, 13 bộ | `npm test --workspace=packages/backend` |
| Đầu-cuối (chain, issuer, backend thật, proof thật) | 6 kịch bản: `e2e-flow`, `e2e-cases`, `e2e-sale`, `e2e-will`, `e2e-lifecycle`, `e2e-inheritance` | `npm run test:e2e --workspace=packages/backend` |
| Frontend | chỉ kiểm kiểu và `next build`; **chưa có test trình duyệt** | |

Kịch bản đầu-cuối chứa cả trường hợp **âm** (bị từ chối) lẫn **dương**: kênh từ xa cho di chúc bị chain từ chối, ký trước khi hết niêm yết bị chặn, khiếu nại giữ hồ sơ, tài sản đang bị ngăn chặn, hủy thiếu một người đã ký, chứng thực chữ ký cho hợp đồng. Số kiểm tra từng kịch bản: mục 2.1.

### 2.1 Số kiểm tra của từng kịch bản đầu-cuối

Lần chạy ngày 2026-12-07, tất cả đều qua, 268 kiểm tra:

| Kịch bản | Số kiểm tra |
|---|---|
| `e2e-flow` (luồng một bên ban đầu) | 68 |
| `e2e-cases` (đa bên, ủy quyền) | 73 |
| `e2e-sale` (mua bán) | 31 |
| `e2e-will` (di chúc) | 30 |
| `e2e-lifecycle` (sửa, hủy, bản sao, chứng thực nhẹ) | 35 |
| `e2e-inheritance` (phân chia di sản) | 31 |

Thứ tự chạy có ràng buộc: `e2e-inheritance` phải chạy cuối vì nó đẩy đồng hồ chain tới 15 ngày; video của các case sau đó sẽ bị coi là quá cũ.

## 3. Gas

Đo bằng `npm run gas:cases --workspace=packages/smart-contracts` (Hardhat, tối ưu `runs=200`, `viaIR`), mỗi bên một proof Groth16 thật. Đơn vị: gas. "Joins" là tổng các lần `joinCase` của những bên sau bên mở hồ sơ.

### 3.1 Theo loại case

| | open | joins | video | signatures | seal | mint | **tổng** | revoke |
|---|---|---|---|---|---|---|---|---|
| Một bên (profile một bên, có chữ ký bên) | 768.447 | 0 | 151.659 | 66.972 | 137.216 | 479.174 | **1.603.468** | 81.934 |
| Ủy quyền, 2 bên | 843.598 | 382.036 | 151.659 | 134.050 | 137.216 | 487.440 | **2.135.999** | 81.934 |
| Mua bán BĐS, 2 bên + khóa tài sản | 888.432 | 382.036 | 151.659 | 133.956 | 137.216 | 487.440 | **2.180.739** | 82.296 |
| Di chúc, một mình (hồ sơ kín) | 771.417 | 0 | 151.659 | 67.025 | 137.216 | 456.297 | **1.583.614** | 81.934 |
| Di chúc + 2 nhân chứng | 913.779 | 764.084 | 151.659 | 201.099 | 137.216 | 473.156 | **2.640.993** | 81.934 |
| Phân chia di sản, 3 người thừa kế, niêm yết 15 ngày | 956.285 | 764.084 | 151.659 | 200.928 | 137.216 | 544.943 | **2.755.115** | 81.934 |

### 3.2 Theo số bên (ký song song, không niêm yết)

| số bên | open | joins | video | signatures | seal | mint | **tổng** |
|---|---|---|---|---|---|---|---|
| 1 | 768.447 | 0 | 151.659 | 66.972 | 137.216 | 479.174 | **1.603.468** |
| 2 | 838.061 | 382.036 | 151.659 | 133.956 | 137.216 | 487.428 | **2.130.356** |
| 3 | 907.675 | 764.084 | 151.659 | 200.928 | 137.216 | 496.021 | **2.657.583** |
| 4 | 977.289 | 1.146.144 | 151.659 | 267.924 | 137.216 | 503.876 | **3.184.108** |
| 6 | 1.116.517 | 1.910.240 | 151.659 | 401.868 | 137.216 | 520.664 | **4.238.164** |
| 8 | 1.255.733 | 2.674.300 | 151.659 | 535.848 | 137.216 | 536.689 | **5.291.445** |

**Nhận xét.**
- Chi phí tăng **tuyến tính** theo số bên, mỗi bên thêm khoảng **527.000 gas**. Phần lớn (khoảng 382.000) là `joinCase`, tức là kiểm proof Groth16 trên chain; một chữ ký bên chỉ khoảng 67.000.
- Video, seal, revoke không phụ thuộc số bên. Mint tăng nhẹ (khoảng 8.000 mỗi bên) vì tính gốc danh sách bên.
- So với luồng một bên ban đầu (bốn bước, 1.311.430 gas theo THESIS-NOTES mục 4), cùng bốn bước qua khung profile tốn 1.536.496 gas, nhiều hơn khoảng 225.000: bước mở hồ sơ đắt hơn khoảng 270.000 (ghi danh sách bên, profile, khóa tài sản), mint rẻ hơn khoảng 50.000. Thêm chữ ký bên (67.000) thành 1.603.468. Chưa tách chi tiết hơn nữa.
- Hạn mức kích thước: hợp đồng `NotarizationWorkflow` là 24.412 byte trên giới hạn 24.576, còn khoảng 164 byte. **Không còn chỗ thêm tính năng** mà không tách hợp đồng.
- Chưa quy ra tiền: phụ thuộc mạng và giá gas. Chưa so với thiết kế khác (ví dụ chỉ ghi băm, hoặc kiểm proof ở backend).

### 3.3 Neo lô chứng thực nhẹ

| kích thước lô | gas một giao dịch neo | gas mỗi chứng thực |
|---|---|---|
| 1 | 115.220 | 115.220 |
| 10 | 98.120 | 9.812 |
| 100 | 98.120 | 981 |
| 1000 | 98.132 | 98 |

Chi phí neo gần như cố định theo lô, nên cây Merkle làm chi phí mỗi chứng thực giảm tỷ lệ nghịch theo kích thước lô (lô một phần tử đắt hơn vì lần ghi đầu của vùng lưu trữ). Đổi lại, một chứng thực **chưa được neo** chưa có bảo vệ gì từ chain, và việc neo hiện là thao tác tay.

## 4. Hiệu năng dựng proof

Đo trên Node (CPU Intel Core i5-13500H, 16 luồng), 6 lần liên tiếp, snarkjs: lần đầu 951 ms, các lần sau **536–588 ms**.

Tệp mà trình duyệt phải tải để dựng proof: `circuit.wasm` 3,0 MB và `circuit_final.zkey` 5,2 MB (tổng khoảng 8,3 MB). Circuit có khoảng 8,3 nghìn ràng buộc phi tuyến.

**Chưa đo:** thời gian trong trình duyệt, trên điện thoại, và độ trễ đầu-cuối theo người dùng. Con số trên **không** dùng để nói về trải nghiệm người dân; thiết bị yếu có thể chậm hơn nhiều lần. Muốn kết luận cần đo trong trình duyệt thật.

## 5. Mô hình đe dọa bổ sung (T20–T30)

Cùng cách đọc như bảng T1–T19: "Bằng chứng" là test đã chạy; "Rủi ro còn lại" là điều **không** được chặn.

| # | Mối đe dọa | Biện pháp đã cài | Bằng chứng | Rủi ro còn lại |
|---|---|---|---|---|
| T20 | Một bên bị ép hoặc không đủ năng lực | Công chứng viên phải ghi hai nhận định (năng lực, tự nguyện); "không" thì từ chối hồ sơ kèm lý do; không niêm phong được nếu thiếu hai nhận định đạt | test "notary statements", "a 'no' refuses the case" | Nhận định là **bản ghi trong cơ sở dữ liệu**, không lên chain, không kiểm chứng được. Hệ thống không phát hiện được cưỡng ép; chỉ buộc công chứng viên phải ghi. Khi bên bị ép là chính người đứng trước camera, không có biện pháp kỹ thuật nào ở đây |
| T21 | Bỏ sót người thừa kế | Hồ sơ chứng tử tra sổ di sản; người thừa kế ghi trong sổ phải có mặt trong danh sách bên, thiếu thì chặn niêm phong; người ngoài sổ bị từ chối; niêm yết 15 ngày cho phép khiếu nại | test "inheritance", "a co-owner left out of the sellers blocks the seal" | Sổ di sản và quan hệ thân nhân là **giả lập**. Người thừa kế mà sổ không biết thì chỉ còn khiếu nại trong thời gian niêm yết. Việc giữ hồ sơ khi có khiếu nại chỉ ở backend, hợp đồng không biết có khiếu nại |
| T22 | Giả xác nhận niêm yết của UBND | Chỉ bên có khóa `x-commune-key` xác nhận; xác nhận hai lần bị từ chối; **hạn niêm yết do hợp đồng tính** từ profile, không do backend | test "the commune key is needed", "a notice period" (contract) | Một khóa dùng chung, mặc định `commune-demo` khi dev; UBND là giả lập, không có ký số. Xác nhận và khiếu nại nằm trong DB |
| T23 | Lách kênh bị cấm (đổi `channel` sau khi mở, hoặc mở bằng kênh cấm) | Kênh được kiểm **trên chain** lúc mở hồ sơ và không có hàm đổi; backend từ chối trước khi gọi chain | test "the channel is checked on-chain against the profile"; E2E di chúc | Kênh do client **tự khai**. Hệ thống không biết người ngồi ở nhà hay ở văn phòng. Chain chỉ buộc nhãn khớp profile, không chứng minh sự thật vật lý |
| T24 | Hủy hoặc sửa đơn phương một giao dịch đã công chứng | Sửa/hủy là hồ sơ **mới** liên kết với bản gốc, cần mọi người đã ký bản gốc (di chúc chỉ cần người lập); hủy được cấp thì bản gốc bị thu hồi | test "an amendment is a new case that needs everyone who signed", "a cancelling case ... ends the original" | Chặn một bên cho **mọi loại**, kể cả ủy quyền, mà ngoài đời bên ủy quyền có thể đơn phương hủy; chưa đối chiếu văn bản luật. Thu hồi trên chain cần relayer có quyền admin, nếu không chỉ backend đánh dấu hủy và chain vẫn coi là còn hiệu lực |
| T25 | Hai công chứng chồng chéo trên cùng một tài sản | Khóa theo khóa tài sản trên chain; khóa nhả khi thu hồi; tài sản bị ngăn chặn hoặc chủ sở hữu không khớp thì bị từ chối; hỏi lại sổ trước khi niêm phong | test "one asset, one active notarization", "a second case about the same asset is refused whatever its document", "a restraint that arrived meanwhile blocks the notary" | Khóa là băm của mã tài sản đã chuẩn hóa: cùng tài sản mô tả khác đi thì khác khóa. Sổ tài sản là giả lập |
| T26 | Dùng chứng thực chữ ký để hợp thức hóa một giao dịch | Chặn các loại giấy `CONTRACT`, `TRANSACTION`, `WILL`, `POWER_OF_ATTORNEY`, `PROPERTY_TRANSFER`; chứng thực chữ ký bắt buộc có mặt | test "a signature is certified only in presence" | **Loại giấy do công chứng viên khai.** Hệ thống không đọc nội dung nên không biết "đơn" có thật là đơn không |
| T27 | Sửa bản ghi chứng thực nhẹ sau khi cấp | Mỗi bản ghi là một lá của cây Merkle; gốc neo trên chain; kiểm tra công khai đối chiếu chứng minh với gốc đọc từ chain | test "a changed record no longer matches its leaf, and a wrong root fails the proof" | Chỉ bản ghi **đã neo** được bảo vệ; neo là thao tác tay. Chỉ lưu băm, không có tệp. Chữ ký trong bản ghi là lời xác nhận của công chứng viên, không phải chữ ký ví của người ký |
| T28 | Lộ sự tồn tại và nội dung di chúc | Hồ sơ kín: token không ghi loại tài liệu và DID; trang xác minh công khai không hiện loại, người, tài liệu, danh sách bên; công chứng viên không được cấp bản sao cho người ngoài | test "a sealed profile puts neither the type nor the DID on the token", "the public verification of a sealed record shows no type..." | "Kín" chỉ ở **token và trang xác minh**. Trên chain vẫn thấy mã profile, ví các bên và băm tài liệu; người quan sát chain suy ra được đây là một di chúc |
| T29 | Một người chiếm hai ghế (ví dụ hai người thừa kế là cùng một người) | Cùng một cam kết danh tính không được ngồi hai ghế | test "the same identity commitment cannot take two seats" | Cam kết gồm một **bí mật do người dùng chọn**. Cùng một người dùng hai bí mật khác nhau có hai cam kết khác nhau và qua được. Đây là hạn chế đã biết; sửa cần cam kết ổn định theo danh tính (nullifier suy ra từ dữ liệu của issuer) và thay đổi circuit |
| T30 | Chỉnh đồng hồ để rút ngắn niêm yết | Hạn do hợp đồng tính từ thời gian khối; backend dùng thời gian của chain, không dùng đồng hồ máy | test niêm yết (contract và backend) | Trên Hardhat đồng hồ chỉnh tùy ý (test dùng chính việc này). Trên mạng thật người tạo khối chỉ lệch được vài giây, nhưng hệ thống chưa chạy trên mạng thật |

Đây không phải danh sách đầy đủ. Mối đe dọa T13 (backend bị chiếm) **vẫn là rủi ro lớn nhất** và không thay đổi: các bước mới đều đi qua cùng relayer và cùng cơ sở dữ liệu.

## 6. Đối chiếu với các case khảo sát

Danh mục C1–C15 lấy từ [NOTARIZATION-CASES-V2.md](NOTARIZATION-CASES-V2.md).

| Case | Trạng thái | Ghi chú |
|---|---|---|
| C1 mua bán, tặng cho, chuyển nhượng BĐS | **Đã làm** (`REAL_ESTATE_SALE`) | Chưa có thế chấp, chưa tặng cho/chuyển nhượng riêng (cùng khung, khác profile) |
| C2 thế chấp | Chưa, **thiết kế được** bằng profile | Cần vai tổ chức tín dụng và kiểm tra "đúng tổ chức lần đầu" |
| C3 ủy quyền | **Đã làm** (`POWER_OF_ATTORNEY`) | Ký nối tiếp bên ủy quyền trước |
| C4 di chúc | **Đã làm** (`WILL`) | Kênh từ xa bị chặn; hồ sơ kín có giới hạn T28 |
| C5 gửi giữ, công bố di chúc | **Chưa** | Cần khóa theo sự kiện (giấy chứng tử); chưa có |
| C6 phân chia di sản | **Đã làm** (`INHERITANCE_DIVISION`) | Mô hình trực tuyến cho case này chưa xác nhận được với luật |
| C7 từ chối nhận di sản | Chưa | Gần với C6, một bên, cần sổ hộ tịch |
| C8 tài sản vợ chồng | Chưa | Cùng khung, cần nhận định tự nguyện (đã có cơ chế) |
| C9 động sản có đăng ký | Chưa | Cần sổ đăng ký xe (giống sổ tài sản) |
| C10 giao dịch doanh nghiệp | Chưa | Cần vai pháp nhân và thẩm quyền đại diện: chưa có mô hình |
| C11 chứng thực bản sao | **Đã làm** (`SAO-`) | Chỉ băm; xác nhận đã thấy bản chính do công chứng viên khai |
| C12 chứng thực chữ ký | **Đã làm** (`CTCK-`) | Chặn cho giao dịch (T26) |
| C13 chữ ký người dịch | Chưa | Cần danh sách người dịch của Sở Tư pháp |
| C14 vòng đời | **Đã làm** | Sửa, hủy, sửa lỗi, bản sao, thu hồi theo tòa; giới hạn ở T24 |
| C15 chứng thực giao dịch ở UBND | Ngoài phạm vi, theo kế hoạch | |

Tức là 7 trên 15 case đã làm, 5 chưa làm nhưng chỉ khác profile hoặc sổ tra cứu, và 3 cần thành phần mới (C5 khóa theo sự kiện, C10 pháp nhân, C13 danh sách người dịch).

### 6.1 Quy tắc chung R1–R13

| Quy tắc | Trạng thái |
|---|---|
| R1 người dân không phải nộp giấy tờ tra được từ CSDL | ZKP + VC chứng minh đủ tuổi gắn với DID; sổ tài sản và di sản giả lập |
| R2 từ chối có lý do | **Có**: trạng thái từ chối, lý do bắt buộc |
| R3 xác minh khi nghi ngờ, từ chối nếu không làm rõ | **Một phần**: hai nhận định bắt buộc; không có bước xác minh có thời gian riêng |
| R4 soạn thảo, sửa dự thảo nhiều vòng | **Chưa** (hệ thống nhận một tệp) |
| R5 ký từng trang, chụp ảnh người ký | **Có** (băm từng trang, ký trên danh sách; ảnh người ký) |
| R6 lời chứng đủ nội dung | **Một phần**: chứng nhận có thời điểm, nhận định; không phải văn bản lời chứng đầy đủ |
| R7 công chứng viên và tổ chức cùng ký | **Có** (CA giả lập), kèm dấu thời gian giả lập |
| R8 địa điểm ngoại lệ | **Chưa** (chỉ có nhãn kênh) |
| R9 nhân chứng, phiên dịch | Nhân chứng **có** (di chúc); phiên dịch **chưa** |
| R10 xung đột lợi ích của công chứng viên | **Chưa** |
| R11 lưu trữ 30/10 năm | **Chưa** (chỉ ghi chính sách; chain không xóa được) |
| R12 bản sao có điều kiện | **Có** (đồng ý của bên, lý do của công chứng viên, di chúc không cấp cho người ngoài) |
| R13 sửa/hủy cần mọi người đã ký | **Có** (với ngoại lệ di chúc) |

## 7. Điều chưa làm hoặc chưa đo (tổng hợp)

- Test trình duyệt tự động và thử thủ công toàn bộ giao diện mới; đo thời gian dựng proof trong trình duyệt và trên điện thoại.
- Kiểm tải; chạy trên mạng thật; kiểm toán hợp đồng (hợp đồng chính hết chỗ: còn khoảng 164 byte).
- Phỏng vấn công chứng viên (kế hoạch mục 7, quyết định 6): hai điểm luật chưa rõ còn mở, đó là phân chia di sản trực tuyến có được không, và một bên tham gia một mình tại nhà có được không.
- Ngoài ra toàn bộ những điều ghi "giả lập" ở T20–T30 và ở bảng thật/giả lập trong THESIS-NOTES.

## 8. Câu hỏi hội đồng có thể hỏi, thêm cho GĐ 1–6

1. **"Vì sao di chúc không cho dùng trực tuyến?"** Điều 48 NĐ 104/2025 như đã đọc ở V2: trực tuyến trừ di chúc và hành vi pháp lý đơn phương. Hệ thống buộc điều này **trên chain** (kênh kiểm lúc mở hồ sơ), nhưng kênh do client tự khai nên đây là ràng buộc nhãn, không phải chứng cứ về nơi người ký ngồi.
2. **"Hồ sơ kín có thật sự kín không?"** Với người dùng trang xác minh và người đọc token: có. Với người đọc chain: không hoàn toàn (T28).
3. **"Nếu công chứng viên nói dối khi ghi nhận định tự nguyện?"** Hệ thống không phát hiện được; nó chỉ buộc nhận định phải có và gắn vào hồ sơ để truy trách nhiệm (T20).
4. **"Chi phí cho một giao dịch nhiều bên?"** Gần tuyến tính, khoảng 527.000 gas mỗi bên thêm vào; 8 bên khoảng 5,3 triệu gas (mục 3).
5. **"Vì sao không ghi chứng thực nhẹ lên chain từng cái?"** Neo lô bằng Merkle làm chi phí mỗi chứng thực xuống dưới 1.000 gas ở lô 100 (mục 3.3); đổi lại phải chấp nhận khoảng chưa neo (T27).
6. **"Hạn chế lớn nhất còn lại là gì?"** Backend vẫn là điểm tin cậy tập trung (T13); và nhiều thành phần bên ngoài là giả lập (UBND, sổ tài sản, sổ di sản, CA, VNeID).
