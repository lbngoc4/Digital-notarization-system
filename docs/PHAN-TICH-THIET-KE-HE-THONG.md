# Phân tích yêu cầu, thiết kế hệ thống và luồng công nghệ

> Viết cho: tác giả luận văn và hội đồng phản biện (chương phân tích yêu cầu, thiết kế, kiến trúc).
>
> Tài liệu này **tổng hợp, không thêm tính năng mới**. Nguồn: [TONG-HOP-CASE-CONG-CHUNG.md](TONG-HOP-CASE-CONG-CHUNG.md), [CASE-FLOWS.md](CASE-FLOWS.md), [THESIS-NOTES.md](THESIS-NOTES.md), [NOTARIZATION-CASES-V2.md](NOTARIZATION-CASES-V2.md) và mã nguồn (`packages/smart-contracts`, `packages/backend`, `packages/zkp-circuits`, `packages/frontend`).
>
> **Nhãn trạng thái dùng xuyên suốt:**
> - **[Đã dựng]** có trong code và test.
> - **[Giả lập]** có code nhưng nguồn bên ngoài là giả (VNeID, sổ tài sản, UBND, CA, dấu thời gian).
> - **[Chỉ DB]** có ở backend, chain không bảo vệ.
> - **[Giả định thiết kế]** *không có trong code hiện tại*, nêu ra làm hướng thiết kế.
> - **[Cần xác nhận]** cần kiểm với văn bản luật gốc hoặc với người hướng dẫn.
>
> **Hai điều phải nói trước với hội đồng:**
> 1. **Hyperledger Fabric không có trong repo** (không có chaincode, không có cấu hình mạng Fabric). Chuỗi đã dựng là hợp đồng Solidity trên Hardhat cục bộ. Thành phần "sổ cái được cấp quyền & lưu vết kiểm toán" được đáp ứng ở hiện tại bằng **phân quyền theo vai trò trên chuỗi + bảng `case_events` ở backend**; Fabric chỉ là **[Giả định thiết kế]** ở mục 3.7.
> 2. **IPFS mặc định chưa dùng.** Code có đường ghim lên Kubo (`IPFS_API_URL`) nhưng **chưa kiểm chứng với node thật**; mặc định lưu cục bộ theo CID ([TONG-HOP §3.2](TONG-HOP-CASE-CONG-CHUNG.md)).
>
> Hệ thống là **bằng chứng khái niệm**, không có giá trị pháp lý và không phải nền tảng công chứng điện tử theo Điều 51 NĐ 104/2025. Số Điều của Luật Công chứng 2024 (nhãn [L]) chưa đối chiếu với văn bản gốc: **[Cần xác nhận]** trước khi trích.

---

## 0. Các nhóm hồ sơ đã thống nhất (làm khung cho cả tài liệu)

| Nhóm | Hồ sơ | Profile / số cấp | Trạng thái |
|---|---|---|---|
| **A. Công chứng giao dịch nhiều bên** | Ủy quyền (C3) | `POA` / `CC-năm-số` | [Đã dựng] |
| | Mua bán bất động sản (C1) | `REAL_ESTATE_SALE` / `CC-` | [Đã dựng] |
| | Di chúc (C4) | `WILL` / `CC-` (hồ sơ kín) | [Đã dựng] |
| | Phân chia di sản (C6) | `INHERITANCE_DIVISION` / `CC-` | [Đã dựng] |
| | Luồng đơn lẻ ban đầu | `LEGACY_SINGLE` | [Đã dựng] |
| **C. Chứng thực nhẹ** | Bản sao từ bản chính (C11) | `SAO-năm-số`, neo Merkle | [Đã dựng] |
| | Chữ ký (C12) | `CTCK-năm-số`, neo Merkle | [Đã dựng] |
| **D. Vòng đời sau khi cấp** | Sửa đổi / hủy (hồ sơ mới liên kết) | cùng profile | [Đã dựng] |
| | Sửa lỗi kỹ thuật, cấp bản sao, thu hồi theo tòa | `/corrections`, `/copies`, `/court-revoke` | [Đã dựng]; thu hồi làm ở trang `/admin/dashboard`; sửa lỗi và cấp bản sao chỉ có API |
| **Chưa dựng** | Thế chấp (C2), gửi giữ/công bố di chúc (C5), từ chối nhận di sản (C7), C8–C10, chứng thực người dịch (C13), chứng thực giao dịch cấp xã (C15) | — | Xem [TONG-HOP §4](TONG-HOP-CASE-CONG-CHUNG.md) |

---

# PHẦN 1. PHÂN TÍCH YÊU CẦU

## 1.1 Yêu cầu thực tế / nghiệp vụ

Mỗi yêu cầu ghi: nguồn pháp lý (nếu có), cách hệ thống đáp ứng, trạng thái. Nguồn NĐ104/NĐ23/NĐ280/NĐ07 đã kiểm trong file luật; nhãn [L] chưa kiểm lại.

| Mã | Yêu cầu nghiệp vụ | Căn cứ | Hệ thống đáp ứng thế nào | Trạng thái |
|---|---|---|---|---|
| **BR1** | Quy trình theo từng loại giao dịch: vai, số bên, kênh, thứ tự ký | Đ42 [L]; NĐ104 Đ48, 52, 53 | Quy tắc là dữ liệu (`CASE_PROFILES`), đăng ký on-chain kèm `profileHash` | [Đã dựng] |
| **BR2** | Mỗi bên phải đủ năng lực (đủ tuổi); không phải nộp giấy tờ khai thác được từ CSDL | Đ42(1) [L] | Bằng chứng ZKP "tuổi ≥ 18", không lộ năm sinh/CCCD | [Đã dựng] / VNeID [Giả lập] |
| **BR3** | Công chứng viên xác minh người ký, nhận định năng lực và tự nguyện; được từ chối có lý do | Đ42(2)(4) [L]; Đ58 [L] (di chúc) | Video riêng từng bên + ảnh lúc ký; nhận định năng lực/tự nguyện (di chúc); `reject` kèm lý do | Video/ảnh [Đã dựng]; nhận định [Chỉ DB] |
| **BR4** | Bảo vệ dữ liệu cá nhân: tối thiểu hóa, không lộ dữ liệu thô công khai | Luật Bảo vệ dữ liệu cá nhân 2025 | Chỉ đưa băm, CID bản mã, commitment lên chain; trang tra cứu ẩn tuổi/CCCD; di chúc kín | [Đã dựng] một phần. Quan hệ với Luật BVDLCN 2025 / NĐ 13/2023 chưa phân tích: **[Cần xác nhận]** ([THESIS-NOTES §5.2](THESIS-NOTES.md)) |
| **BR5** | Tính pháp lý / hiệu lực: công chứng viên **và** tổ chức cùng ký, có dấu thời gian; chứng thư có hạn thì tự hết hiệu lực | Đ6, 64 [L]; NĐ104 Đ49(2), 52(7)(8) | Dấu tổ chức + chữ ký CA + dấu thời gian (X.509); `expiresAt` do chain tính | PKI [Giả lập]; hạn [Đã dựng] |
| **BR6** | Kiểm tra trùng lặp: một tài liệu / một tài sản chỉ một hồ sơ đang hiệu lực | Đ66 [L] (ngăn chặn) | `activeRequestOf[docHash]`, `activeRequestOfAsset[assetKey]` | [Đã dựng] |
| **BR7** | Kiểm tra tranh chấp / ngăn chặn: tài sản bị ngăn chặn, sai chủ, thiếu đồng sở hữu; di sản tranh chấp, bỏ sót người thừa kế | Đ66 [L]; NĐ104 Đ44 | Tra sổ tài sản / sổ di sản (giả lập), tra lại trước khi ký | [Giả lập], kết quả [Chỉ DB] |
| **BR8** | Niêm yết 15 ngày, khiếu nại, UBND xác nhận (phân chia di sản) | NĐ104 Đ44 | Mốc 15 ngày kiểm cả backend và chain; xác nhận UBND và khiếu nại chỉ ở backend | Mốc [Đã dựng]; UBND [Giả lập]; khiếu nại [Chỉ DB] |
| **BR9** | Di chúc: tự yêu cầu, không công chứng trực tuyến, nhân chứng khi cần, chế độ kín | Đ58 [L]; NĐ104 Đ48(2) | Kênh từ xa bị chặn ở backend và chain; người làm chứng tùy chọn; `SEALED` | [Đã dựng] |
| **BR10** | Thu hồi / cập nhật trạng thái: sửa, hủy, chấm dứt cần mọi người đã ký; tuyên vô hiệu do Tòa | Đ53, 54 [L]; NĐ104 Đ47(5)(6) | Hồ sơ mới liên kết bản gốc (không ghi đè); `revokeNotarization` đặt `REVOKED`; thu hồi theo quyết định tòa | [Đã dựng]; hệ thống **không xác minh** quyết định tòa |
| **BR11** | Lưu vết và đối soát: ai làm gì, lúc nào; đối chiếu DB với chain | Đ68 [L] (lưu hồ sơ) | `case_events`, sự kiện on-chain, `reconcile`, `PARTIES_ROOT_MISMATCH` | [Đã dựng]. Thời hạn lưu 30/10 năm chỉ ghi trong profile, **không thi hành** |
| **BR12** | Chứng thực nhẹ: bản sao phải đối chiếu bản chính; chữ ký phải ký trước mặt; không chứng thực chữ ký cho giao dịch | NĐ23 Đ18–26 sửa bởi NĐ280 | Hai cờ xác nhận bắt buộc; chặn loại giấy là giao dịch; neo lô Merkle | [Đã dựng] |
| **BR13** | Cấp bản sao có điều kiện (di chúc không cấp cho người ngoài; hủy/hết hạn không cấp) | Đ69 [L]; NĐ104 Đ61(3) | `/copies` có kiểm điều kiện | [Đã dựng] |
| **BR14** | Xóa dữ liệu / quyền của chủ thể dữ liệu so với tính bất biến của chuỗi | BVDLCN | Chỉ băm và CID bản mã lên chain; "xóa khóa từng đối tượng" **chưa cài** | **Chưa đáp ứng**; mâu thuẫn cần nêu trong luận văn |

