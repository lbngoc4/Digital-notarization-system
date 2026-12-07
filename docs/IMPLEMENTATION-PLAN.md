# Kế hoạch hoàn thiện hệ thống theo các case công chứng

> Viết cho: tác giả luận văn, để quyết định phạm vi và thứ tự làm. Dựa trên [NOTARIZATION-CASES-V2.md](NOTARIZATION-CASES-V2.md) (căn cứ pháp lý) và trạng thái code hiện tại. **GĐ 1 đã làm xong (xem mục 9); các giai đoạn còn lại chưa làm.**
>
> **Quy ước:** "ước lượng công" là ước đoán thô của tôi (S ≈ 1–2 ngày, M ≈ 3–5 ngày, L ≈ 1–2 tuần cho một người), chưa đo; dùng để so sánh tương đối, không phải cam kết. Các ô **[Quyết định]** là chỗ cần bạn chọn trước khi làm.

---

## 1. Hiện trạng code (cơ sở của kế hoạch)

| Thành phần | Hiện có | Giới hạn liên quan đến các case |
|---|---|---|
| Contract [NotarizationWorkflow.sol](../packages/smart-contracts/contracts/NotarizationWorkflow.sol) | 5 trạng thái (`INITIATED → VIDEO_VERIFIED → SIGNED_CA → NOTARIZED_MINTED`, `REVOKED`); `initiateRequest` nhận **một** proof ZKP; `activeRequestOf[docHash]`; `revokeNotarization` chỉ **admin** | Một bên; không có loại giao dịch (chỉ chuỗi `documentType`); không có bên thứ hai, chữ ký các bên, thời hạn chờ, kênh; thu hồi không theo vai |
| SBT [NotarizationSBT.sol](../packages/smart-contracts/contracts/NotarizationSBT.sol) | một token/yêu cầu, bất chuyển nhượng, `tokenURI` tự sinh JSON | Một chủ sở hữu; metadata cùng khuôn cho mọi loại |
| Backend | Module: `auth`, `identity` (VC/ZKP), `notarization`, `session` (video), `pki`, `storage`, `signaling`, `blockchain`. Thực thể: `notarization_requests`, `session` | Một bảng phẳng, một người dân; không có Party, Signature, Evidence, Notice, ExternalCheck |
| Frontend | `/citizen/{login,request,room,wallet}`, `/notary/{login,dashboard,room}`, `/verify` | Luồng cố định; danh sách loại tài liệu chỉ là nhãn |
| ZKP | Một circuit: đủ 18 tuổi, gắn ví + DID, issuer EdDSA | Đủ cho mọi case "một bên, vị thành niên"; không có thuộc tính khác |
| Chi phí (đã đo) | Cả luồng ≈ 1,31 triệu gas; `initiateRequest` ≈ 498 nghìn | Nhiều bên mà mỗi bên kiểm proof on-chain: ≈ 0,5 triệu gas/bên |

---

## 2. Mục tiêu và nguyên tắc

**Mục tiêu luận văn (cách phát biểu an toàn):** *một giao thức công chứng điện tử dùng chung, cấu hình theo loại giao dịch bằng "case profile", chứng minh trên 5 case đại diện cho các khác biệt cấu trúc của luật Việt Nam.* Không tuyên bố tuân thủ pháp luật hay có giá trị pháp lý (xem [THESIS-NOTES.md](THESIS-NOTES.md) mục 5).

**Nguyên tắc:**
1. **Luật quyết định cấu hình, code không hard-code luật.** Mỗi quy tắc pháp lý (kênh được phép, số bên, bước chờ, giấy tờ) nằm trong profile có dẫn chiếu Điều khoản, kiểm tra ở **cả backend lẫn contract** khi quy tắc mang tính chặn.
2. **Ghi trung thực phần giả lập.** Chữ ký số người dân, CSDL tài sản/hộ tịch, CA, dấu thời gian: đều giả lập, ghi rõ trong bảng "thật/giả lập".
3. **Làm ít case nhưng phủ đủ khác biệt**, mỗi case có test dương **và test âm** (hệ thống từ chối đúng).
4. **Đi từ khoảng trống chung đến case riêng:** khoảng trống chung (chữ ký các bên, nhiều bên) giải trước vì mọi case phụ thuộc.

---

## 3. Chọn case

### 3.1 Làm (5 case chính + 1 hệ quả)

| Ưu tiên | Case | Khác biệt cấu trúc mà nó chứng minh | Căn cứ |
|---|---|---|---|
| 1 | **POA — Hợp đồng ủy quyền** (C3) | 2 bên bất đối xứng; **chứng nhận hai đợt** (bên ủy quyền, rồi bên nhận ủy quyền, có thể khác nơi); thu hồi bởi đúng bên | Luật CC Điều 57, 53 |
| 2 | **REAL_ESTATE_SALE — Mua bán bất động sản** (C1) | ≥ 2 bên (+ vợ/chồng); **kiểm tra ngoài** (tài sản, ngăn chặn); một tài sản một công chứng hiệu lực; ký từng trang | Điều 42, 44, 66 |
| 3 | **WILL — Di chúc** (C4) | **kênh bị cấm** (trực tuyến); một bên **không ủy quyền**; nội dung kín; từ chối khi nghi cưỡng ép; hạn 3 tháng ca nguy cấp | Luật CC Điều 58; NĐ104 Điều 48(2) |
| 4 | **INHERITANCE_DIVISION — Phân chia di sản** (C6) | **bước chờ niêm yết 15 ngày** có sự kiện ngoài (xác nhận UBND, khiếu nại → tạm dừng); mọi người thừa kế cùng ký | Luật CC Điều 59; NĐ104 Điều 44 |
| 5 | **CERTIFIED_COPY / SIGNATURE_CERT — Chứng thực nhẹ** (C11, C12) | **luồng nhẹ**: không soạn thảo, ghi sổ theo năm, **không mint SBT đầy đủ**; và quy tắc **chặn chứng thực chữ ký cho giao dịch** | NĐ23 Điều 20, 24, 25; NĐ280 |
| hệ quả | **Vòng đời** (C14): sửa/hủy bởi **tất cả người đã ký**, sửa lỗi kỹ thuật, cấp bản sao có điều kiện | Văn bản sửa/hủy là **bản đính kèm** luôn hiện cùng bản gốc | Luật CC Điều 52, 53, 69; NĐ104 Điều 47(5)(6) |

### 3.2 Không làm (nêu là hướng mở rộng, cùng khuôn profile)
C2 thế chấp, C4 gửi giữ/công bố di chúc (C5), C7 từ chối di sản, C8 tài sản vợ chồng, C9 động sản, C10 doanh nghiệp, C13 chữ ký người dịch, C15 chứng thực giao dịch (ngoài phạm vi công chứng viên). Mỗi cái chỉ cần thêm một profile nếu khung đã đúng; C5 (khóa theo sự kiện) cần cơ chế khóa chưa có, nên để sau.

### 3.3 Bỏ ngay
- Nhãn `MARRIAGE_CERTIFICATE` (không phải đối tượng công chứng giao dịch).
- Hành vi `WILL` chạy kênh trực tuyến (trái Điều 48(2) NĐ104).

---

## 4. Thiết kế mục tiêu

### 4.1 Case profile (cấu hình, có phiên bản)

Một profile là dữ liệu, **băm lên chain** khi đăng ký để có bằng chứng "case này chạy theo quy tắc phiên bản X".

