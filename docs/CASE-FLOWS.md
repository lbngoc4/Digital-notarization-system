# Quy trình từng case (để nắm cách hệ thống vận hành)

Tài liệu này **giải thích** quy trình: ai làm gì, ở bước nào hệ thống kiểm tra gì, kết quả ghi ở đâu. Muốn bấm thử từng bước trên giao diện thì dùng [TEST-SCENARIOS.md](TEST-SCENARIOS.md).

Ký hiệu: **[chain]** = kiểm hoặc ghi trên hợp đồng thông minh (không ai sửa được, kể cả backend). **[backend]** = kiểm ở máy chủ và lưu trong cơ sở dữ liệu. **★** = điểm riêng của case, khác khung chung.

---

## 1. Khung chung của mọi hồ sơ nhiều bên

Bốn case có người dân tham gia (ủy quyền, mua bán, di chúc, phân chia di sản) đều chạy trên **cùng một khung**. Case khác nhau ở **profile** (bộ quy tắc): có những vai nào, ký nối tiếp hay song song, kênh nào được phép, có chờ niêm yết không, có tra sổ tài sản không.

### 1.1 Các trạng thái

```
        mở hồ sơ              niêm phong video            công chứng viên ký          cấp chứng thư
 (không có) ───▶ INITIATED ───────────────▶ VIDEO_VERIFIED ───────────────▶ SIGNED_CA ───────────▶ NOTARIZED_MINTED
                    │                            │                              │
                    └────────── công chứng viên TỪ CHỐI (kèm lý do), bất cứ lúc nào trước khi cấp ──────────┘
                                                                           (hồ sơ dừng, khóa tài liệu/tài sản được nhả)
```

Sau khi cấp, hồ sơ chỉ còn kết thúc theo hai cách: **hết hạn** (nếu có hạn) hoặc **bị thu hồi** (hủy, tòa tuyên). Xem mục 8.

### 1.2 Tám bước

| # | Bước | Ai làm | Hệ thống kiểm tra gì | Ghi ở đâu |
|---|---|---|---|---|
| 1 | **Mở hồ sơ** | Bên đầu tiên (người mở) | Profile có thật; danh sách bên đúng vai và số lượng; kênh được phép; hạn hiệu lực hợp lệ. Người mở ký thách thức bằng ví, đưa VC (giấy xác thực danh tính) và **bằng chứng tuổi ≥ 18 (ZKP)**. Tài liệu chưa từng công chứng. | **[chain]** kiểm lại kênh, bằng chứng ZKP, khóa tài liệu và tài sản, hạn; ghi danh sách bên và băm của profile. **[backend]** lưu hồ sơ, tạo phòng video riêng cho từng bên |
| 2 | **Bên khác vào chỗ ngồi** | Từng bên được mời | Ví phải nằm trong danh sách mời; bằng chứng tuổi riêng của người đó; **một người không ngồi hai ghế** | **[chain]** kiểm ZKP của người đó |
| 3 | **Gặp từng bên, niêm phong video** | Công chứng viên | Mọi bên đã vào ghế; mỗi bên có một phiên video **đủ thời lượng tối thiểu** và đủ cả hai phía | **[backend]** băm từng phiên; **[chain]** ghi **một băm chung** của tất cả các phiên |
| 4 | **Tài liệu được lưu** | Bất kỳ bên nào hoặc công chứng viên | Đúng tệp đã mở hồ sơ (so băm); với giao dịch ký từng trang, tách PDF thành băm từng trang | **[backend]** mã hóa và lưu |
| 5 | **Các bên ký** | Từng bên | Phải sau bước 3. Mỗi bên **chụp ảnh lúc ký** (bắt buộc). Chữ ký EIP-712 của đúng ví đã ngồi, trên đúng tài liệu, đúng bên, đúng profile. Ký nối tiếp thì đúng thứ tự. Ký từng trang thì ký thêm danh sách trang | **[chain]** kiểm chữ ký, thứ tự, mỗi bên ký một lần |
| 6 | **Công chứng viên ký** | Công chứng viên | Mọi bên đã ký; tài liệu đã lưu. Tạo **dấu của tổ chức**, **chữ ký của công chứng viên** (cam kết vào dấu đó) và **dấu thời gian**, tự kiểm cả ba | **[chain]** ghi chữ ký của công chứng viên, kiểm vai công chứng viên và (nếu có) hạn niêm yết. **[backend]** giữ dấu và dấu thời gian |
| 7 | **Cấp chứng thư** | Công chứng viên | Phải có cả chữ ký công chứng viên, dấu tổ chức, dấu thời gian | **[chain]** hợp đồng **tự tính** gốc danh sách bên (`partiesRoot`) rồi **phát hành SBT** (token không chuyển nhượng). **[backend]** cấp số `CC-năm-số`, đối chiếu gốc bên với bản đã ký |
| 8 | **Giao và tra cứu** | Hệ thống | Mỗi bên nhận bản điện tử (giả lập, ghi thành sự kiện). Ai cũng tra được bằng số chứng nhận hoặc băm tài liệu ở `/verify` | **[chain]** đọc hiệu lực thật tại thời điểm tra |

