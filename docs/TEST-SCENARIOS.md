# Hướng dẫn test từng bước

Làm theo thứ tự. Mỗi case có **luồng chuẩn** (phải qua được) rồi mới đến vài **thử lỗi** (phải bị chặn). Giao diện chưa được tôi thử hết trên trình duyệt thật, nếu tên nút khác thì báo lại.

---

## Phần 0. Chuẩn bị (làm một lần)

### 0.1 Chạy hệ thống

Mở 3 cửa sổ terminal tại thư mục gốc dự án:

| Cửa sổ | Lệnh |
|---|---|
| 1 | `cd packages/smart-contracts` rồi `npx hardhat node` |
| 2 | `npm run contracts:deploy` (chạy lại mỗi khi khởi động lại node ở cửa sổ 1) |
| 3 | `npm run dev` |

Khi cả 3 đã chạy, mở thêm một cửa sổ nữa chạy: `npm run demo:setup --workspace=packages/backend`. Lệnh này nạp sổ tài sản giả lập và in ra địa chỉ ví và khóa riêng của từng người.

### 0.2 Ba "người" và ba cửa sổ trình duyệt

Mỗi người dùng **một cửa sổ riêng** (cửa sổ ẩn danh hoặc Chrome profile khác nhau), vì đăng nhập lưu trong trình duyệt.

| Ký hiệu | Ai | Đăng nhập | Ví |
|---|---|---|---|
| **A** | An | `/citizen/login`, CCCD `001085012345`, OTP `123456` | **Demo wallet** (nút "Use demo wallet", không cần MetaMask) |
| **B** | Binh | CCCD `079090023456`, OTP `123456` | **MetaMask**, nhập khóa riêng tài khoản #4 (khóa in ra ở `demo:setup`), địa chỉ `0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65` |
| **C** | Cuong (chỉ cần ở di sản) | CCCD `031080034567`, OTP `123456` | **MetaMask**, tài khoản #5, địa chỉ `0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc` |
| **N** | Công chứng viên | `/notary/login`, `notary1` / `notary123` | không cần |

Cách nhập khóa vào MetaMask: MetaMask → biểu tượng tài khoản → Add account → Import account → dán khóa riêng. Thêm mạng `http://127.0.0.1:8545`, Chain ID `31337` nếu chưa có.

Camera: cửa sổ A, B, C và N đều cần cho phép camera và micro. Nếu không có camera thật, mở Chrome với cờ `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`.

### 0.3 Tệp để tải lên

- Ủy quyền, di chúc: tệp nào cũng được (PDF hoặc Word).
- Mua bán, phân chia di sản: **PDF từ 2 trang trở lên** (ký từng trang).

Mỗi lần test mới cần một tệp **khác nội dung** (cùng tệp sẽ bị báo "đã công chứng"). Cách nhanh: mở tệp, đổi một chữ, lưu.

---

## Phần 1. Quy trình chung cho mọi hồ sơ nhiều bên ("quy trình M")

Mỗi case dưới đây sẽ nói "làm quy trình M, với form điền như sau". Đây là các bước M.

**Cửa sổ A (An, bên mở hồ sơ)**

1. Đăng nhập An. Ở trang ví, bấm nút dưới **"Notarization with several parties (power of attorney)"**. Bạn vào `/citizen/case/new`.
2. Điền form theo từng case (ô "Type of transaction", tệp, ví các bên khác, kênh, hạn). Bấm **Continue**.
3. Bấm **Use demo wallet**, rồi **Confirm my age** (đợi vài giây dựng proof; thấy "over 18").
4. Bấm **Sign and open the case**. Bạn sang trang hồ sơ, thấy đường dẫn lời mời (khung "Send this link…") và danh sách các bên ghi "waiting to join".
5. Bấm **Copy** để chép đường dẫn lời mời. Để cửa sổ A mở ở trang này (sau này nó hiện video).

**Cửa sổ B (Binh, bên được mời)**