```
CaseProfile {
  id, version
  legalBasis[]             // "Luật CC 2024 Đ58", "NĐ104 Đ48(2)", ...
  channels[]               // IN_PERSON | E_DIRECT | E_REMOTE
  parties[]                // { role, min, max, requiredProof, canBeRepresented }
  requiredDocuments[]      // theo Điều 42(1); đánh dấu "khai thác được từ CSDL"
  externalChecks[]         // ASSET_REGISTRY | DEATH_CERT | KINSHIP | ...
  steps[]                  // thứ tự, bước tùy chọn, bước chờ {NOTICE_PERIOD, 15d}
  signing                  // PARALLEL | SEQUENTIAL_ASYNC | SINGLE
  signPerPage              // true/false
  witnessRule / interpreterRule
  videoPolicy              // BẮT BUỘC? tách phiên riêng từng bên?
  evidencePhotoRequired    // ảnh người ký (Điều 46 NĐ104)
  output                   // FULL_CERT (SBT) | LIGHT_RECORD (sổ, hash trong lô)
  publicMetadata           // trường được công khai (di chúc: tối thiểu)
  revocation               // ai được thu hồi / sửa: ALL_SIGNERS | ISSUER | COURT
  retentionYears           // 30 (BĐS) | 10 (khác); di chúc [Chưa có]
}
```

### 4.2 Mô hình dữ liệu (backend)

Thay bảng phẳng `notarization_requests` bằng nhóm bảng; **giữ migration cũ**, thêm migration mới, ánh xạ dữ liệu cũ vào profile `LEGACY_SINGLE`.

| Bảng | Vai trò | Trường chính |
|---|---|---|
| `case` | một hồ sơ | `id, profileId, profileVersion, channel, state, assetRef, createdAt, effectiveAt, certificateNumber, onChainId, docHash, docCid` |
| `case_party` | một bên (nhiều dòng/case) | `caseId, role, did, address, zkpProof, commitment, joinedAt, status` |
| `case_signature` | chữ ký **của bên** vào nội dung | `partyId, docHash, scheme, signature, signedAt, pageHashes[]` |
| `case_evidence` | ảnh người ký, video, ảnh nhân chứng | `caseId, partyId?, kind (PHOTO/VIDEO), hash, cid, capturedAt` |
| `case_check` | kết quả kiểm tra ngoài | `caseId, kind, source, result, evidenceRef, checkedAt` (nguồn **giả lập**, ghi rõ) |
| `case_notice` | niêm yết | `caseId, location, startsAt, endsAt, confirmedAt, complaintRef` |
| `case_event` | nhật ký (append-only) | `caseId, actor, type, payload, at` |
| `case_link` | quan hệ giữa hồ sơ | `fromCaseId, toCaseId, kind (AMENDS/CORRECTS/REVOKES/REPLACES)` |
| `notary_org` | tổ chức hành nghề | `id, name, orgCertificate` (chữ ký thứ hai theo Điều 64 Luật CC) |
| `register_entry` | sổ công chứng/chứng thực | `year, bookNo, seq, kindCode, caseId` (mở rộng `certificateNumber` hiện có) |

### 4.3 Máy trạng thái (tổng quát hóa)

Các trạng thái chung (profile quyết định bước nào áp dụng):

`DRAFT → PARTIES_JOINING → REVIEW (kiểm tra hồ sơ, tra ngoài) → [NOTICE_PERIOD] → READY_TO_SIGN → SIGNING (từng bên, đủ bên) → NOTARY_SEALED (CCV ký + tổ chức ký + dấu thời gian) → ISSUED → (AMENDED | REVOKED)`  
Nhánh: `REJECTED` (từ chối có lý do, Điều 42(2)), `ON_HOLD` (tạm dừng khi có khiếu nại, Điều 44(6) NĐ104), `EXPIRED` (di chúc nguy cấp quá 3 tháng, Điều 58(3)).

So với hiện tại: `INITIATED≈PARTIES_JOINING`, `VIDEO_VERIFIED≈SIGNING`, `SIGNED_CA≈NOTARY_SEALED`, `NOTARIZED_MINTED≈ISSUED`.

### 4.4 Thay đổi hợp đồng thông minh

| # | Thay đổi | Lý do (case) | Ghi chú |
|---|---|---|---|
| S1 | `profileId` + `profileHash` trong `NotarizationRequest`; contract giữ **sổ đăng ký profile** (admin đăng ký, băm) | mọi case | Chứng minh "quy tắc nào đã áp dụng" |
| S2 | **Kênh** (`channel`) lưu on-chain; `require(channel allowed by profile)`; WILL cấm `E_REMOTE` | WILL | Chặn ở lớp quy tắc cứng, có test âm |
| S3 | **Nhiều bên:** `joinRequest(requestId, role, proof…)` mỗi bên kiểm proof; trạng thái `PARTIES_JOINING` đến khi đủ số bên tối thiểu của profile | POA, SALE, INHERITANCE | ≈ 0,5 triệu gas/bên **[Quyết định 3]** |
| S4 | **Chữ ký bên:** `submitPartySignature(requestId, partyIdx, sig)` theo EIP-712 trên `docHash`; chỉ ví của bên đó ký được; mint chỉ khi **mọi bên đã ký** | mọi case nhiều bên | Giả lập chữ ký số theo Điều 50 NĐ104 bằng chữ ký ví (ghi rõ) |
| S5 | **Bước chờ:** `noticeStart`, `noticeEnd`, `confirmNotice(requestId)` (vai oracle/UBND giả lập), `raiseComplaint(requestId)` → `ON_HOLD`; `proceed` chỉ sau `noticeEnd` và không có khiếu nại | INHERITANCE | Thời gian lấy từ `block.timestamp` |
| S6 | **Khóa theo tài sản:** `activeRequestOf` đổi khóa từ `docHash` sang `assetKey` (băm định danh tài sản) khi profile có `assetRef` | SALE | Một tài sản một công chứng hiệu lực đúng nghĩa |
| S7 | **Thu hồi/sửa theo vai:** `proposeAmendment` + `approveAmendment` mọi người đã ký; `REPLACES`/`AMENDS` liên kết, **không sửa bản gốc**; admin chỉ thu hồi theo quyết định tòa (có tham chiếu) | vòng đời, POA | Khớp Điều 53 Luật CC, Điều 47(6) NĐ104 |
| S8 | **Hạn hiệu lực:** `expiresAt` (ủy quyền có hạn; di chúc nguy cấp 3 tháng) | POA, WILL | `isValid()` tính theo thời gian |
| S9 | **Chữ ký thứ hai phía công chứng:** `orgSignature` (tổ chức) bên cạnh `notaryDid` | mọi case | Điều 64 Luật CC; off-chain kiểm, hash on-chain |
| S10 | **Chứng nhận nhẹ:** `anchorBatch(merkleRoot, count)` cho CERTIFIED_COPY, không mint SBT | CERTIFIED | Giảm gas; mỗi bản sao có Merkle proof |
| S11 | **SBT metadata theo profile:** `publicMetadata` chỉ gồm trường được phép; di chúc: không lộ bên, tài sản | WILL | Sửa `tokenURI` |
| S12 | Giữ nguyên: pause, admin hai bước, SBT bất chuyển nhượng, `REVOKED` | — | Không phá vỡ test hiện có |