Ba điều đáng nhớ:
- **Chain là thẩm quyền cuối cùng.** Backend kiểm trước để báo lỗi dễ hiểu, nhưng nếu backend sai hoặc bị lách, hợp đồng vẫn từ chối (kênh bị cấm, ký sai thứ tự, tài sản đã bị khóa, ký chưa hết niêm yết…).
- **Những gì chỉ nằm ở backend** (nên ít tin hơn): nhận định của công chứng viên (năng lực, tự nguyện), xác nhận niêm yết và khiếu nại, kết quả tra sổ tài sản.
- **Chứng thư công khai chỉ hiện những gì cần**: không hiện tuổi, CCCD, ví thì rút gọn. Riêng di chúc còn ẩn cả loại giao dịch (xem mục 4).

### 1.3 Bên nào làm gì, nhìn từ người dùng

```
Người mở (bên 1)          Các bên khác              Công chứng viên
────────────────          ───────────              ───────────────
1. Chọn loại, tải tệp,
   mời các bên, ký, mở ──▶ nhận đường dẫn mời
                          2. vào ghế (proof riêng)
                                                    3. mở phòng từng bên, gặp, niêm phong
4. xem / tải tài liệu ◀───────────────────────────── (tài liệu đã lưu)
5. ảnh + ký ví            5. ảnh + ký ví
                                                    6. ký + dấu + thời gian
                                                    7. cấp chứng thư
8. nhận bản điện tử       8. nhận bản điện tử       (mọi người tra cứu được)
```

---

## 2. Ủy quyền (profile `POA`)

**Mục đích.** Một người (bên ủy quyền) giao cho người khác (bên được ủy quyền) quyền thay mình thực hiện việc. Căn cứ: Điều 57 Luật Công chứng 2024.

**Cấu hình.**

| | |
|---|---|
| Vai | `PRINCIPAL` (bên ủy quyền) 1 người; `AGENT` (bên được ủy quyền) 1 người |
| Ký | **Nối tiếp**: bên ủy quyền trước, bên được ủy quyền sau |
| Kênh | Tại văn phòng, điện tử trực tiếp, **từ xa (video)** |
| Hạn | Chọn: không hạn, 30 ngày, 1 năm, 5 năm |
| Thêm | Không niêm yết, không tra sổ |

**Luồng (khung chung, ★ là điểm riêng).**

1. An (bên ủy quyền) mở hồ sơ, mời ví của Binh làm bên được ủy quyền. ★ Chọn hạn hiệu lực.
2. Binh vào ghế bằng bằng chứng tuổi của mình.
3. Công chứng viên gặp An và Binh **mỗi người một phòng**, niêm phong.
4. Tài liệu lưu.
5. ★ **An ký trước**, rồi Binh mới ký được. Cả hai chụp ảnh lúc ký. Nếu Binh ký trước, **chain từ chối** (sai thứ tự).
6. Công chứng viên ký sau khi **cả hai** đã ký.
7. Cấp chứng thư. Nếu có hạn, chứng thư **tự hết hiệu lực** khi tới hạn (chain tính).
8. Tra cứu hiện hợp lệ và ngày hết hạn.

**Vì sao ủy quyền là case "mẫu" của khung chung:** nó cho thấy hai bên, hai ví, hai bằng chứng tuổi, chữ ký có thứ tự, hạn hiệu lực. Các case khác thêm quy tắc lên trên.

**Sau khi cấp:** sửa, hủy, bản sao (mục 8). Hủy cần **cả hai bên** ký lại.

