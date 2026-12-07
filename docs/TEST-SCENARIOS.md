# Kịch bản kiểm thử thủ công theo từng case

Dùng để bạn tự chạy trên giao diện và thấy từng trường hợp **dương** (qua) lẫn **âm** (bị chặn). Phần tự động tương ứng nằm ở các kịch bản `packages/backend/test/e2e-*.ts` (ghi ở cuối mỗi case). Giao diện mới **chưa được thử trên trình duyệt thật** khi viết tài liệu này, nên nếu tên nút hay bước khác ghi chú ở đây, hãy báo để sửa.

## 0. Chuẩn bị (một lần)

### 0.1 Chạy dịch vụ

```
npm run zkp:compile          # một lần
npm run contracts:compile    # một lần
npx hardhat node             # cửa sổ 1, trong packages/smart-contracts
npm run contracts:deploy     # cửa sổ 2 (phải deploy lại: có hợp đồng CertificationAnchor mới)
npm run dev                  # cửa sổ 3: issuer 3001, backend 3000, giao diện 3002
npm run demo:setup --workspace=packages/backend    # nạp sổ tài sản giả lập và in bảng người/ví
```

Nếu đã có `notarization.db` từ phiên bản cũ thì xóa đi một lần (README mục "Database").

### 0.2 Người và ví

`demo:setup` in ra bảng này (địa chỉ và khóa riêng lấy từ mnemonic công khai của Hardhat, **chỉ dùng cho thử nghiệm**):

| Người | Số CCCD | Tài khoản Hardhat |
|---|---|---|
| An | 001085012345 | #3 |
| Binh | 079090023456 | #4 |
| Cuong | 031080034567 | #5 |
| Dung | 001096045678 | #6 |
| Em | 025088056789 | #7 |
| Bao (chưa đủ 18) | 001012067890 | không dùng |

- Đăng nhập BNeID giả lập: số CCCD ở trên, OTP `123456`.
- Công chứng viên: `/notary/login`, `notary1` hoặc `notary2`, mật khẩu `notary123`.
- UBND (giả lập): khóa `commune-demo` (hoặc biến `COMMUNE_KEY`).

### 0.3 Mỗi người một cửa sổ riêng