**Quyết định thiết kế quan trọng:** **một SBT cho một hồ sơ** (chủ sở hữu = bên khởi tạo; danh sách bên ghi trong record bằng `partiesRoot` Merkle), thay vì mint cho từng bên (nhân gas theo số bên và phơi bày danh sách bên). **[Quyết định 4]**

### 4.5 Thay đổi quy trình backend

| Module | Thay đổi |
|---|---|
| `notarization` | Tách thành `case` (vòng đời) + `profile` (đăng ký, kiểm tra quy tắc) + `signing` (chữ ký bên, từng trang) + `notice` + `checks` (ExternalCheck giả lập) + `amendment`. Controller mới theo hành động: `join`, `check`, `notice/confirm`, `sign`, `seal`, `issue`, `amend`, `reject` |
| `identity` | Cho phép nhiều bên mỗi bên một proof; giữ circuit tuổi (đủ cho mọi case trong phạm vi); chuẩn bị giao diện "nguồn dữ liệu được khai thác" (Điều 42(1) Luật CC, Điều 9(8)(9) NĐ280) |
| `session` | **Phiên theo bên** (không chỉ theo yêu cầu); **chụp ảnh khoảnh khắc ký** (Điều 46 NĐ104: ảnh bắt buộc, video tùy chọn); vai `WITNESS`, `INTERPRETER` |
| `pki` | Thêm **chứng thư tổ chức** (chữ ký thứ hai) và **dấu thời gian giả lập** kiểu RFC 3161 (ghi rõ giả lập) |
| `storage` | Chính sách lưu theo profile (`retentionYears`); chuẩn bị khóa theo sự kiện (chỉ thiết kế, chưa làm) |
| `auth` | Vai `ORG`, `WITNESS`, `UBND_ORACLE` (giả lập, chỉ cho `notice/confirm`) |
| `blockchain` | Bao gói các hàm S1–S11; đối soát (`reconcile`) mở rộng cho nhiều bên |

### 4.6 Thay đổi giao diện

| Màn hình | Thay đổi |
|---|---|
| `/citizen/request` | Chọn **loại giao dịch** (profile) → form động theo profile (bên, giấy tờ, kênh); **không còn "Document type" nhãn tự do** |
| `/citizen/room` | Người dân **đọc nội dung**, **ký từng trang** (chữ ký ví EIP-712), thấy trạng thái các bên khác |
| `/notary/dashboard` | Lọc theo profile/trạng thái; hàng đợi **kiểm tra hồ sơ**, **niêm yết đang chờ**, **tạm dừng** |
| `/notary/room` | Bảng kiểm tra theo profile (từ `requiredDocuments`, `externalChecks`); nút **từ chối + lý do**; **kiểm tra tự nguyện/năng lực** là mục bắt buộc có ghi nhận |
| `/verify` | Hiển thị theo `publicMetadata`; hiển thị **bản sửa/hủy đính kèm** cùng bản gốc; QR |
| Mới: `/notice/[id]` | Trang niêm yết giả lập UBND (xem, nộp khiếu nại) cho INHERITANCE |

---

## 5. Lộ trình theo giai đoạn

Mỗi giai đoạn **kết thúc ở trạng thái chạy được và có test**, để luận văn luôn có bản dùng được.

| GĐ | Nội dung | Deliverable | Test âm điển hình | Công |
|---|---|---|---|---|
| **0 — Dọn nền** | Bỏ `MARRIAGE_CERTIFICATE`; chặn `WILL` ở kênh trực tuyến (tạm bằng cấu hình cứng); đổi tên "document type" thành "loại giao dịch"; ghi mục "pháp lý" vào README theo [NOTARIZATION-CASES-V2.md](NOTARIZATION-CASES-V2.md) | Không đổi kiến trúc | WILL qua kênh từ xa bị từ chối | S |
| **1 — Khung profile + nhiều bên** | S1, S3, S4 (+ bảng `case_party`, `case_signature`, `case_event`); profile đăng ký; **POA** end-to-end (hai bên, ký nối tiếp, hạn hiệu lực S8) | POA chạy; luồng cũ chuyển thành profile `LEGACY_SINGLE` | Mint khi thiếu chữ ký một bên; bên không có trong danh sách ký | **L** |
| **2 — Chữ ký công chứng đầy đủ** | S9 (tổ chức), dấu thời gian giả lập, ảnh người ký (`case_evidence`), từ chối có lý do, gửi bản điện tử (email giả lập), QR | Bản chứng nhận có đủ phần theo Điều 52 NĐ104 (phần mô phỏng được) | Hiệu lực khi chỉ có một chữ ký (CCV mà không có tổ chức) bị từ chối | M |
| **3 — SALE** | S6 (khóa theo tài sản), `case_check` + `AssetRegistryMock` (tình trạng/ngăn chặn/thế chấp), ký từng trang | Mua bán BĐS, có trường hợp tài sản bị ngăn chặn | Tài sản bị ngăn chặn bị từ chối; hai công chứng cùng tài sản bị chặn (đổi `docHash`, vẫn cùng tài sản) | M–L |
| **4 — WILL** | S2 (kênh chặn on-chain), S11 (metadata kín), từ chối khi nghi cưỡng ép (mục kiểm tra bắt buộc), vai `WITNESS`, hạn 3 tháng (S8) | Di chúc chạy ở `IN_PERSON/E_DIRECT`; `E_REMOTE` bị chặn | Gọi trực tuyến bị revert on-chain; nhân chứng vắng mặt khi bắt buộc | M |
| **5 — INHERITANCE** | S5 (bước chờ, khiếu nại, tạm dừng), `case_notice`, trang `/notice/[id]`, `UBND_ORACLE` giả lập, hồ sơ chứng tử giả lập | Phân chia di sản có niêm yết 15 ngày | Công chứng **trước khi hết 15 ngày** bị chặn; khiếu nại giữa chừng → `ON_HOLD`; thiếu một người thừa kế ký | **L** |
| **6 — CERTIFIED + vòng đời** | S10 (lô), `register_entry`, luồng nhẹ; chặn chứng thực chữ ký cho giao dịch; S7 (sửa/hủy bởi tất cả người đã ký), sửa lỗi kỹ thuật, cấp bản sao có điều kiện | Chứng thực nhẹ + sửa/hủy | Hủy bởi một bên là bị chặn; chứng thực chữ ký cho hợp đồng bị chặn | M–L |
| **7 — Đánh giá và viết** | Bộ kịch bản E2E âm/dương cho 5 case; đo gas theo case và theo số bên; cập nhật `THESIS-NOTES` (bảng thật/giả lập, mô hình đe dọa mới) | Chương đánh giá | — | M |

**Tổng ước lượng thô:** vài tuần cho một người làm toàn thời gian; GĐ 1 và GĐ 5 là hai khối rủi ro lớn nhất (đổi dữ liệu và contract; bước chờ có sự kiện ngoài).

**Thứ tự có thể cắt:** nếu thiếu thời gian, giữ **GĐ 0–1, 4, 5** (POA, WILL, INHERITANCE đã đủ ba mẫu quy trình khác nhau: ký nối tiếp, chặn kênh, bước chờ) và rút GĐ 3, 6 xuống phần thiết kế. Không nên cắt GĐ 1 và 2 vì mọi case dựa trên chúng.

---

## 6. Mô hình đe dọa và phần "thật/giả lập" sau thay đổi

**Thêm vào bảng thật/giả lập** (THESIS-NOTES mục 2):