---

## 3. Mua bán bất động sản (profile `REAL_ESTATE_SALE`)

**Mục đích.** Chuyển nhượng nhà đất giữa bên bán và bên mua. Căn cứ: Điều 42, 44, 66 Luật Công chứng 2024.

**Cấu hình.**

| | |
|---|---|
| Vai | `SELLER` (bên bán) 1–2 người, `BUYER` (bên mua) 1–2 người |
| Ký | **Song song** (thứ tự nào cũng được) |
| Kênh | Tại văn phòng hoặc điện tử trực tiếp. **Không cho từ xa** |
| Thêm | ★ **Số thửa** (tài sản), ★ **tra sổ tài sản**, ★ **ký từng trang** |

**Luồng.**

1. An (bên bán) mở hồ sơ, nhập ★ **số thửa** (ví dụ `BD100001`), mời Binh làm bên mua, tải tài liệu là **PDF**.
   - ★ **[backend] tra sổ tài sản (giả lập):** thửa phải có trong sổ; không bị ngăn chặn hay thế chấp; người bán phải là **chủ sở hữu ghi trong sổ**.
   - ★ **[chain] khóa tài sản:** hợp đồng khóa tài sản theo mã băm của số thửa; **hồ sơ thứ hai về cùng tài sản bị từ chối** dù tài liệu khác, cho tới khi hồ sơ đầu kết thúc.
2. Binh vào ghế. ★ Nếu có thêm bên bán (đồng sở hữu), người đó vào ghế cũng bị kiểm là chủ sở hữu.
3. Công chứng viên gặp từng bên, niêm phong.
4. Tài liệu lưu. ★ PDF được **tách thành từng trang, băm từng trang**.
5. Mỗi bên chụp ảnh, **tick đã đọc từng trang**, rồi ký **hai lần**: ký tài liệu và ký danh sách băm các trang.
6. ★ Trước khi ký, công chứng viên bị **tra sổ lần nữa**: nếu trong lúc chờ có lệnh ngăn chặn mới, hoặc **còn đồng sở hữu bị bỏ sót** (sổ ghi An và Binh cùng đứng tên mà chỉ có An ở bên bán), việc ký bị chặn.
7. Cấp chứng thư. Tài sản **vẫn bị khóa** trong suốt thời gian chứng thư còn hiệu lực.
8. Tra cứu hiện số thửa và kết quả tra sổ.

**Khi hồ sơ bị từ chối hoặc hủy:** khóa tài sản được nhả (chain thu hồi yêu cầu), cho phép mở hồ sơ mới.

---

## 4. Di chúc (profile `WILL`)

**Mục đích.** Người lập di chúc để lại tài sản cho người khác sau khi chết. Căn cứ: Điều 58 Luật Công chứng, Điều 48(2) NĐ 104/2025 (**không công chứng điện tử trực tuyến di chúc**).

**Cấu hình.**

| | |
|---|---|
| Vai | `TESTATOR` (người lập di chúc) 1 người; `WITNESS` (người làm chứng) 0–2 người, **tùy chọn** |
| Ký | Nối tiếp |
| Kênh | Tại văn phòng hoặc điện tử trực tiếp. ★ **Từ xa bị chặn trên chain** |
| Thêm | ★ **hồ sơ kín**, ★ **hai nhận định của công chứng viên**, ★ **di chúc khẩn cấp 90 ngày** |

**Luồng.**

1. Người lập di chúc mở hồ sơ. ★ **Chọn kênh**: từ xa không có trong danh sách; nếu cố gửi, **backend trả lỗi, và nếu vượt qua được backend thì chain cũng từ chối**.
   - Tùy chọn ★ **cần người làm chứng** (khi người lập không đọc hoặc không ký được): phải mời ít nhất một người làm chứng.
   - Tùy chọn ★ **khẩn cấp**: chứng thư chỉ có hiệu lực **90 ngày**.
2. Nếu có, người làm chứng vào ghế.
3. Công chứng viên gặp từng người, niêm phong.
4. Tài liệu lưu.
5. Người lập (và người làm chứng) chụp ảnh, ký. Người làm chứng ký sau người lập.
6. ★ **Trước khi ký**, công chứng viên phải ghi **hai nhận định**: *người lập có đủ năng lực hành vi* và *tự nguyện, không bị ép*.
   - Bấm **Confirm** cả hai thì mới ký được.
   - Bấm **Not satisfied…** (kèm lý do) thì **hồ sơ bị từ chối** và dừng.