## 1.2 Tác nhân

| Tác nhân | Vai trong hệ thống | Cách xác thực |
|---|---|---|
| **Người dân / đương sự** (người mở hồ sơ, bên khác, người làm chứng) | Mở/vào hồ sơ, ký, tra cứu, yêu cầu sửa/hủy/bản sao | VC từ issuer giả + ví (thách thức ký) + ZKP tuổi |
| **Công chứng viên** | Gặp video, niêm phong, nhận định, ký CA, cấp, từ chối, chứng thực nhẹ, neo lô, đính chính, thu hồi theo tòa | Tài khoản trong `notary-accounts` (mật khẩu băm, khóa tài khoản sau thử sai) |
| **Bên thứ ba / cơ quan liên ngành** | (a) Người tra cứu công khai `/verify`; (b) UBND xác nhận niêm yết (giả lập, khóa `x-commune-key`); (c) sổ tài sản, sổ di sản (giả lập); (d) Tòa án: chỉ là số quyết định do công chứng viên nhập | (a) không cần đăng nhập; (b) khóa; (c)(d) không có kết nối thật |
| **Quản trị hệ thống** | Quản trị hợp đồng: `ADMIN_ROLE` (thêm/bớt công chứng viên, đăng ký/tắt profile, pause, thu hồi, đặt khóa issuer). Vận hành backend (master key, khóa CA). Hiện `ADMIN_ROLE` là một ví EOA (T19) | Ví quản trị; chuyển giao admin hai bước có độ trễ |
| **Relayer (backend)** | Giữ `NOTARY_ROLE` để gửi giao dịch thay công chứng viên; điểm tin cậy tập trung (T13) | Khóa trong cấu hình |

## 1.3 Yêu cầu chức năng (FR)

Ánh xạ theo giai đoạn × tác nhân. Cột "Endpoint / thành phần" lấy từ controller và hợp đồng hiện có.

### Giai đoạn 1: Nộp hồ sơ

| Mã | Tác nhân | Chức năng | Endpoint / thành phần | Trạng thái |
|---|---|---|---|---|
| FR1.1 | Người dân | Xem danh sách loại hồ sơ (profile) và quy tắc | `GET /cases/profiles` | [Đã dựng] |
| FR1.2 | Người dân | Chọn loại, kênh, hạn hiệu lực, số thửa / số chứng tử, tải tệp, mời các bên, ký thách thức | `POST /cases`; `initiateCase` | [Đã dựng] |
| FR1.3 | Người dân | Băm tài liệu ở trình duyệt, ghi `docHash` lúc mở | frontend + `initiateCase` | [Đã dựng] |
| FR1.4 | Hệ thống | Tra sổ tài sản / sổ di sản, kiểm chủ sở hữu, ngăn chặn, đồng sở hữu | `POST/GET /cases/:id/checks` | [Giả lập] |
| FR1.5 | Người dân (bên được mời) | Vào ghế bằng đường dẫn mời, ví phải nằm trong danh sách mời | `GET :id/invitation`, `POST :id/join`; `joinCase` | [Đã dựng] |
| FR1.6 | Người dân | Sửa/hủy chứng thư đã cấp: mở hồ sơ mới liên kết | `POST /cases` với liên kết bản gốc | [Đã dựng] |

### Giai đoạn 2: Xác thực danh tính

| Mã | Tác nhân | Chức năng | Thành phần | Trạng thái |
|---|---|---|---|---|
| FR2.1 | Người dân | Nhận VC từ issuer, lưu ở ví danh tính | `mock-vneid-issuer`, `VCContext` | [Giả lập] |
| FR2.2 | Người dân | Dựng ZKP tuổi ≥ 18 trong trình duyệt, gắn ví và DID | `zkp.ts`, `ZKPProofGenerator` | [Đã dựng] |
| FR2.3 | Hệ thống | Kiểm ZKP ở ba tầng (circuit, `ZkpService`, `_verifyProof`); một người không ngồi hai ghế | `identity`, `joinCase` | [Đã dựng] |
| FR2.4 | Công chứng viên | Gặp video riêng từng bên (đủ thời lượng, đủ hai phía), niêm phong | `signaling`, `session`, `POST :id/video-session` | [Đã dựng] |
| FR2.5 | Công chứng viên | Ghi nhận định năng lực + tự nguyện (di chúc) | Hồ sơ `WILL` | [Chỉ DB] |
| FR2.6 | Công chứng viên | Từ chối hồ sơ kèm lý do | `POST :id/reject` | [Đã dựng] |

### Giai đoạn 3: Ký số / phiên xác thực

| Mã | Tác nhân | Chức năng | Thành phần | Trạng thái |
|---|---|---|---|---|
| FR3.1 | Người dân | Chụp ảnh lúc ký (bắt buộc), tick đã đọc từng trang | `POST :id/evidence` | [Đã dựng] |
| FR3.2 | Người dân | Ký EIP-712 trên `(requestId, partyIndex, docHash, profileHash)`; ký từng trang thì ký thêm danh sách băm trang | `POST :id/signatures`; `submitPartySignature` | [Đã dựng] |
| FR3.3 | Hệ thống | Kiểm thứ tự ký (nối tiếp/song song), mỗi bên một lần, đúng ví | Hợp đồng | [Đã dựng] |
| FR3.4 | UBND (giả lập) / bất kỳ ai | Xác nhận niêm yết; gửi khiếu nại | `POST :id/notice/confirm`, `:id/notice/complaints` | [Giả lập] / [Chỉ DB] |
| FR3.5 | Công chứng viên | Xử lý khiếu nại: bác hoặc chấp nhận (chấp nhận thì hồ sơ bị từ chối) | `…/complaints/:cid/resolve` | [Chỉ DB] |
| FR3.6 | Công chứng viên | Tạo dấu tổ chức, ký CA, dấu thời gian; tự kiểm; ghi chữ ký lên chain | `POST :id/sign`; `submitCASignature` | PKI [Giả lập] |