Mỗi người dân giữ token trong `localStorage`, nên **mỗi người một hồ sơ trình duyệt riêng** (Chrome profile hoặc cửa sổ ẩn danh) và một ví MetaMask riêng nhập khóa riêng của họ (tài khoản #3…#7). "Demo wallet" của giao diện luôn là tài khoản #0 nên chỉ phù hợp khi bạn chỉ có **một** người dân (ví dụ chứng thực nhẹ không cần ví; các case một bên). Công chứng viên dùng thêm một cửa sổ nữa.

Camera: bước video cần cả hai phía có camera. Để thử không cần camera thật, mở Chrome với `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`. Mỗi phiên video phải đủ thời lượng tối thiểu (mặc định 10 giây).

### 0.4 Quy trình chung của một hồ sơ nhiều bên (dùng lại ở mọi case)

1. **Người mở hồ sơ (bên đầu tiên):** đăng nhập BNeID → `/citizen/case/new` → chọn loại giao dịch, tải PDF, điền ví của các bên còn lại → bước "Confirm age" (dựng proof, khoảng vài giây) → nối ví → mở hồ sơ. Giao diện cho đường dẫn lời mời.
2. **Mỗi bên còn lại:** đăng nhập BNeID của mình, nối ví của mình, mở đường dẫn lời mời (`/citizen/case/<id>/join`) → dựng proof → vào chỗ ngồi → vào phòng video.
3. **Công chứng viên:** `/notary/dashboard` → mở hồ sơ → vào phòng của từng bên → bấm **Seal the verification of all parties**.
4. **Mỗi bên:** chụp ảnh người ký ("Signing photo"), rồi ký (ví hiện cửa sổ ký EIP-712). Với giao dịch ký nối tiếp, bên sau chờ bên trước.
5. **Công chứng viên:** **Sign as notary (with the office seal and a time-stamp)** → **Issue the certificate**. Hồ sơ nhận số `CC-<năm>-<số>`.
6. **Kiểm tra công khai:** `/verify` với số chứng nhận.

Dưới đây chỉ ghi phần **khác** của từng case.

---

## 1. Ủy quyền (profile `POA`)

**Bên:** An (bên ủy quyền, mở hồ sơ), Binh (bên được ủy quyền). Ký nối tiếp: An trước.

| # | Kịch bản | Cách làm | Kết quả đúng |
|---|---|---|---|
| 1.1 | **Qua đủ luồng** | Quy trình chung 0.4. Hạn hiệu lực chọn "1 year" | Chứng nhận cấp; trang `/verify` hiện hiệu lực và ngày hết hạn |
| 1.2 | Bên sau ký trước | Sau khi công chứng viên niêm phong video, Binh thử ký trước An | Bị từ chối: chưa đến lượt (giao diện báo "It is not your turn yet") |
| 1.3 | Chưa ký đủ mà công chứng viên niêm phong | Chỉ An ký, công chứng viên mở hồ sơ | Nút "Sign as notary" bị khóa |
| 1.4 | Ví lạ vào chỗ ngồi | Người thứ ba (Cuong) mở đường dẫn lời mời của hồ sơ | Bị từ chối: ví không có trong danh sách mời |
| 1.5 | Một người hai ghế | An mời chính ví của mình làm bên được ủy quyền | Bị từ chối khi mở hồ sơ |
| 1.6 | Người chưa đủ 18 tuổi | Đăng nhập Bao, thử mở hồ sơ | Không dựng được proof tuổi |
| 1.7 | Cùng tài liệu hai lần | Mở lại hồ sơ với đúng tệp đã công chứng | 409, tài liệu đã có công chứng hiệu lực |
| 1.8 | Từ chối có lý do | Công chứng viên bấm "Refuse this case…" | Cần lý do; hồ sơ dừng, các bên thấy lý do |
| 1.9 | Hết hạn | Chọn hạn 30 ngày, kiểm tra `/verify` sau khi đẩy đồng hồ chain (mục 6) | Hết hạn thì báo không còn hiệu lực |

Tự động: `e2e-cases.ts`, contract `NotarizationCases.test.ts`.

---

## 2. Mua bán bất động sản (profile `REAL_ESTATE_SALE`)

**Bên:** bên bán An, bên mua Binh. Trường "Số thửa" nhập `BD100001` (chủ sở hữu ghi trong sổ là An). Ký song song; mỗi bên ký **cả danh sách trang** của tài liệu (PDF nhiều trang).

| # | Kịch bản | Cách làm | Kết quả đúng |
|---|---|---|---|
| 2.1 | **Qua đủ luồng** | Quy trình chung; tải PDF **từ 2 trang trở lên** | Chứng nhận cấp; trang công chứng viên hiện kết quả tra sổ tài sản |
| 2.2 | Tài sản bị ngăn chặn | Số thửa `BD200001` | Bị từ chối: tài sản bị ngăn chặn (lý do hiện từ sổ) |
| 2.3 | Tài sản đang thế chấp | Số thửa `BD200002` | Bị từ chối |
| 2.4 | Tài sản không có trong sổ | Số thửa `BD999999` | Bị từ chối |
| 2.5 | Người bán không phải chủ sở hữu | Dùng `BD100001` nhưng bên bán là Cuong | Bị từ chối khi mở hoặc khi vào chỗ ngồi |
| 2.6 | Thiếu đồng sở hữu | `BD100002` (chủ: An và Binh) nhưng chỉ An đứng bên bán | Công chứng viên không niêm phong được (còn đồng sở hữu bị bỏ sót) |
| 2.7 | Hai hồ sơ cùng một tài sản | Sau 2.1 mở lại `BD100001` với **tệp khác** | 409: tài sản đã khóa tới khi hồ sơ trước kết thúc |
| 2.8 | Kênh từ xa | Ở form mở hồ sơ không có lựa chọn "Remote" cho mua bán | Chỉ có "In person" và "Electronic, at the office" |
| 2.9 | Tình trạng đổi giữa chừng | Mở `BD100003`, rồi **sửa tay** `.asset-registry.json` đổi trạng thái thành `RESTRAINED` trước khi công chứng viên ký | Công chứng viên bị chặn niêm phong (hệ thống hỏi lại sổ) |
| 2.10 | Giải phóng khóa | Từ chối hồ sơ ở 2.7 hoặc hủy 2.1 (xem case vòng đời), rồi mở lại cùng tài sản | Cho phép mở lại |

Tự động: `e2e-sale.ts`.

---

## 3. Di chúc (profile `WILL`)

**Bên:** An là người lập di chúc; tùy chọn Binh làm người làm chứng (tick "A witness is needed"). Ký nối tiếp.

| # | Kịch bản | Cách làm | Kết quả đúng |
|---|---|---|---|
| 3.1 | **Qua đủ luồng, một mình** | Quy trình chung, chọn kênh "In person", không tick người làm chứng | Công chứng viên **phải** bấm "Confirm" cho cả hai nhận định trong khung "Your statements before sealing" (năng lực, tự nguyện) thì mới ký được |
| 3.2 | Có người làm chứng | Tick "A witness is needed", mời Binh làm chứng | Binh phải vào chỗ ngồi, chụp ảnh, ký |
| 3.3 | Cần người làm chứng mà không mời | Tick nhưng không mời ai | Bị từ chối khi mở |
| 3.4 | **Kênh từ xa** | Form không cho chọn "Remote". Thử bằng API (xem e2e-will) | Backend trả 400; ép gửi thẳng lên hợp đồng thì chain từ chối |
| 3.5 | Công chứng viên nghi cưỡng ép | Ở khung nhận định bấm "Not satisfied…" cho "tự nguyện", nhập lý do | Hồ sơ bị từ chối kèm lý do, không có bước tiếp. Lý do bắt buộc có chữ |
| 3.6 | Niêm phong khi chưa đủ nhận định | Ký xong nhưng chưa xác nhận hai nhận định | Nút "Sign as notary" bị khóa |
| 3.7 | **Hồ sơ kín** | Sau khi cấp, `/verify` với số chứng nhận | Chỉ thấy "đã công chứng": **không** hiện loại giao dịch, người lập, tài liệu, danh sách bên |
| 3.8 | Di chúc khẩn cấp | Tick "urgent" khi mở | Hiệu lực chỉ 90 ngày |
| 3.9 | Chứng nhận không hiện trong token | Mở NFT/token của chứng nhận (`tokenURI`) | Không có loại tài liệu, không có DID |
| 3.10 | Bản sao cho người ngoài | Công chứng viên xin bản sao di chúc | Từ chối: di chúc không cấp bản sao cho công chứng viên |

Tự động: `e2e-will.ts`; hợp đồng: "the channel is checked on-chain", "a sealed profile puts neither the type nor the DID on the token".

---

## 4. Phân chia di sản (profile `INHERITANCE_DIVISION`)

**Bên:** ba người thừa kế An (mở), Binh, Cuong. "Số giấy chứng tử" nhập `CT100001` (sổ ghi người thừa kế: An, Binh, Cuong). Ký song song, sau niêm yết **15 ngày**.

| # | Kịch bản | Cách làm | Kết quả đúng |
|---|---|---|---|
| 4.1 | **Qua đủ luồng** | Mở hồ sơ, các bên vào chỗ ngồi, công chứng viên niêm phong video. Rồi: (a) trang `/notice/<id>` bấm **Confirm the notice was posted** với khóa `commune-demo`; (b) đẩy đồng hồ chain 15 ngày (mục 6); (c) các bên ký; (d) công chứng viên ký và cấp | Cấp được |
| 4.2 | **Ký trước khi hết niêm yết** | Đã xác nhận niêm yết nhưng **chưa** đẩy đồng hồ; các bên thử ký | Bị chặn: chưa hết hạn niêm yết (giao diện báo ngày kết thúc) |
| 4.3 | Chưa có xác nhận của UBND | Đã đẩy đồng hồ nhưng UBND chưa xác nhận | Bị chặn |
| 4.4 | Sai khóa UBND | Xác nhận với khóa khác `commune-demo` | Từ chối |
| 4.5 | Xác nhận hai lần | Bấm xác nhận lần hai | Từ chối |
| 4.6 | **Khiếu nại giữa chừng** | Trên `/notice/<id>` bấm "Object to this division" (người bất kỳ, không cần đăng nhập), nhập nội dung | Hồ sơ **giữ lại** (`ON_HOLD`): không ai ký được dù đã hết niêm yết |
| 4.7 | Công chứng viên bác khiếu nại | Trên trang hồ sơ của công chứng viên bấm "Dismiss: the notice goes on" | Hồ sơ tiếp tục được |
| 4.8 | Công chứng viên chấp nhận khiếu nại | Bấm "Uphold: refuse the case" | Hồ sơ bị từ chối |
| 4.9 | Người dân xem khiếu nại | Mở hồ sơ bằng một người thừa kế | Chỉ thấy "có khiếu nại", không thấy nội dung. Công chứng viên thấy nội dung |
| 4.10 | **Bỏ sót người thừa kế** | `CT100002` (sổ: An, Binh) nhưng mời An và Dung | Bị từ chối: Dung không có trong sổ, và/hoặc thiếu Binh |
| 4.11 | Chứng tử không tồn tại | Nhập `CT999999` | Bị từ chối |
| 4.12 | Di sản đang tranh chấp | `CT200001` | Bị từ chối (tranh chấp thừa kế) |
| 4.13 | Số người thừa kế | Chỉ một người thừa kế | Bị từ chối, cần ít nhất 2 |

Tự động: `e2e-inheritance.ts`; hợp đồng: "a notice period".

---

## 5. Chứng thực bản sao và chữ ký (không qua khung hồ sơ)

Chỉ công chứng viên dùng: `/notary/certify`. Không cần ví, không cần video.

| # | Kịch bản | Cách làm | Kết quả đúng |
|---|---|---|---|
| 5.1 | **Chứng thực bản sao** | Tab "Certified copy": tải tệp, số trang, tick "I compared this copy with the original…" | Số `SAO-<năm>-<số>` |
| 5.2 | Bản sao khi chưa thấy bản chính | Bỏ tick | Bị từ chối |
| 5.3 | **Chứng thực chữ ký đơn xin** | Tab "Signature": loại giấy "Application", nhập DID người ký (lấy từ `demo:setup` hoặc ví VC), tick "The person signed in front of me" | Số `CTCK-<năm>-<số>` |
| 5.4 | **Chữ ký cho hợp đồng** | Chọn loại giấy là hợp đồng, giao dịch, di chúc, ủy quyền hoặc chuyển nhượng tài sản | Bị từ chối: giao dịch phải công chứng |
| 5.5 | Người ký không có mặt | Bỏ tick "signed in front of me" | Bị từ chối |
| 5.6 | **Neo lô** | Sau 5.1 và 5.3 bấm nút neo lô (anchor) | Các chứng thực nhận chứng minh Merkle; `/verify` với số `SAO-…` hiện "đã neo", gốc đọc từ chain |
| 5.7 | Số không tồn tại | `/verify` với `SAO-2099-1` | Không tìm thấy |
| 5.8 | Trang xác minh công khai | `/verify` với `CTCK-…` | Không hiện danh tính người ký |

Tự động: `certification.service.spec.ts`, `e2e-lifecycle.ts`, `CertificationAnchor.test.ts`.

---

## 6. Vòng đời chứng thư (sau khi đã cấp, ví dụ chứng nhận ủy quyền của case 1)

Dùng trang chi tiết hồ sơ của người dân (`/citizen/case/<id>`), phần dưới cùng sau "Certificate issued".

| # | Kịch bản | Cách làm | Kết quả đúng |
|---|---|---|---|
| 6.1 | **Sửa đổi** | Bấm "Amend…": mở form với đúng các bên của bản gốc; hoàn tất như một hồ sơ mới | Cả hai chứng nhận hiện liên kết nhau; bản gốc **vẫn hợp lệ** |
| 6.2 | **Hủy** | Bấm "Cancel…", cả hai bên ký, cấp | Bản gốc báo **bị hủy** trên `/verify`; trên chain SBT chuyển `REVOKED` (chỉ khi relayer là tài khoản admin, tức người deploy hợp đồng; nếu không, chỉ backend đánh dấu hủy và chain vẫn coi còn hiệu lực) |
| 6.3 | Thiếu một người đã ký | Ở form sửa/hủy bỏ bớt Binh | 400: thiếu người đã ký bản gốc |
| 6.4 | Hủy di chúc | Hủy chứng nhận di chúc ở case 3 chỉ với người lập di chúc (không cần người làm chứng) | Cho phép |
| 6.5 | Sửa chứng thư đã bị hủy | Thử "Amend…" trên chứng nhận ở 6.2 | Từ chối: chứng thư không còn hiệu lực |
| 6.6 | **Cấp bản sao** | Bấm "Get a certified copy" | Số `<số chứng nhận>/BS-1`, lần sau `BS-2` |
| 6.7 | Bản sao của chứng thư đã hủy | Sau 6.2 xin bản sao | Từ chối |
| 6.8 | Sửa lỗi kỹ thuật | Công chứng viên gọi API `POST /api/cases/<id>/corrections` với `{"text":"..."}` (≥10 ký tự) | `/verify` hiện số lần đính chính; chứng thư vẫn như cũ |
| 6.9 | Thu hồi theo tòa | `POST /api/cases/<id>/court-revoke` với `{"courtDecision":"...","reason":"..."}` | Chứng thư hết hiệu lực, quyết định hiện ở `/verify` |

Hai lệnh API cần token công chứng viên: đăng nhập `POST /api/auth/notary/login` lấy `accessToken` (xem Swagger tại `http://localhost:3000/api/docs`). Hai mục 6.8 và 6.9 **không có giao diện**.

Tự động: `e2e-lifecycle.ts`.

---

## 7. Tra cứu và an toàn chung

| # | Kịch bản | Cách làm | Kết quả đúng |
|---|---|---|---|
| 7.1 | Xác minh bằng số | `/verify` với `CC-…` | Hợp lệ, thông tin chain |
| 7.2 | Xác minh bằng băm | `/verify` với `0x…` của tệp | Tìm được chứng nhận |
| 7.3 | Số bịa | `/verify` với `CC-2099-9999` | "Không tìm thấy", không báo hợp lệ |
| 7.4 | Người ngoài đọc hồ sơ | Dùng token của hồ sơ khác gọi `GET /api/cases/<id>` | 403 |
| 7.5 | Đọc tài liệu | Người không có ghế gọi `GET /api/cases/<id>/document` | 403 |
| 7.6 | Công chứng viên sai mật khẩu 5 lần | Đăng nhập sai liên tiếp | Khóa tạm 5 phút |

---

## 8. Đẩy đồng hồ chain (cho niêm yết 15 ngày và hết hạn)

Niêm yết do **hợp đồng** tính theo thời gian khối, nên phải đẩy đồng hồ của node Hardhat. Dùng PowerShell:

```powershell
$body = '{"jsonrpc":"2.0","id":1,"method":"evm_increaseTime","params":[1296000]}'   # 15 ngày
Invoke-RestMethod -Uri http://127.0.0.1:8545 -Method Post -ContentType 'application/json' -Body $body
Invoke-RestMethod -Uri http://127.0.0.1:8545 -Method Post -ContentType 'application/json' -Body '{"jsonrpc":"2.0","id":2,"method":"evm_mine","params":[]}'
```

**Lưu ý:** sau khi đẩy đồng hồ, video của các hồ sơ **mở sau đó** có thể bị báo thời gian lệch. Làm mục 4 **cuối cùng**, hoặc khởi động lại node và deploy lại.

## 9. Việc tự động hóa trọn bộ

`npm run test:e2e --workspace=packages/backend` chạy tất cả kịch bản có thể tự động trên dịch vụ tạm, với proof thật và phiên video giả. Kịch bản thủ công trên ở trên là phần **giao diện** mà e2e không chạm tới.