7. Công chứng viên ký, rồi cấp.
8. ★ **Hồ sơ kín:** SBT trên chain ghi loại là `SEALED` và **không ghi DID**; trang tra cứu công khai **không hiện** loại giao dịch, người lập, tài liệu, danh sách bên. Công chứng viên cũng **không được cấp bản sao cho người ngoài**.

**Sau khi cấp:** người lập có thể sửa hoặc hủy **một mình**, không cần người làm chứng (mục 8).

**Giới hạn cần nói thật:** "kín" chỉ áp cho token và trang tra cứu. Trên chain vẫn thấy mã profile, ví và băm tài liệu, nên người đọc chain suy ra được đây là một di chúc.

---

## 5. Phân chia di sản (profile `INHERITANCE_DIVISION`)

**Mục đích.** Những người thừa kế cùng thỏa thuận chia di sản của người đã mất. Căn cứ: Điều 59 Luật Công chứng, Điều 44 NĐ 104/2025 (niêm yết).

**Cấu hình.**

| | |
|---|---|
| Vai | `HEIR` (người thừa kế) **2–8 người** |
| Ký | Song song, từng trang |
| Kênh | Tại văn phòng hoặc điện tử trực tiếp |
| Thêm | ★ **số giấy chứng tử**, ★ **tra sổ di sản (người thừa kế)**, ★ **niêm yết 15 ngày**, ★ **khiếu nại** |

**Luồng.**

1. Một người thừa kế mở hồ sơ, nhập ★ **số giấy chứng tử** (ví dụ `CT100001`), mời các người thừa kế còn lại.
   - ★ **[backend] tra sổ di sản (giả lập):** chứng tử phải có thật; di sản không đang tranh chấp; mỗi người thừa kế (lúc mở và lúc vào ghế) phải **có tên trong sổ**; sổ ghi bao nhiêu người thì **phải có đủ** (bỏ sót thì không niêm phong được).
   - ★ **[chain] hợp đồng ghi mốc kết thúc niêm yết** = lúc mở hồ sơ + 15 ngày (lấy từ profile, backend không đổi được).
2. Các người thừa kế vào ghế.
3. Công chứng viên gặp từng người, niêm phong video.
4. ★ **Niêm yết.** Hồ sơ ở **thời gian chờ**:
   - **UBND (giả lập)** xác nhận đã niêm yết bằng khóa của UBND (`x-commune-key`), mỗi hồ sơ **một lần**, ở trang công khai `/notice/<id>`.
   - **Bất kỳ ai** (không cần đăng nhập) có thể **gửi khiếu nại** ở cùng trang.
   - Có khiếu nại chưa xử lý thì hồ sơ **bị giữ**: không ai ký được, kể cả khi đã hết 15 ngày.
5. ★ **Công chứng viên xử lý khiếu nại:** *Dismiss* (bác, hồ sơ tiếp tục) hoặc *Uphold* (chấp nhận, hồ sơ **bị từ chối**).
6. ★ **Các bên chỉ ký được khi đồng thời:** UBND đã xác nhận, đã qua mốc 15 ngày (so với **thời gian chain**, không phải đồng hồ máy), và không còn khiếu nại. Rồi mỗi người chụp ảnh, tick từng trang, ký hai lần.
7. ★ Công chứng viên ký: **chain cũng từ chối nếu chưa tới mốc niêm yết** (lỗi `NoticeNotOver`), nên backend không thể rút ngắn.
8. Cấp chứng thư. Di sản (số chứng tử) bị khóa theo chứng thư.

**Điểm cần nhớ:** mốc thời gian được kiểm **ở cả backend lẫn chain**; còn *xác nhận của UBND* và *khiếu nại* chỉ có ở backend (chain không biết). Vì vậy khiếu nại chặn được việc ký, nhưng không chặn được ở tầng hợp đồng.

---

## 6. Chứng thực bản sao và chữ ký (quy trình nhẹ)

**Mục đích.** Hai việc đơn giản của công chứng viên, **không có hồ sơ nhiều bên, không video, không SBT**. Căn cứ: NĐ 23/2015 (sửa bởi NĐ 280/2025).