### Giai đoạn 4: Cấp / phát hành

| Mã | Tác nhân | Chức năng | Thành phần | Trạng thái |
|---|---|---|---|---|
| FR4.1 | Công chứng viên | Cấp chứng thư: mint SBT, cấp số `CC-năm-số`, tính `partiesRoot` | `POST :id/mint`; `mintNotarization` | [Đã dựng] |
| FR4.2 | Hệ thống | Giao bản điện tử cho các bên | Chỉ ghi sự kiện | [Giả lập] |
| FR4.3 | Công chứng viên | Chứng thực bản sao / chữ ký, cấp `SAO-` / `CTCK-` | `POST /certifications/copy|signature` | [Đã dựng] |
| FR4.4 | Công chứng viên | Neo lô Merkle các bản ghi chứng thực | `POST /certifications/anchor`; `anchorBatch` | [Đã dựng] |

### Giai đoạn 5: Tra cứu

| Mã | Tác nhân | Chức năng | Thành phần | Trạng thái |
|---|---|---|---|---|
| FR5.1 | Bên thứ ba | Tra theo số chứng nhận hoặc băm tài liệu; hiệu lực đọc từ chain | `GET /cases/verify/:no`, `/notarization/verify/hash/:docHash`, `/verify` | [Đã dựng] |
| FR5.2 | Bên thứ ba | Tra `SAO-`/`CTCK-` bằng chứng minh Merkle với gốc trên chain | `GET /certifications/verify/:no` | [Đã dựng] |
| FR5.3 | Người dân / công chứng viên | Xem/tải tài liệu (giải mã theo quyền), xem dòng sự kiện hồ sơ | `GET :id/document`, `GET :id/events` | [Đã dựng] |
| FR5.4 | Hệ thống | Hiển thị tối thiểu: không tuổi, CCCD; ví rút gọn; di chúc ẩn loại giao dịch | Trang `/verify` | [Đã dựng] |

### Giai đoạn 6: Thu hồi / sửa đổi

| Mã | Tác nhân | Chức năng | Thành phần | Trạng thái |
|---|---|---|---|---|
| FR6.1 | Người dân | Sửa đổi (bản gốc vẫn hợp lệ, hai chứng thư liên kết) | Hồ sơ mới | [Đã dựng] |
| FR6.2 | Người dân | Hủy (cần mọi người đã ký; di chúc chỉ người lập) → bản gốc `REVOKED` | Hồ sơ mới + `revokeNotarization` | [Đã dựng], cần quyền admin cho relayer |
| FR6.3 | Công chứng viên | Đính chính lỗi kỹ thuật (≥ 10 ký tự), không đổi chứng thư | `POST :id/corrections` | [Đã dựng], chỉ API |
| FR6.4 | **Quản trị** (không còn là công chứng viên) | Thu hồi theo quyết định tòa (nhập số quyết định, lý do); thu hồi vì lý do hành chính | `POST /admin/certificates/:id/court-revoke`, `/revoke` (và `POST /cases/:id/court-revoke`, cùng cần token admin) | [Đã dựng], có giao diện; **không xác minh quyết định**. Nếu chuỗi chưa nhận lệnh thu hồi, API nói rõ lý do và admin bấm "Tell the chain again" (`/retry-chain`) |
| FR6.5 | Công chứng viên / bên liên quan | Cấp bản sao có số `<số>/BS-<n>`; không cấp cho chứng thư đã hủy/hết hạn | `POST :id/copies` | [Đã dựng] |
| FR6.6 | Quản trị | Thêm/bớt công chứng viên, bật/tắt profile, pause (vẫn cho thu hồi), đặt khóa issuer | `addNotary`, `setProfileActive`, `pause`; backend `GET/POST /admin/*`, trang `/admin/dashboard` | [Đã dựng] (khóa issuer: chỉ ở hợp đồng). Vai trò `admin` trong JWT, tách khỏi `notary`; giao dịch do khóa dịch vụ gửi nên khóa đó phải giữ `ADMIN_ROLE` |
| FR6.7 | Quản trị / vận hành | Đối soát DB và chain | `POST /notarization/reconcile` | [Đã dựng] (luồng cũ) |

## 1.4 Yêu cầu phi chức năng / hệ thống (NFR)

Mỗi yêu cầu gắn **cơ chế** và **giới hạn đã biết** (lấy từ THESIS-NOTES, mã T*).

### Bảo mật và quyền riêng tư

| Mã | Yêu cầu | Cơ chế | Giới hạn |
|---|---|---|---|
| NFR-S1 | Không lộ dữ liệu thô lên chuỗi hay công khai | Chỉ đưa lên chain: `docHash`, CID của **bản mã**, `commitment`, `didHash`, `partiesRoot`, `videoSessionHash`. Năm sinh, CCCD không lên chain | Trên chain vẫn thấy mã profile, ví, `docHash`; suy ra được là di chúc (T28) |
| NFR-S2 | Tài liệu được mã hóa khi lưu | AES-256-GCM theo từng đối tượng, khóa dữ liệu được bọc bằng khóa chủ, AAD `case:<id>` | Mã hóa phía server, không đầu-cuối; lộ khóa chủ là lộ tất cả (T12) |
| NFR-S3 | Chống sửa tài liệu | Băm SHA-256 khớp `docHash`; CID kiểm khi đọc; AEAD | — |
| NFR-S4 | Chống xóa / làm giả chứng thư | Không có hàm sửa/xóa bản ghi SBT; chỉ workflow mint; cần `NOTARY_ROLE` + đủ bước | Backend bị chiếm vẫn mint được (T13), chain chỉ giữ dấu vết |
| NFR-S5 | Chống giả mạo người ký | EIP-712 khôi phục đúng ví; ZKP gắn ví và DID | `secret` do người dùng chọn (T29) |
| NFR-S6 | Chống tấn công web | helmet, CORS giới hạn, giới hạn tốc độ, khóa tài khoản | Chưa có CSP; token ở `localStorage` (T14) |
| NFR-S7 | Phân quyền | `NOTARY_ROLE`, `ADMIN_ROLE`, `onlyWorkflow`, guard backend | `ADMIN_ROLE` là một EOA (T19) |

### Toàn vẹn và đồng bộ trạng thái

| Mã | Yêu cầu | Cơ chế | Giới hạn |
|---|---|---|---|
| NFR-I1 | Chain là thẩm quyền cuối cho trạng thái hiệu lực | `/verify` đọc `isValid`/`status` từ chain, so với DB | Khi chain mất kết nối, `/verify` rơi về DB (`source: 'database'`) |
| NFR-I2 | Máy trạng thái chỉ đi tiến, không khôi phục `REVOKED` | `WorkflowState`; `revoke` chỉ `ACTIVE → REVOKED` | — |
| NFR-I3 | DB và chain đồng bộ, lệch thì phát hiện | `reconcile`, `PARTIES_ROOT_MISMATCH`, so khớp chữ ký CA | Nếu mint lỗi trên chain, hồ sơ ở lại `SIGNED_CA` để thử lại (không bịa tokenId) |
| NFR-I4 | Quy tắc profile bất biến, chứng minh được phiên bản | `profileHash` nằm trong chữ ký các bên và công chứng viên | — |

### Hiệu năng và khả năng mở rộng