| Thành phần mới | Trạng thái |
|---|---|
| Profile, máy trạng thái, kiểm tra kênh, bước chờ, khóa theo tài sản, nhiều bên | **[Thật]** (code + test) |
| Chữ ký bên bằng EIP-712 | **[Thật]** (mật mã) / **[Giả lập]** (không phải chữ ký số theo luật, Điều 50 NĐ104) |
| `AssetRegistryMock`, xác nhận hộ tịch, `UBND_ORACLE` | **[Giả lập]** |
| Chữ ký tổ chức, dấu thời gian | **[Giả lập]** (CA và TSA tự sinh) |
| Mô hình "trực tuyến" | **[Giả lập]**: Điều 53 NĐ104 là cầu giữa các công chứng viên tại các điểm cầu; hệ thống mô phỏng một công chứng viên **[Quyết định 1]** |

**Mối đe dọa mới cần phân tích (thêm T20…):** một bên bị ép ký (phiên riêng, câu hỏi tự nguyện); một người thừa kế bị bỏ sót (danh sách phải đủ, khiếu nại); oracle giả lập bị lạm dụng (giả xác nhận niêm yết); lách kênh cấm (đổi `channel` sau khi tạo); sửa/hủy một bên; liên kết người dùng qua nhiều case (commitment ổn định, đã có trong T15).

---

## 7. Các điểm cần bạn quyết định trước khi làm

| # | Quyết định | Lựa chọn | Khuyến nghị của tôi |
|---|---|---|---|
| **1** | **Mô hình kênh.** Luật: điện tử **trực tiếp** (các bên có mặt tại tổ chức) hoặc **trực tuyến qua điểm cầu của các công chứng viên** (Điều 53 NĐ104). Hệ thống hiện: người dân ở nhà, một công chứng viên. | (a) Giữ mô hình hiện tại, ghi rõ "đơn giản hóa Điều 53"; (b) Thêm kênh `E_DIRECT` (người dân ngồi tại văn phòng, dùng máy của tổ chức) và `E_REMOTE` mô phỏng điểm cầu (mỗi bên một công chứng viên); (c) chỉ `E_DIRECT` | **(a) cho tất cả case + (c) làm kênh chuẩn cho WILL và chứng thực nhẹ.** (b) quá nặng cho phạm vi luận văn; nêu là hướng mở rộng |
| **2** | **Chữ ký số người dân:** giữ chữ ký ví EIP-712 và ghi giả lập, hay mô phỏng chứng thư số cấp qua VNeID (Điều 50(2) NĐ104)? | giữ ví / mô phỏng CA cấp tức thời | **Giữ ví EIP-712**, ghi rõ giả lập. Mô phỏng CA cấp tức thời có thể làm ở GĐ 2 nếu còn thời gian |
| **3** | **Kiểm proof ZKP mỗi bên on-chain** (≈ 0,5 triệu gas/bên) hay chỉ ở backend và ghi commitment on-chain | on-chain mỗi bên / chỉ bên khởi tạo on-chain | **On-chain mọi bên** cho thesis (tính toàn vẹn quan trọng hơn gas); đo và công bố gas theo số bên |
| **4** | **SBT một hồ sơ hay mỗi bên** | một / nhiều | **Một SBT mỗi hồ sơ**, `partiesRoot` |
| **5** | **Phạm vi case:** 5 case chính (khuyến nghị) hay thu hẹp còn 3 (POA, WILL, INHERITANCE) | 5 / 3 | 5 nếu có đủ thời gian; **3 là mức tối thiểu có giá trị** |
| **6** | **Có làm khảo sát/phỏng vấn công chứng viên** trước GĐ 3 để xác nhận bước thực tế | có / không | **Có** (xem NOTARIZATION-CASES-V2 mục 7); ít nhất xác nhận hai điểm văn bản không nói rõ: phân chia di sản trực tuyến có được không; một bên trực tuyến một mình tại nhà có được không |

---

## 8. Việc không làm trong kế hoạch này (để khỏi hiểu nhầm)

- Không tích hợp VNeID, CA, CSDL quốc gia thật.
- Không kiểm tra sống/so khớp khuôn mặt.
- Không xử lý lưu trữ lâu dài theo luật (30/10 năm) ngoài ghi chính sách.
- Không có chứng thực giao dịch ở UBND (C15), không làm chữ ký người dịch (C13), không làm gửi giữ/công bố di chúc (C5).
- Không audit hợp đồng; không triển khai mạng thật.

---

## 9. Kết quả GĐ 1 (khung profile + nhiều bên + POA)

**Đã làm:** S1 (sổ đăng ký profile, băm quy tắc on-chain), S3 (nhiều bên, mỗi bên một proof), S4 (chữ ký EIP-712 của từng bên), S8 (hạn hiệu lực). S7 và S9 chưa làm. Luồng cũ giữ nguyên, nay là profile dựng sẵn `LEGACY_SINGLE`.

| Thành phần | Thay đổi |
|---|---|
| Contract | `registerProfile`, `initiateCase`, `joinCase`, `submitPartySignature`, `isValid`, `getParties`; `partiesRoot` (Merkle) tính khi mint; lỗi mới dùng custom error (cần để contract còn dưới giới hạn 24 576 byte: hiện 23 230) |
| Backend | `modules/cases` (profile, dịch vụ, controller `/api/cases/*`), 4 bảng mới `cases`, `case_parties`, `case_signatures`, `case_events` (migration mới, luồng cũ giữ nguyên bảng), phòng video **theo từng bên**, số chứng nhận dùng chung không gian `CC-<năm>-<số>` với luồng cũ |
| Frontend | `/citizen/case/new`, `/citizen/case/[id]/join`, `/citizen/case/[id]` (đọc tài liệu, ký bằng ví), `/notary/case/[id]`, hàng đợi trên dashboard, `/verify` hiển thị vai trò + hạn |
| Kiểm thử | contract 53 test (24 mới); backend 164 test (40 mới); E2E luồng cũ + E2E POA hai bên với chuỗi, proof và ví thật |

**Chi phí gas đo được (hai bên, POA):** mở ca ≈ 843 nghìn, bên thứ hai tham gia ≈ 382 nghìn, video ≈ 152 nghìn, mỗi chữ ký bên ≈ 67 nghìn, chữ ký công chứng ≈ 137 nghìn, mint ≈ 485 nghìn; **tổng ≈ 2,13 triệu** (luồng một bên cũ ≈ 1,31 triệu). Ước lượng ban đầu "≈ 0,5 triệu/bên" đúng cho riêng bước kiểm proof; phần còn lại là lưu danh sách bên và profile.

**Khác với kế hoạch (ghi rõ để khỏi hiểu nhầm):**
1. **Danh sách bên được cố định ngay khi mở ca** (contract giữ danh sách ví được mời, `joinCase` chỉ nhận ví trong danh sách). Kế hoạch ban đầu cho bất kỳ ai có proof hợp lệ tham gia; như vậy người lạ chiếm được chỗ của bên được mời.
2. **Không thêm trạng thái mới vào enum**: `INITIATED` = đang chờ tham gia, `VIDEO_VERIFIED` = đang ký (bên ký theo thứ tự rồi công chứng viên ký). Giữ nguyên số thứ tự trạng thái nên test cũ không đổi.
3. **Phiên video theo bên** (mỗi bên một phòng với công chứng viên; một hash tổng hợp lên chain). Đây là cách làm khớp với tín hiệu 1-1 hiện có, chưa phải cuộc gọi nhiều người cùng lúc.
4. **Chặn kênh (S2), bước chờ (S5), khóa theo tài sản (S6), chữ ký tổ chức (S9)** chưa làm (các GĐ sau). `channels` đã nằm trong profile và trong hash nhưng chưa được thực thi.
5. **`partiesRoot` chưa được đưa vào metadata SBT** (SBT không đổi); nó nằm trong bản ghi của luồng và trong chữ ký công chứng viên. Chứng minh một người thuộc ca cần thêm API Merkle proof (chưa làm).