### 6.1 Chứng thực bản sao (`SAO-năm-số`)

1. Công chứng viên vào `/notary/certify`, chọn **Certified copy**.
2. Tải tệp, nhập số trang, xác nhận **đã đối chiếu với bản chính** (bắt buộc; không tick thì từ chối).
3. Hệ thống cấp số `SAO-<năm>-<số>` (đếm riêng theo năm và theo loại) và lưu **băm của tệp**, không lưu tệp.
4. Bản ghi chờ **neo** (xem 6.3).

### 6.2 Chứng thực chữ ký (`CTCK-năm-số`)

1. Chọn **Signature**.
2. Chọn **loại giấy** và nhập DID người ký, xác nhận **người đó ký trước mặt công chứng viên** (bắt buộc).
3. ★ **Chặn loại giấy là giao dịch:** hợp đồng, giao dịch, di chúc, ủy quyền, chuyển nhượng tài sản **bị từ chối**, vì những loại này phải công chứng đầy đủ. Được phép: đơn, tờ khai, cam kết, giấy tờ cá nhân.
4. Cấp số `CTCK-<năm>-<số>`, chờ neo.

### 6.3 Neo lô (Merkle) và tra cứu

1. Công chứng viên bấm **neo lô**. Hệ thống gom mọi bản ghi chưa neo, mỗi bản ghi thành một **lá** (băm), dựng **cây Merkle**, ghi **gốc** lên hợp đồng `CertificationAnchor` trong **một giao dịch** (khoảng 98.000 gas dù lô lớn bao nhiêu).
2. Mỗi bản ghi nhận một **chứng minh Merkle** (đường đi từ lá tới gốc).
3. Khi ai đó tra `SAO-…` hay `CTCK-…`: hệ thống băm lại bản ghi, kiểm chứng minh Merkle với **gốc đọc từ chain**. Nếu bản ghi bị sửa, băm đổi, chứng minh sai, tra cứu báo không hợp lệ.
4. Bản ghi **chưa neo** chưa được chain bảo vệ.

Vì sao dùng Merkle: ghi từng bản ghi lên chain thì đắt; ghi một gốc cho cả lô thì chi phí mỗi bản ghi giảm dần (lô 100 bản ghi chỉ khoảng 981 gas mỗi bản).

---

## 7. Điều gì khiến một hồ sơ bị chặn (tóm tắt)

| Tình huống | Chặn ở đâu | Case |
|---|---|---|
| Kênh không được phép | backend và **chain** | di chúc, mua bán, di sản |
| Ký sai thứ tự | backend và **chain** | ủy quyền, di chúc |
| Một người hai ghế | backend và **chain** | mọi case |
| Chưa đủ 18 tuổi | không dựng được proof | mọi case |
| Cùng tài liệu công chứng hai lần | backend và **chain** | mọi case |
| Cùng tài sản hai hồ sơ | backend và **chain** | mua bán, di sản |
| Tài sản bị ngăn chặn, sai chủ, thiếu đồng sở hữu | backend (sổ giả lập) | mua bán |
| Người thừa kế không khớp sổ, bỏ sót, chứng tử không có, di sản tranh chấp | backend (sổ giả lập) | di sản |
| Ký trước khi hết niêm yết | backend và **chain** | di sản |
| Chưa có xác nhận UBND, có khiếu nại | **chỉ backend** | di sản |
| Thiếu nhận định năng lực hoặc tự nguyện | **chỉ backend** | di chúc |
| Chứng thực chữ ký cho hợp đồng | backend | chứng thực nhẹ |

---

## 8. Vòng đời sau khi đã cấp

Chứng thư đã cấp **không bị sửa**. Mọi thay đổi là một **hồ sơ mới liên kết với bản gốc**.

### 8.1 Sửa đổi hoặc hủy (một hồ sơ mới)