| Mã | Yêu cầu | Cơ chế / số đo | Giới hạn |
|---|---|---|---|
| NFR-P1 | Chi phí chain chấp nhận được | Gas cả hồ sơ ~2,14M (ủy quyền), ~2,18M (mua bán), ~1,58M (di chúc), ~2,76M (di sản 3 người) ([CASE-FLOWS §9](CASE-FLOWS.md), [EVALUATION.md](EVALUATION.md)) | Đo trên Hardhat; chưa đo mạng thật |
| NFR-P2 | Chứng thực khối lượng lớn | Neo gốc Merkle một lô ~98.000 gas bất kể kích thước (lô 100: ~981 gas/bản) | Chỉ bản ghi đã neo được bảo vệ (T27) |
| NFR-P3 | Thời gian dựng ZKP chấp nhận được | Đo ở [EVALUATION.md](EVALUATION.md) (thời gian proof) | Trusted setup một bên chỉ cho demo |
| NFR-P4 | Mở rộng thêm loại hồ sơ | Thêm profile (dữ liệu) thay vì sửa luồng | Cần đăng ký profile on-chain bởi admin |
| NFR-P5 | Số bên 2–8 mỗi hồ sơ | Giới hạn trong profile | — |

### Sẵn sàng

| Mã | Yêu cầu | Cơ chế | Giới hạn |
|---|---|---|---|
| NFR-A1 | Dừng khẩn cấp nhưng vẫn thu hồi được | `pause()` chặn việc mới, `revokeNotarization` vẫn chạy | — |
| NFR-A2 | Tra cứu khi backend/chain gián đoạn | Chain đọc trực tiếp được; DB là dự phòng | Backend là điểm lỗi đơn (SQLite, một relayer); **không có HA, không có sao lưu tự động**: [Giả định thiết kế] nếu cần |
| NFR-A3 | Khôi phục hồ sơ dở dang | Hồ sơ lưu trạng thái; mint lỗi thì thử lại | — |

### Kiểm toán (auditability)

| Mã | Yêu cầu | Cơ chế | Giới hạn |
|---|---|---|---|
| NFR-U1 | Mọi bước đổi trạng thái có dấu vết không sửa được | Sự kiện on-chain: `RequestInitiated`, `CaseOpened`, `PartyJoined`, `PartySigned`, `VideoSessionRecorded`, `CASignatureSubmitted`, `NotarizationCompleted`, `NotarizationRevoked`, `ProfileRegistered`; `NotarizationMinted`/`Revoked` (SBT); `BatchAnchored` | — |
| NFR-U2 | Nhật ký nghiệp vụ off-chain | Bảng `case_events` (`GET :id/events`) | Là DB, sửa được bởi người quản trị DB; **không** được chain bảo vệ |
| NFR-U3 | Chứng minh được quy tắc áp dụng lúc cấp | `profileHash`, `partiesRoot` | — |
| NFR-U4 | Thu hồi để lại lý do và thời điểm | Sự kiện `NotarizationRevoked(reason)`; bản ghi gốc còn | Thu hồi cần admin (T19, T24) |

---

# PHẦN 2. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG

## 2.1 Kiến trúc phân tầng

Hệ thống chia sáu tầng. Mỗi tầng ghi rõ **module thật trong repo** và vai trò.

```mermaid
flowchart TB
  subgraph L1["Layer 1 · Presentation (packages/frontend, Next.js)"]
    F1["/citizen: login, wallet (VC), case/new, case/:id, join, room"]
    F2["/notary: login, dashboard, case/:id, room, certify"]
    F3["/verify · /notice/:id (public)"]
    F4["In the browser: document hashing, ZKP generation (snarkjs), EIP-712 signing with the wallet"]
  end

  subgraph L2["Layer 2 · Identity & evidence (identity)"]
    I1["mock-vneid-issuer (Ed25519-signed VC) · [Simulated]"]
    I2["zkp-circuits: AgeAndIdentityProof.circom (Groth16)"]
    I3["backend/identity: verify-vc, ZkpService"]
    I4["backend/auth: citizen challenge, notary login, guards"]
  end

  subgraph L3["Layer 3 · Business services (packages/backend, NestJS)"]
    B1["cases: CaseService, CaseProfilesService, AssetRegistry [Simulated], notice/complaints"]
    B2["certifications: copies, signatures, Merkle tree"]
    B3["session + signaling: WebRTC video, session hash, signing photo"]
    B4["pki: organisation seal, CA signature, timestamp [Simulated]"]
    B5["notarization (legacy single-party flow) + reconcile"]
    B6["blockchain: relayer (NOTARY_ROLE)"]
  end

  subgraph L4["Layer 4 · Storage"]
    S1["storage: AES-256-GCM + CID (rawCidV1)"]
    S2["Local CAS (default) / IPFS Kubo (code exists, unverified)"]
    S3["SQLite/TypeORM: cases, parties, certifications, sessions, case_events"]
  end

  subgraph L5["Layer 5 · On-chain ledger (packages/smart-contracts, Solidity/Hardhat)"]
    C1["NotarizationWorkflow: profile, state machine, checks ZKP/signature/channel/notice/lock"]
    C2["NotarizationSBT (ERC-5192): records, ACTIVE/REVOKED"]
    C3["CertificationAnchor: Merkle root per batch"]
    C4["Groth16Verifier (ZKPVerifier.sol)"]
  end

  subgraph L6["Layer 6 · Permissioning & audit"]
    A1["On-chain roles: ADMIN_ROLE, NOTARY_ROLE, ANCHOR_ROLE, onlyWorkflow"]
    A2["On-chain events (tamper-proof log)"]
    A3["case_events (DB) + reconcile"]
    A4["Hyperledger Fabric · [Design assumption], not in code"]
  end

  L1 --> L3
  L1 --> L2
  L2 --> L3
  L3 --> L4
  L3 --> L5
  L5 --> L6
  L3 --> L6
```

### Vai trò từng module

| Module | Vai trò | Có sẵn trong |
|---|---|---|
| `frontend` | Giao diện ba nhóm người dùng; **các thao tác nhạy cảm chạy ở trình duyệt**: băm tài liệu, dựng ZKP, ký EIP-712 (khóa/ví không rời máy) | `app/`, `components/`, `lib/zkp.ts` |
| `mock-vneid-issuer` | Cấp VC ký Ed25519 cho công dân demo, và khóa issuer tin cậy được ghi vào hợp đồng | [Giả lập] |
| `zkp-circuits` | Circuit Groth16: issuer ký (EdDSA-Poseidon), `birthYear + 18 ≤ năm hiện tại`, `commitment = Poseidon(citizenId, secret)`, gắn `holderAddress` và `didHash` | [Đã dựng] |
| `backend/auth` | Thách thức ký của ví cho người dân; đăng nhập công chứng viên; guard | [Đã dựng] |
| `backend/identity` | Kiểm VC và ZKP trước khi gửi lên chain (báo lỗi dễ hiểu) | [Đã dựng] |
| `backend/cases` | Điều phối hồ sơ nhiều bên theo profile; tra sổ giả lập; niêm yết/khiếu nại; sửa/hủy/đính chính/bản sao/thu hồi theo tòa | [Đã dựng] |
| `backend/session`, `signaling` | Video WebRTC từng bên; băm chuỗi đoạn ghi hình; `videoSessionHash` chung | [Đã dựng] |
| `backend/pki` | Dấu tổ chức, chữ ký công chứng viên (cam kết vào dấu), dấu thời gian, tự kiểm cả ba | CA và TSA [Giả lập] |
| `backend/storage` | Mã hóa, CID, lưu cục bộ hoặc ghim IPFS | Local [Đã dựng]; IPFS chưa kiểm chứng |
| `backend/certifications` | Chứng thực nhẹ, cây Merkle, chứng minh Merkle, neo lô | [Đã dựng] |
| `backend/blockchain` | Relayer: gửi giao dịch bằng ví có `NOTARY_ROLE`, đọc trạng thái | [Đã dựng] |
| `NotarizationWorkflow` | **Thẩm quyền cuối** về luật chơi: profile, ZKP, EIP-712, kênh, thứ tự ký, mốc niêm yết, khóa tài liệu/tài sản, hạn, thu hồi | [Đã dựng] |
| `NotarizationSBT` | Chứng thư không chuyển nhượng (ERC-5192), bản ghi bất biến, `ACTIVE→REVOKED` | [Đã dựng] |
| `CertificationAnchor` | Lưu gốc Merkle theo lô, chống neo trùng gốc | [Đã dựng] |