**Hạn chế đã biết (cần nói thẳng trong luận văn):**
- **Một người chiếm hai chỗ.** Cam kết danh tính là `Poseidon(citizenId, secret)` với `secret` do người dùng chọn. Contract chỉ chặn được hai chỗ dùng *cùng* cam kết; một người dùng hai `secret` khác nhau với hai ví vẫn lọt. Chặn được cần dấu định danh không phụ thuộc `secret` (ví dụ `Poseidon(citizenId, caseId)` làm tín hiệu công khai), tức là **đổi mạch và chạy lại thiết lập tin cậy**. Chưa làm.
- **SBT lộ DID của bên mở ca** (bản ghi `citizenDid` có sẵn từ thiết kế cũ); danh sách các bên khác thì không công khai (chỉ vai trò và đã ký hay chưa).
- **Giao diện mới chỉ được kiểm tra bằng typecheck và `next build`**, chưa thao tác thử trên trình duyệt (cuộc gọi video và ví thật). Luồng tương ứng ở backend được kiểm bằng E2E.
- Đối soát (`reconcile`) mới chỉ bảo đảm yêu cầu của ca không bị báo "mồ côi"; chưa so sánh trạng thái từng ca với chain.
- GĐ 0 đã làm: bỏ `MARRIAGE_CERTIFICATE` khỏi danh sách chọn; backend từ chối `WILL`, `DI_CHUC`, `MARRIAGE_CERTIFICATE` ở kênh trực tuyến (400, trước khi tiêu nonce). Nhãn hiển thị cũ trong `labels.ts` giữ lại để đọc được bản ghi cũ.

---

## 10. Kết quả GĐ 2 (chữ ký công chứng đầy đủ)

**Đã làm (chỉ cho luồng `cases`; luồng một người cũ giữ nguyên):**

| Mục | Cách làm |
|---|---|
| Chữ ký thứ hai của tổ chức (S9) | Mỗi văn phòng công chứng có chứng thư riêng do CA cấp, khóa giữ tách khỏi công chứng viên. Trước hết **tổ chức đóng dấu** trên (requestId, docHash, profileHash, partiesRoot); sau đó **chữ ký công chứng viên cam kết vào dấu đó** (`orgSealHash` nằm trong payload được ký). Vì chữ ký công chứng viên đã nằm on-chain nên không thể thay dấu tổ chức mà không bị phát hiện. |
| Dấu thời gian | TSA giả lập kiểu RFC 3161: chứng thư riêng (EKU timeStamping), ký (digest = sha256 chữ ký công chứng viên, thời điểm, số seri). Kiểm: chuỗi chứng thư, chữ ký, digest khớp, không sớm hơn chữ ký được đóng dấu, không ở tương lai. |
| Hiệu lực cần cả hai chữ ký | `/verify` đánh dấu **không hợp lệ** nếu thiếu dấu tổ chức, thiếu dấu thời gian, hoặc chữ ký công chứng viên không cam kết đúng dấu đó. Mint bị chặn nếu thiếu một trong hai. |
| Ảnh người ký (Điều 46 NĐ104) | Bảng `case_evidence`. Mỗi bên phải gửi ảnh JPEG/PNG (≤ 3 MB, **nhận dạng bằng byte đầu**, không tin Content-Type) trước khi ký; chụp lại được đến khi ký; lưu mã hóa. Công chứng viên xem ảnh mọi bên, bên chỉ xem ảnh của mình. |
| Từ chối có lý do (Điều 42(2)) | `POST /cases/:id/reject` (cần lý do ≥ 10 ký tự); ca dừng, bên thấy lý do; mọi bước sau trả 409; không từ chối được ca đã cấp. |
| Gửi bản điện tử | **Giả lập**: sau mint ghi sự kiện `CERTIFICATE_DELIVERED` cho từng bên (số chứng nhận + liên kết xác minh). Không có email thật vì hệ thống không giữ email của người dân. |
| QR | Trang xác minh và trang hồ sơ hiện mã QR trỏ tới `/verify?q=<số>`. Thêm phụ thuộc `qrcode` cho frontend. |

**Kiểm thử:** backend jest 182 (thêm 15: PKI 4, case.service 11 mới); E2E POA có thêm 12 kiểm tra (ảnh, dấu tổ chức, dấu thời gian, giao nhận, từ chối); frontend `tsc` và `next build` qua. Contract **không đổi** (hardhat vẫn 53 test).

**Lệch so với kế hoạch / hạn chế:**
- **Dấu tổ chức và dấu thời gian chưa neo thẳng trên chain** (hợp đồng đã sát giới hạn 24 576 byte). Chúng được ràng buộc gián tiếp: chữ ký công chứng viên on-chain chứa `orgSealHash`, nhưng **dấu thời gian không nằm trong chữ ký đó**. Muốn neo riêng cần thêm một trường hash vào hợp đồng.
- **Từ chối không có hàm hủy on-chain**: yêu cầu vẫn mở trên chain (khóa `docHash` còn hiệu lực); chỉ đóng ở backend. Hợp đồng chưa có `cancel`.
- **Mỗi công chứng viên là một "tổ chức"** (`did:org:<id>`), chưa có khái niệm văn phòng nhiều công chứng viên.
- **Ca đã mint trước GĐ 2** không có dấu tổ chức nên sẽ báo không hợp lệ ở bước xác minh (chỉ ảnh hưởng dữ liệu dev).
- Ảnh khoảnh khắc ký là **ảnh tải lên/chụp bằng input**, chưa có kiểm tra "sống" (liveness) hay chụp trong cuộc gọi.
- Chưa thử giao diện mới trên trình duyệt (chụp ảnh, QR).

---

## 11. Kết quả GĐ 3 (mua bán bất động sản)

**Đã làm:** profile `REAL_ESTATE_SALE@1` (bên bán 1–2 người, bên mua 1–2 người, ký song song, ký từng trang, lưu 30 năm) và các cơ chế đi kèm.