1. Người dân bấm **Amend…** hoặc **Cancel…** ở trang chứng thư. Form mở ra với **đúng các bên của bản gốc**, cùng loại giao dịch.
2. Điều kiện: bản gốc **còn hiệu lực**, cùng profile, và **mọi người đã ký bản gốc phải có mặt** trong hồ sơ mới. ★ Riêng **di chúc** chỉ cần **người lập di chúc**.
3. Chạy **đầy đủ khung chung** (mục 1.2): mở, vào ghế, gặp video, ký, công chứng viên ký, cấp. Hồ sơ sửa/hủy **không khóa lại tài sản** (đã khóa bởi bản gốc).
4. Khi cấp:
   - **Sửa:** cả hai chứng thư hiện liên kết nhau; bản gốc **vẫn hợp lệ**.
   - **Hủy:** bản gốc bị **đánh dấu hủy** và **thu hồi trên chain** (SBT chuyển `REVOKED`, khóa tài liệu và tài sản được nhả). Chỉ khi tài khoản gửi giao dịch của hệ thống có quyền admin; nếu không, chỉ backend đánh dấu hủy.

### 8.2 Sửa lỗi kỹ thuật

Lỗi chính tả, sai số, không đổi nội dung. Công chứng viên ghi một **bản đính chính** (≥ 10 ký tự) gắn với chứng thư. Chứng thư giữ nguyên; trang tra cứu hiện số lần đính chính. Hiện chỉ có API.

### 8.3 Cấp bản sao

- Một bên của hồ sơ xin bản sao: cấp ngay, mỗi bản có số `<số chứng nhận>/BS-<n>`.
- Công chứng viên xin: **phải nêu lý do**.
- Chứng thư **đã bị hủy hoặc hết hiệu lực thì không cấp**.
- ★ Di chúc: công chứng viên **không** cấp bản sao cho người ngoài.

### 8.4 Thu hồi theo quyết định của tòa

Công chứng viên nhập số quyết định của tòa và lý do; chứng thư hết hiệu lực, quyết định hiện ở trang tra cứu. Hệ thống **chỉ ghi lại**, không xác minh quyết định đó. Hiện chỉ có API.

---

## 9. So sánh nhanh các case

| | Ủy quyền | Mua bán BĐS | Di chúc | Phân chia di sản | Chứng thực nhẹ |
|---|---|---|---|---|---|
| Số bên | 2 | 2–4 | 1 (+ 0–2 người làm chứng) | 2–8 | 0 (chỉ công chứng viên) |
| Ký | nối tiếp | song song | nối tiếp | song song | — |
| Kênh từ xa | được | **không** | **không (chain chặn)** | **không** | — |
| Từng trang | không | **có** | không | **có** | — |
| Tra sổ ngoài | không | **sổ tài sản** | không | **sổ di sản** | không |
| Khóa tài sản | không | **có** | không | **có (chứng tử)** | không |
| Chờ ngoài hệ thống | không | không | không | **niêm yết 15 ngày** | không |
| Nhận định công chứng viên | không | không | **năng lực + tự nguyện** | không | không |
| Hồ sơ kín | không | không | **có** | không | không |
| Hạn hiệu lực | chọn được | không | khẩn cấp 90 ngày | không | không |
| Video | có | có | có | có | **không** |
| SBT trên chain | có | có | có (kín) | có | **không** (chỉ neo Merkle) |
| Số cấp | `CC-` | `CC-` | `CC-` | `CC-` | `SAO-` / `CTCK-` |
| Gas ước tính cả hồ sơ | 2,14 triệu | 2,18 triệu | 1,58 triệu (một mình) | 2,76 triệu (3 người) | ~98 nghìn mỗi lô |

---

## 10. Phần "thật" và "giả lập" trong các quy trình trên

| Thật (code và test) | Giả lập |
|---|---|
| Khung profile, trạng thái, kiểm kênh, thứ tự ký, khóa tài liệu và tài sản, hạn niêm yết trên chain | Sổ tài sản, sổ di sản, UBND, kết quả "giấy chứng tử" |
| Bằng chứng tuổi ZKP và chữ ký ví EIP-712 | VNeID và nhà cung cấp danh tính (issuer giả), OTP cố định |
| SBT, neo Merkle, kiểm chứng minh với gốc trên chain | Chứng thư số của công chứng viên và tổ chức (CA tự sinh), dấu thời gian |
| | Việc "giao bản điện tử" (chỉ ghi sự kiện), nhận định công chứng viên (bản ghi DB) |

Tóm lại: **trình tự và các điều kiện chặn là thật**; **nguồn dữ liệu bên ngoài và các chứng thư số là giả lập**. Chi tiết và rủi ro còn lại ở [EVALUATION.md](EVALUATION.md) mục 5 và [THESIS-NOTES.md](THESIS-NOTES.md) mục 2.