### Nguyên tắc phân chia tin cậy (quyết định thiết kế đã thống nhất)

1. **Backend kiểm trước** để báo lỗi dễ hiểu; **chain kiểm lại** và là thẩm quyền cuối.
2. Dữ liệu nhạy cảm không lên chain; chain chỉ giữ **cam kết** (băm, CID, commitment).
3. Điều chỉ nằm ở backend phải được ghi rõ là "ít đáng tin hơn": nhận định công chứng viên, niêm yết/khiếu nại, kết quả tra sổ.

## 2.2 Máy trạng thái

Có **hai** lớp trạng thái trong code, không nhập làm một:

| Lớp | Nơi | Giá trị |
|---|---|---|
| Quy trình hồ sơ | `NotarizationWorkflow.WorkflowState` | `INITIATED`, `VIDEO_VERIFIED`, `SIGNED_CA`, `NOTARIZED_MINTED`, `REVOKED` |
| Hiệu lực chứng thư | `NotarizationSBT.NotarizationStatus` | `ACTIVE`, `REVOKED`, `EXPIRED` (tính theo `expiresAt`; hàm `isValid` trả `false` khi hết hạn) |

> Yêu cầu nêu trạng thái "Active / Revoked / Invalid". **`Invalid` không phải một giá trị enum trong code.** Trong code, "không hợp lệ" là kết quả của `isValid == false` (do `REVOKED`, hết hạn, hoặc chưa tới `NOTARIZED_MINTED`) và `/verify` còn báo không hợp lệ khi chữ ký lệch chain hoặc không có bản ghi trên chain. Nếu muốn có trạng thái `INVALID` riêng (ví dụ tuyên vô hiệu theo Đ54 [L]) thì đó là **[Giả định thiết kế]**; hiện việc này được biểu diễn bằng `court-revoke` (đặt hết hiệu lực, lưu số quyết định, **không xác minh quyết định**).

```mermaid
stateDiagram-v2
  [*] --> INITIATED: initiateCase (valid ZKP, channel, document/asset lock)
  INITIATED --> VIDEO_VERIFIED: recordVideoSession (all parties seated, video long enough)
  VIDEO_VERIFIED --> SIGNED_CA: submitCASignature (all parties signed, notice period passed)
  SIGNED_CA --> NOTARIZED_MINTED: mintNotarization (SBT ACTIVE)
  INITIATED --> REJECTED: notary refuses / complaint upheld
  VIDEO_VERIFIED --> REJECTED
  SIGNED_CA --> REJECTED
  REJECTED --> [*]: release document and asset locks
  NOTARIZED_MINTED --> REVOKED: revokeNotarization (cancelled / court ruling), release locks
  NOTARIZED_MINTED --> EXPIRED: past expiresAt (isValid=false, no transaction needed)
  REVOKED --> [*]
  EXPIRED --> [*]
```

Ghi chú (đã đối chiếu `CaseService.reject`, `case.service.ts:802`): `REJECTED` **không phải trạng thái on-chain** mà là cờ `rejectedAt` + `rejectReason` (≥ 10 ký tự) trong DB; không chặn được nếu hồ sơ đã `NOTARIZED_MINTED`/`REVOKED`. Khóa tài liệu/tài sản chỉ được nhả **khi relayer có `ADMIN_ROLE`**: khi đó backend gọi `revokeRequest` và hồ sơ chuyển `REVOKED` trên chain. **Nếu relayer không có quyền admin, khóa vẫn còn trên chain cho tới khi admin thu hồi** (cùng giới hạn với T24).

## 2.3 Ánh xạ nhóm hồ sơ → tầng / module

Ký hiệu: ● = bắt buộc trong case; ○ = tùy chọn; — = không dùng.

| Thành phần | POA | Mua bán | Di chúc | Di sản | Chứng thực nhẹ | Vòng đời |
|---|---|---|---|---|---|---|
| Frontend: `citizen/case/*` | ● | ● | ● | ● | — | ● |
| Frontend: `notary/certify` | — | — | — | — | ● | — |
| VC + ZKP tuổi (từng bên) | ● | ● | ● | ● | — | ● (mọi người đã ký bản gốc) |
| Video riêng từng bên | ● | ● | ● | ● | — | ● |
| Ảnh lúc ký | ● | ● | ● | ● | — | ● |
| Lưu trữ mã hóa + CID | ● | ● | ● | ● | chỉ băm, **không lưu tệp** | ● |
| Tra sổ ngoài (giả lập) | — | sổ tài sản | — | sổ di sản | — | — |
| Khóa tài sản on-chain | — | ● | — | ● (số chứng tử) | — | không khóa lại |
| Niêm yết / UBND / khiếu nại | — | — | — | ● [Chỉ DB], mốc [chain] | — | — |
| Nhận định công chứng viên | — | — | ● [Chỉ DB] | — | cờ "đối chiếu bản chính"/"ký trước mặt" | — |
| PKI (dấu, CA, thời gian) | ● | ● | ● | ● | — | ● |
| `NotarizationWorkflow` | ● | ● | ● | ● | — | ● |
| `NotarizationSBT` | ● | ● | ● (kín) | ● | — | thu hồi/đánh dấu |
| `CertificationAnchor` + Merkle | — | — | — | — | ● | — |
| Sổ cái cấp quyền / kiểm toán | sự kiện + `case_events` | idem | idem | idem | `BatchAnchored` + DB | idem |

## 2.4 Nhánh lỗi / từ chối / thu hồi theo tầng