| Mục | Cách làm |
|---|---|
| Khóa theo tài sản (S6) | Hợp đồng: `initiateCase` nhận thêm `assetKey` (băm `LAND:<số>`); `activeRequestOfAsset` chặn mở ca thứ hai trên cùng tài sản **dù đổi `docHash`** (lỗi `AssetAlreadyInUse`), `revokeNotarization` giải phóng. 54 test hardhat (thêm 1). Kích thước 23 490 byte (giới hạn 24 576). |
| Kiểm tra ngoài | `AssetRegistryService` **giả lập**: đọc tệp JSON mỗi lần tra (có 4 tài sản mẫu). Trả về `CLEAR`, `RESTRAINED` (ngăn chặn), `MORTGAGED` (thế chấp) hoặc không tồn tại; kiểm tra chủ sở hữu theo DID. Mỗi câu trả lời lưu ở bảng `case_checks`. |
| Thời điểm tra | Lúc mở ca (bên mở), lúc mỗi bên bán vào ca, và **tự tra lại trước khi công chứng viên ký** (tài sản có thể bị ngăn chặn giữa chừng). Công chứng viên cũng bấm tra tay được (`POST /cases/:id/checks`). Khi đã đủ người, **mọi đồng sở hữu ghi trong sổ phải có mặt** trong danh sách bên bán (không bỏ sót vợ/chồng đồng sở hữu). |
| Ký từng trang | Khi lưu tài liệu, server cắt PDF thành từng trang (ảnh = một trang) và băm từng trang. Mỗi bên ký thêm một thông điệp EIP-712 `PagesAck` chứa **danh sách băm các trang**; thiếu hoặc ký thiếu trang thì bị từ chối. Giao diện bắt đánh dấu đã đọc từng trang. |
| Từ chối giải phóng khóa | `reject` giờ gọi `revokeNotarization` nếu relayer là admin: giải phóng khóa tài liệu và tài sản trên chain, ca có thể mở lại. (Cũng khắc phục hạn chế "không hủy được on-chain" của GĐ 2 khi relayer là admin.) |
| Giao diện | Form mở ca có ô tài sản và nút "thêm bên"; trang người dân có danh sách trang cần xác nhận; trang công chứng viên có bảng kết quả tra sổ; trang xác minh công khai chỉ hiện "đã tra sổ" và số trang đã xác nhận, **không lộ mã tài sản**. |

**Kiểm thử:** backend jest 198 (thêm 16); E2E có thêm `e2e-sale.ts` với 31 kiểm tra (tài sản bị ngăn chặn/thế chấp/không có/không phải chủ sở hữu bị từ chối; hai tài liệu cùng tài sản bị chặn; khóa tài sản on-chain; ký thiếu trang bị từ chối; lệnh ngăn chặn đến giữa chừng chặn bước ký; từ chối giải phóng khóa on-chain); `next build` qua.

**Lệch kế hoạch / hạn chế:**
- **Vợ/chồng** không phải vai riêng: là chỗ bán thứ hai (`SELLER` tối đa 2), vì hợp đồng bắt mỗi vai tối thiểu 1 người. Chưa kiểm tra giấy tờ hôn nhân.
- **Khóa tài sản do backend quyết định có áp dụng hay không** (profile khai `assetRef`, backend truyền `assetKey`); hợp đồng chỉ khóa khi nhận khóa khác 0. Muốn ép trên chain cần cờ trong profile đăng ký.
- **Mã tài sản không nằm trong chữ ký ví của người mở ca** (chữ ký chỉ gồm ví, DID, `docHash`, loại giao dịch).
- **Từ chối chỉ giải phóng khóa khi relayer là admin**; nếu không, khóa còn cho tới khi admin thu hồi.
- Tài sản mẫu có **danh sách chủ sở hữu rỗng** (sổ giả lập không biết chủ): kết quả ghi là `OWNER_UNVERIFIED`, không phải `CLEAR`. Chỉ khi sổ có chủ thì mới kiểm.
- Băm trang là băm **bản PDF một trang do server tạo lại** lúc lưu, nên bên thứ ba không tự tái tạo được từ tệp gốc nếu không dùng cùng thư viện; chứng cứ nằm ở chỗ chữ ký ví của từng bên cam kết đúng danh sách này.
- **Ca còn mở** ở GĐ 2/3 trên chain sau khi bị từ chối bởi relayer không phải admin vẫn khóa tài liệu.
- Giao diện mới chưa thử trên trình duyệt.

---

## 12. Kết quả GĐ 4 (di chúc)

**Đã làm:** profile `WILL@1` (người lập di chúc 1 người, người làm chứng 0–2 người, ký nối tiếp, kênh `IN_PERSON`/`E_DIRECT`, bản ghi kín) và các cơ chế đi kèm.

| Mục | Cách làm |
|---|---|
| Kênh chặn on-chain (S2) | Hợp đồng: profile đăng ký thêm mặt nạ kênh (`channels`), `initiateCase` nhận `channel` (0 trực tiếp, 1 điện tử tại văn phòng, 2 từ xa) và **revert `ChannelNotAllowed`** nếu profile không cho; kênh được lưu trong `caseInfo`. Kiểm tra làm **trước** mọi thứ khác nên gọi thẳng hợp đồng bằng bằng chứng rỗng vẫn bị chặn (E2E kiểm đúng điều này). Backend cũng báo lỗi sớm (400). Sổ bán BĐS cũng bị chặn từ xa theo cùng cơ chế. |
| Vai tùy chọn | Hợp đồng nay cho vai có `min = 0` (chỉ cần `max ≥ 1`): người làm chứng có thể có hoặc không. Test cũ "min = 0 bị từ chối" đổi thành "max = 0 bị từ chối". |
| Nhân chứng | Người mở ca tích "cần người làm chứng" (`needsWitness`): backend từ chối nếu không có chỗ `WITNESS`. Người làm chứng vào ca bằng chứng minh tuổi như mọi bên, ký **sau** người lập di chúc (ký nối tiếp, hợp đồng ép thứ tự). |
| Hạn 3 tháng (S8) | Cờ `urgent` (người lập di chúc nguy kịch): hạn hiệu lực cố định 90 ngày (`urgentValidityDays`), ghi on-chain bằng `expiresAt`; không cho kèm ngày hết hạn riêng; profile không có thủ tục khẩn thì từ chối. Di chúc thường không có hạn. |
| Công chứng viên xác nhận (từ chối khi nghi cưỡng ép) | `POST /cases/:id/attest` với `CAPACITY` (minh mẫn) và `FREE_WILL` (tự nguyện). **Không ký được nếu thiếu một trong hai.** Trả lời "không" **từ chối ca** kèm lý do bắt buộc (≥ 10 ký tự), giải phóng khóa như `reject`. Lưu ở `case_checks` (nguồn `NOTARY`). Sau khi đã ký thì không ghi thêm được. |
| Bản ghi kín (S11) | Profile `sealedRecord`: hợp đồng ghi vào SBT `documentType = "SEALED"` và `citizenDid = ""`; trang xác minh công khai không trả loại giao dịch, DID, vị trí tài liệu, danh sách bên, mã profile, video; chỉ trả số bên, hạn, kênh, cờ khẩn. Chứng thực chữ ký, dấu tổ chức, dấu thời gian vẫn kiểm đủ. |
| Giao diện | Form mở ca: chọn kênh (theo profile), ô khẩn, ô cần người làm chứng; trang công chứng viên: bảng "xác nhận trước khi ký" với nút Xác nhận / Không đạt (mở ô nhập lý do); trang xác minh hiện "Confidential" cho di chúc. |

**Kiểm thử:** hardhat 57 (thêm 3: kênh, vai tùy chọn, SBT kín); backend jest 206 (thêm 8); E2E thêm `e2e-will.ts` (kênh từ xa bị chặn cả ở backend lẫn hợp đồng, thiếu người làm chứng bị từ chối, nhân chứng ký trước bị từ chối, ký thiếu xác nhận bị từ chối, xác minh và `tokenURI` không lộ loại/DID, "không tự nguyện" từ chối ca và mở lại được); `next build` qua. Hợp đồng 23 932 byte (giới hạn 24 576).