6. Đăng nhập Binh. Dán đường dẫn lời mời vào thanh địa chỉ.
7. Bấm **Connect MetaMask**, chọn tài khoản #4.
8. Bấm **Sign and take my seat** (dựng proof, vài giây). Bạn sang trang hồ sơ; danh sách bên hiện Binh "joined".

(Nếu có Cuong thì cửa sổ C làm y như B với tài khoản #5.)

**Cửa sổ N (công chứng viên)**

9. Đăng nhập `notary1`. Ở `/notary/dashboard`, khung **"Cases with several parties"**, bấm **Open** ở hồ sơ vừa tạo.
10. Chờ tất cả các bên hiện "JOINED". Với từng bên: bấm **Open video room**, nói chuyện khoảng 15–20 giây (cả hai phía phải đang mở trang hồ sơ và đã cho phép camera), rồi **Leave this room**.
11. Bấm **Seal the verification of all parties**. Trạng thái hồ sơ chuyển sang bước ký.

**Cửa sổ A, rồi B (và C): ký**

12. Trên trang hồ sơ của mình, mục **Sign the document**:
    - **Take or choose a photo**: chọn một ảnh JPEG hoặc PNG bất kỳ (dưới 3 MB).
    - Nếu có danh sách trang: tick từng trang.
    - **Sign with my wallet**. Với MetaMask bấm Sign ở cửa sổ popup (hai lần nếu có ký từng trang). Với demo wallet thì tự ký.
    - Nếu giao dịch ký nối tiếp (ủy quyền, di chúc), người đứng trước ký xong thì người sau mới ký được.
    - Nếu thấy "Connect the wallet you joined with", bấm **Connect MetaMask** hoặc **Use demo wallet** cho đúng ví.

**Cửa sổ N: ký và cấp**

13. Khi tất cả đã ký, bấm **Sign as notary (with the office seal and a time-stamp)**, rồi **Issue the certificate**. Hiện số chứng nhận `CC-<năm>-<số>`.

**Kiểm tra**

14. Ở cửa sổ A bấm **Verify the certificate** (hoặc vào `/verify`, dán số chứng nhận). Phải thấy trạng thái hợp lệ.

---

## Phần 2. Ủy quyền

**Luồng chuẩn**

1. Làm quy trình M với form:
   - Type of transaction: **POA**
   - Tệp: bất kỳ
   - Ô "Bên được ủy quyền: wallet address": dán `0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65` (ví Binh)
   - How the notarization is conducted: để nguyên **Remote (video)**
   - Valid for: **No end date**
2. Ở bước ký (M12): **An ký trước**, rồi mới đến Binh.
3. Kết quả đúng: chứng nhận được cấp, `/verify` báo hợp lệ.

**Thử lỗi** (mỗi cái bắt đầu từ một hồ sơ mới, dừng ở bước nêu ra)

| Làm gì | Phải thấy |
|---|---|
| Ở M12, để **Binh ký trước** An | Báo "It is not your turn yet" |
| Chỉ An ký rồi sang cửa sổ N | Nút "Sign as notary" bị mờ |
| Ở form, dán ví **của An** (`0xf39F…2266`) vào ô bên được ủy quyền, rồi nối ví demo | Không cho mở hồ sơ (nút mờ hoặc báo lỗi): mỗi bên phải một ví khác nhau |
| Mở hồ sơ lần nữa **với đúng tệp đã công chứng** | Lỗi: tài liệu đã có công chứng hiệu lực |
| Ở cửa sổ N bấm **Refuse this case…**, nhập lý do ≥ 10 ký tự | Hồ sơ bị từ chối, A và B thấy lý do |
| Đăng nhập **Bao** (CCCD `001012067890`), thử "Confirm my age" | Báo chưa đủ 18 tuổi |

---

## Phần 3. Mua bán bất động sản

**Luồng chuẩn**

1. Làm quy trình M với form:
   - Type of transaction: **REAL_ESTATE_SALE**
   - Tệp: **PDF từ 2 trang trở lên**
   - Số thửa: **BD100001** (sổ ghi chủ sở hữu là An)
   - Bên mua: ví Binh `0x15d3…6A65`
   - Kênh: **In person** hoặc **Electronic, at the office** (không có Remote)
2. Ở bước ký (M12): mỗi bên tick **tất cả các trang**, rồi ký (hai lần ký). Hai bên ký thứ tự nào cũng được.
3. Ở cửa sổ N trước khi ký, mở mục tra sổ: phải thấy tài sản **CLEAR** và chủ sở hữu khớp.
4. Kết quả đúng: chứng nhận được cấp.

**Thử lỗi**

| Làm gì | Phải thấy |
|---|---|
| Số thửa **BD200001** | Bị từ chối: tài sản bị ngăn chặn |
| Số thửa **BD200002** | Bị từ chối: đang thế chấp |
| Số thửa **BD999999** | Bị từ chối: không có trong sổ |
| Số thửa **BD100001** nhưng bên bán là người khác (đổi vai: để Binh mở hồ sơ qua cửa sổ B) | Bị từ chối: người bán không phải chủ sở hữu |
| Sau khi luồng chuẩn đã cấp: mở lại **BD100001** với tệp khác | Lỗi: tài sản đang bị khóa |
| Số thửa **BD100002** (chủ: An và Binh) nhưng chỉ có An ở bên bán | Công chứng viên không niêm phong được (thiếu đồng sở hữu) |

---

## Phần 4. Di chúc

**Luồng chuẩn (một người, không nhân chứng)**

1. Làm quy trình M, **bỏ qua cửa sổ B** (không có bên nào khác), với form:
   - Type of transaction: **WILL**
   - Tệp: bất kỳ
   - Kênh: **In person**
   - Không tick "A witness is needed", không tick urgent
2. Ở cửa sổ N, sau khi hồ sơ ở bước ký, tìm khung **"Your statements before sealing"**: bấm **Confirm** cho **cả hai** nhận định (năng lực, tự nguyện).
3. An ký (có ảnh). N bấm "Sign as notary…" rồi "Issue the certificate".
4. Kiểm tra `/verify` với số chứng nhận: chỉ thấy "đã công chứng". Phải **không** hiện loại giao dịch, tên người, tài liệu.

**Thử lỗi**

| Làm gì | Phải thấy |
|---|---|
| Ở form, mở danh sách kênh | Chỉ có "In person" và "Electronic, at the office", **không có Remote** |
| Ở N, chưa bấm Confirm cả hai nhận định, thử "Sign as notary" | Nút bị mờ |
| Ở N, bấm **Not satisfied…** cho "tự nguyện", nhập lý do ≥ 10 ký tự, bấm "Refuse the case and record this" | Hồ sơ bị từ chối, An thấy lý do |
| Tick "A witness is needed" nhưng không mời ai | Báo lỗi: cần người làm chứng |
| Tick "A witness is needed" và mời Binh | Binh phải vào chỗ ngồi, chụp ảnh và ký sau An |
| Tick urgent | Chứng nhận có hiệu lực 90 ngày (`/verify` hiện ngày hết hạn) |

---

## Phần 5. Phân chia di sản (làm sau cùng)

Case này có niêm yết **15 ngày**. Để không phải chờ, ta đẩy đồng hồ của chuỗi ở bước 7. **Làm case này cuối cùng**: sau khi đẩy đồng hồ, video của hồ sơ mới có thể bị lỗi thời gian; muốn làm lại các case khác thì tắt node ở cửa sổ 1, chạy lại và deploy lại.

**Luồng chuẩn**

1. Làm bước M1–M5 ở cửa sổ A với form:
   - Type of transaction: **INHERITANCE_DIVISION**
   - Tệp: **PDF từ 2 trang trở lên**
   - Số giấy chứng tử: **CT100001** (sổ ghi người thừa kế: An, Binh, Cuong)
   - Hai ô người thừa kế còn lại: ví Binh `0x15d3…6A65` và ví Cuong `0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc`
2. Cửa sổ B và C: bước M6–M8 (mỗi người một cửa sổ).
3. Cửa sổ N: M9–M11 (mở phòng video của cả ba người, rồi "Seal the verification of all parties").
4. **UBND xác nhận niêm yết**: mở `/notice/<id>` (id lấy từ đường dẫn của trang hồ sơ, ví dụ `/citizen/case/7` thì id là 7). Ở khung "Commune (simulated)" nhập khóa **`commune-demo`**, bấm **Confirm the notice was posted**.
5. Thử ký ngay: ở cửa sổ A thấy báo chờ hết thời hạn niêm yết. Đây là kết quả đúng.
6. Đẩy đồng hồ chuỗi 15 ngày. Mở PowerShell:

   ```powershell
   Invoke-RestMethod -Uri http://127.0.0.1:8545 -Method Post -ContentType 'application/json' -Body '{"jsonrpc":"2.0","id":1,"method":"evm_increaseTime","params":[1296100]}'
   Invoke-RestMethod -Uri http://127.0.0.1:8545 -Method Post -ContentType 'application/json' -Body '{"jsonrpc":"2.0","id":2,"method":"evm_mine","params":[]}'
   ```

7. Tải lại trang hồ sơ ở A, B, C. Giờ cả ba ký được (chụp ảnh, tick từng trang, ký).
8. Cửa sổ N: "Sign as notary…", "Issue the certificate". Kết quả đúng: được cấp.

**Thử lỗi** (mỗi cái cần một hồ sơ mới, tệp khác)

| Làm gì | Phải thấy |
|---|---|
| Ở bước 4 nhập sai khóa (ví dụ `abc`) | Bị từ chối |
| Bấm xác nhận niêm yết lần thứ hai | Bị từ chối |
| Sau khi UBND đã xác nhận, ở `/notice/<id>` bấm **Object to this division**, nhập nội dung rồi gửi | Hồ sơ bị **giữ lại**: dù đã đẩy đồng hồ, không ai ký được |
| Ở N, khung khiếu nại, nhập ghi chú ≥ 10 ký tự rồi bấm **Dismiss: the notice goes on** | Hồ sơ tiếp tục ký được |
| Cũng như trên nhưng bấm **Uphold: refuse the case** | Hồ sơ bị từ chối |
| Số giấy chứng tử **CT100002** (sổ: An, Binh) nhưng mời An và Cuong | Bị từ chối: người thừa kế không khớp sổ |
| Số **CT200001** (tranh chấp) | Bị từ chối |
| Số **CT999999** | Bị từ chối: không có giấy chứng tử |
| Chỉ có một người thừa kế (không mời ai) | Bị từ chối: cần ít nhất 2 người |

---

## Phần 6. Chứng thực bản sao và chữ ký

Không cần người dân, không cần video. Chỉ cửa sổ N.

1. Đăng nhập `notary1`. Ở `/notary/dashboard` bấm **Certified copies and signatures** (`/notary/certify`).

**Chứng thực bản sao**

2. Chọn **Certified copy**, tải một tệp, nhập số trang, tick "I compared this copy with the original, which I have seen", bấm nút cấp.
3. Kết quả đúng: số **`SAO-<năm>-<số>`**.
4. Thử lỗi: bỏ tick rồi cấp lại → bị từ chối.

**Chứng thực chữ ký**

5. Chọn **Signature**. "What is the paper": **Application**. Ô DID: dán một DID bất kỳ dạng `did:key:z…` (lấy trong file `.asset-registry.json` sau `demo:setup`, mục `ownerDids`). Tick "The person signed in front of me". Cấp.
6. Kết quả đúng: số **`CTCK-<năm>-<số>`**.
7. Thử lỗi:
   - Chọn loại giấy là hợp đồng, giao dịch, di chúc, ủy quyền hoặc chuyển nhượng → bị từ chối.
   - Bỏ tick "signed in front of me" → bị từ chối.

**Neo lên chuỗi và tra cứu**

8. Bấm nút neo lô (anchor). Các chứng thực vừa cấp nhận chứng minh Merkle.
9. Vào `/verify`, dán số `SAO-…` hoặc `CTCK-…`: phải thấy hợp lệ và "đã neo". Dán `SAO-2099-1`: "không tìm thấy".

---

## Phần 7. Sau khi đã cấp: sửa, hủy, bản sao

Dùng chứng nhận **ủy quyền** ở Phần 2 (cửa sổ A, trang hồ sơ `/citizen/case/<id>`, kéo xuống khung "Certificate issued").

**Bản sao**

1. Bấm **Get a certified copy**. Kết quả đúng: hiện "Copy issued: `CC-…/BS-1`". Bấm lần nữa ra `BS-2`.

**Hủy**

2. Bấm **Cancel…**. Form mở ra với đúng các bên của bản gốc và loại ủy quyền.
3. Làm lại quy trình M từ bước 3 (Binh vào chỗ ngồi, N niêm phong, cả hai ký, N cấp).
4. Kết quả đúng: `/verify` với số chứng nhận **gốc** báo **đã bị hủy**.
5. Thử tiếp: ở hồ sơ gốc bấm **Get a certified copy** → bị từ chối (chứng thư không còn hiệu lực).

**Sửa đổi** (dùng một chứng nhận ủy quyền khác còn hiệu lực)

6. Bấm **Amend…**, làm quy trình M như trên.
7. Kết quả đúng: hai chứng nhận hiện liên kết nhau; bản gốc **vẫn hợp lệ**.

**Thử lỗi**

| Làm gì | Phải thấy |
|---|---|
| Ở form sửa/hủy, bỏ Binh khỏi danh sách bên | Báo lỗi: thiếu người đã ký bản gốc |
| Hủy di chúc chỉ với người lập di chúc (không cần người làm chứng) | Được phép |

**Chỉ có API (không có giao diện)**

Sửa lỗi cần token công chứng viên; thu hồi cần token **quản trị** (xem dưới). Cách lấy token công chứng viên: vào `http://localhost:3000/api/docs`, mục `POST /api/auth/notary/login`, "Try it out" với `{"username":"notary1","password":"notary123"}`, chép `accessToken`, bấm "Authorize" dán vào.

| Việc | Gọi | Phải thấy |
|---|---|---|
| Sửa lỗi kỹ thuật | `POST /api/cases/{id}/corrections` với `{"text":"sửa lỗi chính tả ở điều 2"}` | `/verify` hiện 1 lần đính chính; chứng thư vẫn hợp lệ |
| Thu hồi theo tòa | Đăng nhập admin (`admin1` / `admin123`) tại `http://localhost:3002/admin/login`, tab Certificates, "Court decision…"; hoặc `POST /api/admin/certificates/{id}/court-revoke` với `{"courtDecision":"QĐ 12/2026/TA","reason":"Tòa tuyên vô hiệu"}` bằng token admin | Chứng thư hết hiệu lực; `/verify` báo "Certificate revoked" kèm số quyết định. Token công chứng viên bị từ chối (401/403) |
| Thu hồi hành chính | Tab Certificates, "Revoke…" | Như trên, không có số quyết định |
| Quản trị | Tab Overview: Pause/Resume; tab Notaries: cấp/rút quyền; tab Transaction types: bật/tắt loại hồ sơ | Khi pause, mở/ký hồ sơ mới bị chặn, thu hồi vẫn chạy; loại hồ sơ bị tắt không mở được hồ sơ mới |

---

## Phần 8. Tra cứu công khai

Vào `/verify` (không cần đăng nhập).

| Dán vào | Phải thấy |
|---|---|
| Số chứng nhận thật `CC-…` | Hợp lệ |
| Số đã bị hủy | Báo đã hủy |
| Số bịa `CC-2099-9999` | Không tìm thấy |

---

## Phần 9. Test tự động

Nếu muốn kiểm tra tất cả mà không cần bấm tay, chạy `npm run test:e2e --workspace=packages/backend`. Lệnh này tự dựng dịch vụ riêng, chạy 268 kiểm tra rồi dọn. Nó không đụng các dịch vụ và dữ liệu bạn đang dùng để test tay.