| # | Điều kiện không đạt | Phát hiện ở tầng | Kết quả | Dấu vết |
|---|---|---|---|---|
| E1 | Không dựng được ZKP (chưa đủ 18 tuổi, VC sai issuer) | Frontend / circuit | Không có proof, không mở/vào ghế được | — |
| E2 | ZKP sai, sai ví, sai DID, sai issuer key | Backend `ZkpService`, rồi `_verifyProof` | Backend báo lỗi; nếu lọt thì chain revert | Không có giao dịch |
| E3 | Một người chiếm hai ghế (`commitment` trùng) | Backend, chain `SamePersonAlreadyInThisCase` | Từ chối vào ghế | — |
| E4 | Kênh không được phép (di chúc từ xa, mua bán từ xa) | Backend, chain `ChannelNotAllowed` | Từ chối mở hồ sơ | — |
| E5 | Tài liệu đã công chứng / còn hiệu lực | Backend, chain (`activeRequestOf`) | Từ chối mở | — |
| E6 | Tài sản đã bị khóa (`AssetAlreadyInUse`) | Backend, chain | Từ chối mở | — |
| E7 | Tra sổ: ngăn chặn, sai chủ, thiếu đồng sở hữu, chứng tử không có, di sản tranh chấp, thiếu người thừa kế | Backend (sổ giả lập) | Không niêm phong / không cho ký | `case_events` |
| E8 | Tệp tải lên khác `docHash` đã cam kết | Backend | Từ chối lưu | — |
| E9 | Video thiếu thời lượng / thiếu một phía | Backend | Không niêm phong | — |
| E10 | Ký sai thứ tự, ví lạ, ký lại (`NotThisPartysTurn`, `SignatureIsNotFromThisParty`, `PartyAlreadySigned`) | Backend, chain | Từ chối chữ ký | — |
| E11 | Chưa hết niêm yết (`NoticeNotOver`) | Backend, chain | Không ký CA | — |
| E12 | Chưa có xác nhận UBND, có khiếu nại chưa xử lý | **Chỉ backend** | Giữ hồ sơ | `case_events` |
| E13 | Khiếu nại được chấp nhận (*Uphold*) | Backend | Hồ sơ bị từ chối | `case_events` |
| E14 | Công chứng viên không hài lòng (năng lực/tự nguyện) hoặc từ chối vì lý do khác (lý do ≥ 10 ký tự) | Backend (cờ `rejectedAt`) | Hồ sơ dừng; khóa on-chain chỉ nhả nếu relayer có `ADMIN_ROLE` (`locksReleased` ghi trong `case_events`) | `case_events` `REJECTED` |
| E15 | Thiếu dấu tổ chức / dấu thời gian / chữ ký CA tự kiểm lỗi | Backend `mintNotarization` | Không cấp; **chain không kiểm dấu tổ chức/dấu thời gian** | — |
| E16 | Mint lỗi trên chain | Backend | Hồ sơ ở `SIGNED_CA`, thử lại, **không bịa tokenId** | `case_events` |
| E17 | Hồ sơ hết hạn trước khi hoàn tất (`RequestExpired`) | Chain | Từ chối thao tác tiếp | — |
| E18 | Chứng thực chữ ký cho hợp đồng/di chúc/ủy quyền | Backend | Từ chối, yêu cầu công chứng đầy đủ | — |
| E19 | Bản ghi chứng thực bị sửa sau khi neo | `/certifications/verify` | Chứng minh Merkle sai, báo không hợp lệ | — |
| E20 | DB bị sửa trạng thái/chữ ký | `/verify` so với chain | `valid=false`, báo lệch | — |
| R1 | **Thu hồi** do hủy giao dịch | Chain `revokeNotarization` (ADMIN) | `REVOKED`, nhả khóa, giữ lý do | Sự kiện on-chain |
| R2 | **Thu hồi** theo quyết định tòa | Backend `court-revoke` | Hết hiệu lực, hiện số quyết định; **không xác minh** | `case_events` |
| R3 | Hết hạn | Chain (tính theo thời gian khối) | `isValid=false` tự động | — |
| R4 | Thu hồi nhưng relayer **không có `ADMIN_ROLE`** | Backend | Chỉ đánh dấu hủy trong DB; **chain vẫn coi còn hiệu lực** (T24) | `case_events` |

---

# PHẦN 3. FLOW TỪ NGHIỆP VỤ RA TOÀN BỘ CÔNG NGHỆ

Sáu thành phần công nghệ theo yêu cầu. Cột "Hiện thực" cho biết có trong code hay chỉ là giả định.

| # | Thành phần | Hiện thực trong repo |
|---|---|---|
| 1 | DID / zk-SNARKs / VNeID | DID dạng chuỗi gắn VC; Groth16; **VNeID là issuer giả** |
| 2 | IPFS / lưu trữ mã hóa / CID | Mã hóa AES-256-GCM + CID đã dựng; **IPFS chưa kiểm chứng với node thật** |
| 3 | Smart contract | `NotarizationWorkflow` đã dựng |
| 4 | SBT | `NotarizationSBT` ERC-5192 đã dựng |
| 5 | Máy trạng thái on-chain | `WorkflowState` + `NotarizationStatus` đã dựng (không có `INVALID` riêng) |
| 6 | Sổ cái cấp quyền / Fabric | Vai trò on-chain + sự kiện + `case_events` đã dựng; **Fabric là giả định** |

## 3.1 Bản đồ tổng thể: dữ liệu và điều khiển đi đến từng công nghệ

```mermaid
flowchart LR
  U1["Citizen"] -->|"1. open / join case"| FE["Frontend (browser)"]
  N1["Notary"] -->|"video, sign, issue"| FE
  V1["Third party"] -->|"look up"| FE

  subgraph T1["① Identity & ZKP"]
    ISS["Issuer (mock VNeID) → Ed25519 VC"]
    ZK["Groth16 circuit: age ≥ 18, commitment, wallet, DID"]
  end
  subgraph T2["② Encrypted storage"]
    ENC["AES-256-GCM (wrapped key)"]
    CID["CID of the ciphertext"]
    IPFS["Local CAS / IPFS (Kubo, unverified)"]
  end
  subgraph T3["③ Smart contract"]
    WF["NotarizationWorkflow"]
    VER["Groth16Verifier"]
  end
  subgraph T4["④ SBT"]
    SBT["NotarizationSBT (ERC-5192)"]
  end
  subgraph T5["⑤ State machine"]
    ST["INITIATED→VIDEO_VERIFIED→SIGNED_CA→NOTARIZED_MINTED / REVOKED; ACTIVE/REVOKED/EXPIRED"]
  end
  subgraph T6["⑥ Permissioned ledger & audit"]
    ROLE["ADMIN / NOTARY / ANCHOR role"]
    EVT["On-chain events"]
    LOG["case_events (DB)"]
    FAB["Hyperledger Fabric [Design assumption]"]
  end

  FE -->|"VC"| ISS --> ZK
  FE -->|"SHA-256 document hash"| BE["Backend NestJS (relayer)"]
  ZK -->|"proof + public signals"| BE
  BE -->|"verify VC/ZKP"| ZK
  BE -->|"encrypt file"| ENC --> CID --> IPFS
  BE -->|"initiateCase(docHash, proof, channel, profile)"| WF
  WF -->|"verifyProof"| VER
  WF --- ST
  BE -->|"joinCase / submitPartySignature / recordVideoSession / submitCASignature"| WF
  BE -->|"mintNotarization(ipfsCid)"| WF
  WF -->|"mint (onlyWorkflow)"| SBT
  WF -.->|"revokeNotarization"| SBT
  WF --- ROLE
  WF --> EVT
  SBT --> EVT
  BE --> LOG
  EVT -.->|"[Design assumption] move to"| FAB
  V1 -.->|"/verify reads isValid, status, signature"| SBT
  BE -.->|"/verify compares with DB"| LOG
```

## 3.2 Luồng chính (hồ sơ nhiều bên): trình tự có đánh số

Giải thích từng bước ngay dưới sơ đồ. Mã bước **P#** dùng để tham chiếu.

```mermaid
sequenceDiagram
  autonumber
  actor A as Initiator (party 1)
  actor B as Other party
  actor N as Notary
  participant FE as Frontend
  participant ISS as Issuer (mock VNeID)
  participant BE as Backend
  participant ST as Encrypted storage (CID)
  participant WF as NotarizationWorkflow
  participant V as Groth16Verifier
  participant SBT as NotarizationSBT
  participant LG as On-chain events + case_events

  Note over A,ISS: P1 Identity
  A->>ISS: request VC (national ID, birth year, DID)
  ISS-->>A: Ed25519-signed VC
  A->>FE: generate ZKP (age ≥ 18, commitment, wallet, DID)

  Note over A,WF: P2 Open case
  A->>FE: choose profile, channel, expiry, file, invite parties, sign challenge
  FE->>BE: docHash, VC, proof, invitation list
  BE->>BE: check VC, ZKP, channel, query mock registry (if any)
  alt backend refuses
    BE-->>A: error (E2..E7)
  else passes
    BE->>WF: initiateCase(...)
    WF->>V: verifyProof
    WF->>WF: check channel, profile, docHash/assetKey lock, expiry
    alt chain refuses
      WF-->>BE: revert (E4,E5,E6)
    else passes
      WF-->>LG: CaseOpened, RequestInitiated  [INITIATED]
    end
  end

  Note over B,WF: P3 Join a seat
  B->>FE: open invitation link, generate own ZKP
  FE->>BE: proof
  BE->>WF: joinCase
  WF-->>LG: PartyJoined

  Note over N,WF: P4 Video meeting & sealing
  N->>BE: open a room per party, long enough
  BE->>BE: hash the chain of recorded segments per session
  BE->>WF: recordVideoSession(shared videoSessionHash)
  WF-->>LG: VideoSessionRecorded  [VIDEO_VERIFIED]

  Note over BE,ST: P5 Store document
  A->>BE: upload file
  BE->>BE: re-hash, compare docHash (E8)
  BE->>ST: encrypt AES-256-GCM, store by ciphertext CID
  ST-->>BE: CID

  Note over A,WF: P6 Parties sign
  A->>FE: signing photo + (tick each page)
  FE->>BE: photo, EIP-712 signature (+ page hash list)
  BE->>WF: submitPartySignature
  WF->>WF: check order, correct wallet, once only (E10)
  WF-->>LG: PartySigned
  B->>BE: same

  Note over N,WF: P7 Notary signs
  N->>BE: sign
  BE->>BE: organisation seal → CA signature → timestamp, self-check
  BE->>WF: submitCASignature
  WF->>WF: all parties signed? notice period passed? (E11)
  WF-->>LG: CASignatureSubmitted  [SIGNED_CA]

  Note over N,SBT: P8 Issue certificate
  N->>BE: issue
  BE->>BE: organisation seal + timestamp present? (E15)
  BE->>WF: mintNotarization(ipfsCid)
  WF->>WF: compute partiesRoot
  WF->>SBT: mint (onlyWorkflow)
  SBT-->>LG: NotarizationMinted  [NOTARIZED_MINTED, ACTIVE]
  BE->>BE: issue number CC-year-seq, reconcile partiesRoot
  BE-->>A: electronic copy (event recorded) [Simulated]
  BE-->>B: electronic copy (event recorded) [Simulated]
```