**Lệch kế hoạch / hạn chế:**
- **Kênh do người mở ca khai** (mặc định `E_DIRECT` khi không gửi): hợp đồng ép khớp với profile, nhưng **không ai chứng minh** buổi làm việc có thật diễn ra ở kênh đó. Muốn kiểm thật cần nguồn tin cậy (ví dụ công chứng viên xác nhận kênh khi niêm phong video).
- **"Kín" chỉ ở mức token và trang xác minh.** Chuỗi công khai vẫn lộ: `profileId` (nên người ngoài suy ra được đó là di chúc), ví của các bên và `docHash`, sự kiện `RequestInitiated` có DID người mở. Che hoàn toàn cần khóa theo cam kết, ngoài phạm vi.
- **Xác nhận của công chứng viên là bản ghi trong CSDL**, chưa ký riêng và chưa đưa lên chain; bằng chứng duy nhất đến bên thứ ba là việc ca đã được ký.
- **Nhân chứng:** chỉ kiểm tra có chỗ ngồi và có tham gia. **Chưa kiểm tra** người làm chứng không phải người thừa kế/có quyền lợi (cần dữ liệu quan hệ), và chưa kiểm tuổi/năng lực riêng ngoài chứng minh tuổi 18.
- `needsWitness` do người mở ca khai; công chứng viên không thể bắt buộc thêm sau khi mở ca (có thể từ chối ca).
- **Hạn 3 tháng của ca nguy cấp** theo kế hoạch/V2, **chưa đối chiếu lại văn bản luật** ở bước này; thời hạn lưu trữ di chúc **[Chưa có]** trong nguồn đã dùng (`retentionYears: 0` nghĩa là chưa xác định).
- **Đổi chữ ký** `registerProfile` và `initiateCase` (và dạng của `caseInfo`): hợp đồng đã triển khai phải triển khai lại; profile POA và sale cần đăng ký lại (E2E tự làm).
- Giao diện mới chưa thử trên trình duyệt.

---

## 13. Kết quả GĐ 5 (phân chia di sản)

**Đã làm:** profile `INHERITANCE_DIVISION@1` (người thừa kế 2–8 người, ký song song, ký từng trang, kênh `IN_PERSON`/`E_DIRECT`, niêm yết 15 ngày).

| Mục | Cách làm |
|---|---|
| Bước chờ trên chain (S5, phần ép được) | Profile đăng ký thêm `minNotice` (giây). `initiateCase` tính `noticeEnd = thời điểm mở + minNotice` và lưu trong `caseInfo`; `submitCASignature` **revert `NoticeNotOver`** trước mốc đó. Độ dài do profile quyết định, người gọi không rút ngắn được. Giờ so sánh là `block.timestamp`. |
| Xác nhận của UBND (giả lập) | `POST /cases/:id/notice/confirm` cần khóa chung `COMMUNE_KEY` (header `x-commune-key`; môi trường dev mặc định `commune-demo`, production bắt buộc đặt). Token công chứng viên không thay được. Chưa xác nhận thì chưa ai ký. |
| Khiếu nại | Bất kỳ ai gửi được (`POST /cases/:id/notice/complaints`, không cần tài khoản, có giới hạn tần suất). Khiếu nại còn mở **giữ ca**: bên ký và công chứng viên ký đều bị chặn (409). Công chứng viên quyết định: `DISMISSED` (ca đi tiếp, vẫn phải đợi hết hạn) hoặc `UPHELD` (từ chối ca, giải phóng khóa). Bên trong ca chỉ thấy có khiếu nại, không thấy nội dung. |
| Danh sách người thừa kế | Tái dùng sổ giả lập: `assetRef` loại `ESTATE` (số giấy chứng tử), `ownerDids` là các người thừa kế ghi trong sổ. Khi đủ người, **mọi người thừa kế ghi trong sổ phải có mặt**; người không có trong sổ bị từ chối. Di sản đang tranh chấp (`RESTRAINED`) bị từ chối. Khóa on-chain theo giấy chứng tử (một di sản một công chứng). |
| Trang niêm yết | `/notice/[id]` công khai: loại giao dịch, số giấy chứng tử, số người, hạn, đã xác nhận chưa, số khiếu nại đang chờ; **không có tên, DID hay ví**. Có ô gửi khiếu nại và ô "UBND (giả lập)". Trang công chứng viên có bảng khiếu nại với nút bác bỏ/chấp nhận. |
| Hạn thực tế | Giờ của backend lấy từ đồng hồ chain (`chain.now()`), cùng nguồn với hợp đồng, nên E2E tua đồng hồ chain 15 ngày bằng `evm_increaseTime` mà không chờ. |

**Kiểm thử:** hardhat 58 (thêm 1: niêm yết); backend jest 213 (thêm 7); E2E thêm `e2e-inheritance.ts` (một người thừa kế không thành ca; giấy chứng tử lạ và di sản tranh chấp bị từ chối; người thừa kế có trong sổ nhưng vắng mặt chặn ca; khiếu nại bị chấp nhận từ chối ca; chưa xác nhận, khóa sai, đang niêm yết, đang bị giữ đều chặn ký; sau 15 ngày hai người ký, công chứng viên ký, cấp chứng thư). `next build` qua. **Hợp đồng 24 412 byte (giới hạn 24 576, còn 164 byte)**: để vừa chỗ phải đổi các hằng số công khai (`MAX_*`, `TIME_TOLERANCE`) thành private.

**Lệch kế hoạch / hạn chế:**
- **Chỉ mốc thời gian được ép trên chain.** Xác nhận của UBND và việc giữ ca vì khiếu nại là **ở backend**: không còn chỗ trong hợp đồng cho `confirmNotice`/`raiseComplaint`/`ON_HOLD` (S5 đầy đủ). Một công chứng viên gọi thẳng hợp đồng vẫn bị chặn trước mốc hết hạn, nhưng **không bị chặn bởi khiếu nại hay chưa xác nhận**. Công chứng viên là bên được tin cậy ở điểm này.
- **Thời hạn tính từ lúc mở ca**, không phải từ lúc UBND niêm yết; xác nhận chỉ chứng thực rằng đã niêm yết. Khiếu nại bị bác bỏ **không kéo dài** thời hạn.
- **UBND và sổ quan hệ thừa kế đều giả lập** (khóa chung; JSON). Không kiểm giấy tờ quan hệ thật, chỉ khớp DID với danh sách trong sổ.
- Một người thừa kế **không có trong sổ** vẫn bị từ chối khi sổ có ghi người thừa kế; khi sổ không ghi ai (tài sản mẫu), chỉ ghi `OWNER_UNVERIFIED`.
- Không có vai riêng cho đại diện của người thừa kế đã mất/vắng mặt hay thừa kế thế vị; không có từ chối nhận di sản (C7).
- Thời hạn lưu trữ **[Chưa có]** trong nguồn đã dùng (`retentionYears: 0`).
- **Đổi chữ ký** `registerProfile` (thêm `minNotice`) và dạng `caseInfo` (thêm `noticeEnd`): hợp đồng đã triển khai phải triển khai lại.
- Giao diện mới chưa thử trên trình duyệt.

---

## 14. Kết quả GĐ 6 (chứng thực nhẹ và vòng đời)

### 14.1 Chứng thực nhẹ (bản sao, chữ ký)

Không đi qua khung "case": không bên nào chứng minh tuổi, không video, **không SBT**. Công chứng viên xác nhận, sổ đánh số theo năm và loại, rồi các chứng thực được neo theo lô.