### Giải thích từng bước

| Bước | Điều khiển | Dữ liệu đi | Công nghệ | Chi tiết và nhánh lỗi |
|---|---|---|---|---|
| **P1** | Người dân → issuer → trình duyệt | VC (năm sinh, CCCD, băm DID) ký Ed25519; proof Groth16 | ① | Circuit chứng minh: issuer ký, `birthYear+18 ≤ năm hiện tại`, `commitment=Poseidon(citizenId, secret)`, gắn `holderAddress`, `didHash`. Năm sinh và CCCD **không rời trình duyệt**. Chưa đủ tuổi thì không dựng được proof (E1) |
| **P2** | Frontend → Backend → Chain | `docHash` (SHA-256 dựng ở trình duyệt), proof, danh sách mời, kênh, profile, số thửa/số chứng tử | ①③⑤⑥ | Backend kiểm trước (báo lỗi dễ hiểu); chain kiểm lại: ZKP (khóa issuer, năm, tuổi tối thiểu, ví, DID), kênh theo profile, khóa `docHash` và `assetKey`, hạn tối đa. Ghi `profileHash`, mốc niêm yết (di sản). Trạng thái `INITIATED` |
| **P3** | Bên khác → Backend → Chain | proof riêng | ①③ | Ví phải nằm trong danh sách mời; `commitment` không được trùng (E3) |
| **P4** | Công chứng viên → Backend → Chain | `videoSessionHash` | ③⑤ | Mỗi bên một phòng; Server ghi nhận hiện diện từ kết nối đã xác thực; chain chỉ nhận **một băm chung**. Không kiểm sống, không so khớp khuôn mặt (T8) |
| **P5** | Backend → Lưu trữ | tệp rõ → bản mã → CID | ② | Backend tự băm lại và so `docHash` (E8). Chỉ CID của **bản mã** đi lên chain; đọc lại phải khớp CID và qua kiểm AEAD. Nhánh IPFS: có mã, chưa kiểm chứng |
| **P6** | Người dân → Backend → Chain | ảnh (mã hóa, kèm SHA-256), chữ ký EIP-712 | ①③ | `(requestId, partyIndex, docHash, profileHash)`; ký từng trang thì ký thêm danh sách băm trang. Chain kiểm thứ tự, đúng ví, một lần (E10) |
| **P7** | Công chứng viên → Backend (PKI) → Chain | chữ ký CA | ③⑤ | Dấu tổ chức, chữ ký CA cam kết vào dấu, dấu thời gian; tự kiểm cả ba **ngoài chain**. Chain chỉ kiểm có chữ ký công chứng viên, vai, và mốc niêm yết (E11) |
| **P8** | Công chứng viên → Backend → Chain → SBT | `ipfsCid`, `partiesRoot` | ③④⑤⑥ | Hợp đồng tự tính `partiesRoot`; SBT lưu `docHash`, `videoSessionHash`, `ipfsCid`, chữ ký CA, thời gian và số khối (do hợp đồng điền). Hồ sơ kín: `documentType="SEALED"`, `citizenDid=""`. Lỗi mint thì giữ `SIGNED_CA` (E16) |

## 3.3 Nhánh riêng theo từng case (cắm vào khung P1–P8)

```mermaid
flowchart TD
  P2["P2 Open case"] --> K{"Profile?"}
  K -->|"POA"| POA["SEQUENTIAL signing: principal → agent; selectable expiry (0/30d/1y/5y)"]
  K -->|"REAL_ESTATE_SALE"| RE["Query asset registry (mock) → lock assetKey on-chain → split PDF into per-page hashes → re-query before notary signs"]
  K -->|"WILL"| WL["Block remote channel (backend + chain) → optional witness → 2 statements (DB only) → SEALED → urgent 90 days possible"]
  K -->|"INHERITANCE_DIVISION"| IN["Query estate registry → notice deadline = open + 15 days (chain) → commune confirmation + complaints (DB only) → sign once all 3 conditions met"]
  POA --> P3["P3…P8"]
  RE --> P3
  WL --> P3
  IN --> P3
  RE -->|"frozen / wrong owner / missing co-owner"| X1["Refuse (E7)"]
  WL -->|"Not satisfied"| X2["Refuse with reason (E14); release locks if relayer is admin"]
  IN -->|"complaint Uphold"| X3["Refuse (E13)"]
```

**Chứng thực nhẹ (SAO / CTCK)**: không qua P1–P8 (không video, không SBT, không workflow). Luồng ở mục 3.5.

## 3.4 Luồng tra cứu (xác minh độc lập)

```mermaid
sequenceDiagram
  autonumber
  actor V as Third party
  participant FE as /verify
  participant BE as Backend
  participant SBT as NotarizationSBT / Workflow
  participant DB as Database

  V->>FE: enter number CC-… or document hash
  FE->>BE: GET /cases/verify/:no
  BE->>DB: case record
  BE->>SBT: getRecord, isValid, status (read chain)
  alt chain connected
    SBT-->>BE: actual validity + CA signature stored on-chain
    BE->>BE: compare DB signature with chain signature
    alt mismatch or no on-chain record
      BE-->>V: valid=false (E20)
    else match
      BE-->>V: valid, expiry if any; minimal information only
    end
  else chain disconnected
    BE-->>V: source='database' (no chain guarantee)
  end
```

## 3.5 Luồng chứng thực nhẹ và neo Merkle

```mermaid
flowchart LR
  N["Notary /notary/certify"] --> T{"Type"}
  T -->|"Copy"| C1["tick 'checked against original' (required)"]
  T -->|"Signature"| C2["paper type + signer DID + tick 'signed in presence'"]
  C2 -->|"paper is a transaction"| REJ["Refuse (E18)"]
  C1 --> H["Hash file (file not stored) → number SAO-/CTCK-"]
  C2 --> H
  H --> Q["Anchor queue (not yet protected by chain)"]
  Q --> A["Anchor batch: leaf = record hash → Merkle tree → anchorBatch(root,count)"]
  A --> CA["CertificationAnchor (ANCHOR_ROLE) ~98,000 gas/batch"]
  A --> PR["each record gets a Merkle proof"]
  V["Look up"] --> VV["re-hash record + proof vs root read from chain"]
  VV -->|"wrong"| BAD["invalid (E19)"]
  VV -->|"correct"| OK["valid"]
  CA --> VV
```

## 3.6 Luồng vòng đời: sửa, hủy, thu hồi

```mermaid
flowchart TD
  S["Certificate NOTARIZED_MINTED / ACTIVE"] --> Q{"Request"}
  Q -->|"Amend"| AM["New case linked to original; everyone who signed present (will: testator only); rerun P2..P8; no new asset lock"]
  AM --> AM2["Two linked certificates; original REMAINS valid"]
  Q -->|"Cancel"| CN["New cancellation-type case, same conditions, rerun P2..P8"]
  CN --> RV{"Relayer has ADMIN_ROLE?"}
  RV -->|"yes"| R1["revokeNotarization: REVOKED, release document + asset locks, sbt.revoke(reason), on-chain event"]
  RV -->|"no"| R4["DB only marks cancelled; chain stays ACTIVE (T24) — risk branch"]
  Q -->|"Court ruling"| CT["court-revoke: enter decision number + reason (not verified)"]
  Q -->|"Correction"| CR["corrections ≥ 10 characters; certificate unchanged; /verify shows correction count"]
  Q -->|"Issue copy"| CP["copies: number <no>/BS-<n>; not issued if cancelled/expired; will not issued to outsiders"]
  S -->|"past expiresAt"| EX["isValid=false automatically (computed by chain)"]
  R1 --> AU["Audit: NotarizationRevoked event keeps reason and time"]
```

## 3.7 Tầng ⑥ chi tiết: hiện tại và hướng Hyperledger Fabric

### (a) Hiện tại [Đã dựng]

| Chức năng "sổ cái cấp quyền" | Cách code đang làm | Ghi chú |
|---|---|---|
| Chỉ bên được cấp quyền mới ghi | `AccessControl`: `NOTARY_ROLE`, `ADMIN_ROLE`, `ANCHOR_ROLE`; `onlyWorkflow`; `lockWorkflow` | Đây là **phân quyền ở mức hợp đồng trên mạng EVM**, **không** phải mạng cấp quyền (mọi nút đọc được toàn bộ dữ liệu) |
| Nhật ký không sửa | Sự kiện (event log) của hợp đồng | Chạy trên Hardhat cục bộ, chưa có mạng nhiều nút |
| Lưu vết nghiệp vụ | `case_events` + `GET :id/events` | Sửa được bởi người quản trị DB; không được chain bảo vệ |
| Đối soát | `reconcile`, so chữ ký CA, `PARTIES_ROOT_MISMATCH` | Luồng cũ cho `reconcile` |

### (b) Hướng Fabric — **[Giả định thiết kế], không có trong code, cần xác nhận với người hướng dẫn trước khi đưa vào luận văn như một phần "đã làm"**

Mục tiêu của việc thêm Fabric: tách **dữ liệu nghiệp vụ cần cấp quyền** (ai được đọc nhật ký kiểm toán, đối soát liên ngành) khỏi **cam kết công khai** (băm, SBT). Đề xuất mức ý tưởng:

```mermaid
flowchart LR
  subgraph Pub["Commitment chain (built, EVM)"]
    WF["NotarizationWorkflow + SBT + Anchor"]
  end
  subgraph Fab["Permissioned Fabric network [Design assumption]"]
    ORG1["Org: Department of Justice"]
    ORG2["Org: Notary organisation"]
    ORG3["Org: People's Committee / registry authority"]
    CC["Chaincode: case_events, reconciliation, access log"]
    CH["Channel 'notary-audit'; private data collection for sensitive logs"]
  end
  BE["Backend (relayer)"] -->|"commitments"| WF
  BE -->|"write audit log"| CC
  CC --- CH
  ORG1 --- CH
  ORG2 --- CH
  ORG3 --- CH
  WF -.->|"event hash for cross-anchoring"| CC
```

Điểm cần quyết định (chưa có trong tài liệu trước): (1) dữ liệu nào sang Fabric; (2) ai là tổ chức tham gia và chính sách chứng thực (endorsement); (3) có neo chéo giữa hai sổ cái hay không; (4) vì sao không dùng một mạng duy nhất. Chi phí và độ phức tạp vận hành sẽ tăng; không nên tuyên bố đã đạt "sổ cái liên minh" khi chưa dựng.

## 3.8 Bảng tổng hợp: một thao tác chạm những công nghệ nào

| Thao tác | ① DID/ZKP | ② Lưu trữ/CID | ③ Contract | ④ SBT | ⑤ Trạng thái | ⑥ Cấp quyền/kiểm toán |
|---|---|---|---|---|---|---|
| Mở hồ sơ (P2) | proof người mở | băm tài liệu (chưa lưu) | `initiateCase`, `verifyProof` | — | → `INITIATED` | role, `CaseOpened`, `case_events` |
| Vào ghế (P3) | proof riêng | — | `joinCase` | — | giữ `INITIATED` | `PartyJoined` |
| Niêm phong video (P4) | — | đoạn ghi hình băm | `recordVideoSession` | — | → `VIDEO_VERIFIED` | sự kiện |
| Lưu tài liệu (P5) | — | mã hóa, CID | — | — | — | `case_events` |
| Ký (P6) | ví + DID | ảnh mã hóa | `submitPartySignature` | — | giữ | `PartySigned` |
| Công chứng viên ký (P7) | — | — | `submitCASignature` | — | → `SIGNED_CA` | `NOTARY_ROLE`, sự kiện |
| Cấp (P8) | — | `ipfsCid` ghi vào SBT | `mintNotarization` | mint | → `NOTARIZED_MINTED`, `ACTIVE` | `NotarizationMinted` |
| Tra cứu | — | kiểm CID khi đọc tài liệu | đọc `isValid` | đọc bản ghi | đọc | so DB với chain |
| Hủy / thu hồi | — | — | `revokeNotarization` | `revoke` | → `REVOKED` | `NotarizationRevoked(lý do)` |
| Chứng thực nhẹ + neo | — | chỉ băm | `anchorBatch` (Anchor) | — | — | `BatchAnchored` |

---

# PHẦN 4. ĐIỂM CẦN XÁC NHẬN VÀ GIẢ ĐỊNH

| # | Nội dung | Loại | Việc cần làm |
|---|---|---|---|
| 1 | Hyperledger Fabric | **[Giả định thiết kế]** | Hỏi người hướng dẫn: đưa vào luận văn như đề xuất tương lai hay phải dựng một phần. Hiện không có code |
| 2 | Trạng thái `INVALID` | Lệch với yêu cầu | Code chỉ có `ACTIVE / REVOKED / EXPIRED` + `isValid`. Quyết định giữ nguyên và giải thích, hay thêm giá trị mới |
| 3 | `REJECTED` là cờ DB, không phải enum chain; nhả khóa phụ thuộc relayer có `ADMIN_ROLE` | Đã đối chiếu code | Nêu như hạn chế cùng T24; cân nhắc cấp quyền hoặc ghi rõ trong luận văn |
| 4 | IPFS | Chưa kiểm chứng | Chạy với node Kubo thật trước khi mô tả như một thành phần đã vận hành |
| 5 | Số Điều [L] của Luật Công chứng 2024 | [Cần xác nhận] | Đối chiếu văn bản gốc |
| 6 | Quan hệ BVDLCN 2025 / NĐ 13/2023 | [Cần xác nhận] | Chưa phân tích |
| 7 | Mâu thuẫn quyền xóa dữ liệu và bất biến chuỗi | Chưa giải quyết | Nêu rõ là hạn chế; "xóa khóa từng đối tượng" chưa cài |
| 8 | Thời hạn lưu hồ sơ 30/10 năm | Chưa thi hành | Chỉ ghi `retentionYears` |
| 9 | Không có HA / sao lưu | [Giả định thiết kế] | Nêu như hạn chế vận hành |
| 10 | Các case chưa dựng (C2, C5, C7–C10, C13, C15) | Ngoài phạm vi hiện tại | Xem TONG-HOP §4 |