| Mục | Cách làm |
|---|---|
| Sổ theo năm (`register_entry`) | Bảng `certifications`, đánh số riêng từng loại và từng năm: bản sao `SAO-<năm>-<số>`, chữ ký `CTCK-<năm>-<số>` (khóa duy nhất, thử lại khi trùng). |
| Chứng thực bản sao | Phải xác nhận đã đối chiếu **bản chính**. Lưu băm của bản sao, số trang. |
| Chứng thực chữ ký | Người ký ký **trước mặt** công chứng viên (bắt buộc xác nhận). **Chặn chứng thực chữ ký cho giao dịch**: các loại giấy `CONTRACT`, `TRANSACTION`, `WILL`, `POWER_OF_ATTORNEY`, `PROPERTY_TRANSFER` bị từ chối (400, "phải công chứng"); cho phép `APPLICATION`, `DECLARATION`, `COMMITMENT`, `PERSONAL_PAPER`. Danh sách công khai ở `GET /certifications/rules`. |
| Neo lô (S10) | Hợp đồng riêng `CertificationAnchor` (1 797 byte; hợp đồng chính đã hết chỗ): `anchorBatch(root, count)` chỉ cho vai neo, chặn gốc rỗng và gốc trùng. Backend gom các chứng thực chưa neo, dựng cây Merkle (băm cặp đã sắp xếp, cùng kiểu với `partiesRoot`), neo gốc, lưu **chứng minh Merkle** từng cái. |
| Kiểm tra công khai | `GET /certifications/verify/:số` (và trang `/verify` nhận số `SAO-`/`CTCK-`): kiểm bản ghi còn khớp với băm lá, rồi kiểm chứng minh Merkle với **gốc đọc từ chuỗi**. Chưa neo thì báo "chưa neo". Không trả DID người ký. |
| Giao diện | `/notary/certify`: hai biểu mẫu, chặn sớm loại giấy giao dịch, nút "neo N chứng thực đang chờ", sổ. |

### 14.2 Vòng đời của chứng thư đã cấp

Nguyên tắc: **không sửa bản gốc**; mọi thay đổi là một hồ sơ mới liên kết với bản gốc.

| Mục | Cách làm |
|---|---|
| Sửa / hủy bởi tất cả người đã ký | `createCase` nhận `amendsCaseId` + `amendKind` (`AMEND` \| `CANCEL`). Chỉ chứng thư **còn hiệu lực**, cùng loại giao dịch, mọi người đã ký bản gốc phải có mặt trong danh sách bên (bên thiếu: 400). Hồ sơ mới đi hết quy trình (video, ký, ký công chứng viên). Di chúc là ngoại lệ có chủ đích: chỉ **người lập di chúc** (`amendRoles`), không cần người làm chứng. Hồ sơ sửa/hủy **không khóa tài sản lần hai** và không tra sổ lại. |
| Hủy có hiệu lực | Khi hồ sơ `CANCEL` được cấp, bản gốc bị đánh dấu hủy, và **thu hồi on-chain** nếu relayer là admin (SBT chuyển REVOKED, giải phóng khóa). Trang xác minh của bản gốc báo không hợp lệ và hồ sơ hủy nào đã hủy nó. Hồ sơ `AMEND` thì bản gốc vẫn hợp lệ, **cả hai hiển thị liên kết với nhau**. |
| Sửa lỗi kỹ thuật | `POST /cases/:id/corrections` (công chứng viên): ghi chú đính kèm, hiện trên trang xác minh; không đổi nội dung hay chữ ký. Bản ghi kín chỉ hiện số lượng, không hiện nội dung. |
| Thu hồi theo quyết định tòa | `POST /cases/:id/court-revoke` với số/ngày quyết định và lý do; quyết định được lưu và hiện công khai. |
| Bản sao có điều kiện | `POST /cases/:id/copies`: chỉ khi chứng thư còn hiệu lực (không bị hủy, chưa hết hạn, chuỗi còn coi là hợp lệ); **bên ký** được lấy, **công chứng viên** phải nêu lý do; mỗi bản có số `<số chứng thư>/BS-<n>`. **Di chúc (bản ghi kín): công chứng viên không được cấp bản sao** cho người ngoài. |
| Giao diện | Trang người dân sau khi cấp: nút "Amend…", "Cancel…" (mở form với đúng các bên của bản gốc), "Get a certified copy". Trang xác minh hiện trạng thái hủy/tòa, các sửa đổi, sửa lỗi, số bản sao. |

**Kiểm thử:** hardhat 60 (thêm 2 cho `CertificationAnchor`); backend jest 240 (thêm 27: cây Merkle, sổ và số, chặn loại giấy, neo lô và chứng minh, vòng đời); E2E thêm `e2e-lifecycle.ts` (chứng thực nhẹ: số, chặn hợp đồng/di chúc, neo lô, kiểm tra theo gốc **đọc từ chuỗi**; vòng đời: hủy thiếu một bên bị chặn, sửa lỗi, bản sao, sửa đổi, hủy làm bản gốc hết hiệu lực **kể cả SBT on-chain REVOKED**, tòa). Script này chạy trước `e2e-inheritance.ts` vì script sau đẩy đồng hồ chain tới 15 ngày. `next build` qua.

**Lệch kế hoạch / hạn chế:**
- **Loại giấy do công chứng viên khai.** Hệ thống chặn "hợp đồng" nhưng không đọc được nội dung để biết một "đơn" có thật là đơn hay không.
- **Chữ ký trong chứng thực nhẹ do công chứng viên xác nhận**, không có chữ ký ví hay bằng chứng nhận dạng của người ký (chỉ DID do công chứng viên nhập, không bị công khai).
- **Chứng thực nhẹ chưa có tệp**: chỉ lưu băm. Bản sao được cấp theo nghĩa "đã chứng thực băm này", chưa có bản sao có dấu.
- **Neo lô là thao tác tay** (nút bấm hoặc API), chưa có lịch tự động; lô chưa neo vẫn hợp lệ nhưng chưa có mốc thời gian trên chuỗi.
- **Sửa/hủy dùng lại cả quy trình** (video, chờ niêm yết 15 ngày nếu là phân chia di sản…); chưa có luồng rút gọn.
- **Hủy bởi một bên bị chặn cho mọi loại**, kể cả ủy quyền, dù ngoài đời bên ủy quyền có thể đơn phương hủy ủy quyền. Muốn khác đi chỉ cần đặt `amendRoles` cho profile đó, nhưng chưa xác minh với văn bản luật.
- **Thu hồi theo tòa do công chứng viên gọi** (không có vai tòa/admin riêng trong hệ thống đăng nhập); chỉ ghi số quyết định, không kiểm chứng.
- **Thu hồi on-chain cần relayer là admin**; nếu không, chỉ đánh dấu trong backend và trang xác minh vẫn báo không hợp lệ, nhưng chuỗi vẫn coi còn hiệu lực.
- **Triển khai lại:** có thêm hợp đồng `CertificationAnchor`; backend chạy được không có nó (chỉ chức năng neo báo 503).
- Giao diện mới chưa thử trên trình duyệt.

---

## 15. Kết quả GĐ 7 (đánh giá)

Số đo gas theo loại case và theo số bên (`npm run gas:cases`), neo lô, thời gian dựng proof trên Node, mô hình đe dọa T20–T30, đối chiếu với C1–C15 và R1–R13, số kiểm tra đầu-cuối: xem [EVALUATION.md](EVALUATION.md). THESIS-NOTES đã trỏ tới đó.
