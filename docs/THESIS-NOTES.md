# Tài liệu phục vụ luận văn: hệ thống công chứng số dùng BNeID, ZKP và SBT

> Viết cho: tác giả luận văn và hội đồng phản biện. Đây là tư liệu để rút ra các chương (mô hình đe dọa, phần "thật / giả lập", pháp lý, so sánh, hạn chế), **không phải văn bản luận văn hoàn chỉnh**. Mọi con số lấy từ lần chạy thực tế trong repo; chỗ nào chưa đo hoặc chưa kiểm chứng đều ghi rõ.
>
> Cách đọc các nhãn: **[Thật]** cài đặt bằng mật mã/kỹ thuật thật và có test; **[Giả lập]** thay thế cho thành phần thật ngoài đời; **[Chưa làm]** biết là thiếu; **[Chưa kiểm chứng]** có viết nhưng chưa chạy được trong môi trường thật.

---

## 1. Hệ thống làm gì (một đoạn)

Người dân đăng nhập BNeID (giả lập), nhận một VC (W3C Verifiable Credential) và một "attestation" riêng tư (năm sinh, số CCCD, chữ ký của issuer). Trong **trình duyệt**, người dân dựng bằng chứng Groth16 rằng "tôi đủ 18 tuổi, do issuer tin cậy xác nhận, gắn với ví và DID của tôi" mà không lộ năm sinh hay số CCCD. Yêu cầu công chứng được tạo trên chain; công chứng viên gặp người dân qua video (server ghi bằng chứng phiên), ký bằng chứng thư số X.509 do CA cấp (giả lập), rồi mint một SBT (token không chuyển nhượng) làm chứng nhận. Ai cũng tra cứu và kiểm tra lại được.

Các thành phần: `zkp-circuits` (circuit + prover/verifier), `smart-contracts` (Workflow + SBT + verifier), `backend` (NestJS: xác thực, PKI, bằng chứng video, lưu trữ mã hóa, đối soát), `frontend` (Next.js), `mock-vneid-issuer`.

## 2. Bảng "thật" và "giả lập"

| Thành phần | Trạng thái | Chi tiết trung thực |
|---|---|---|
| Chứng minh tuổi (Groth16) | **[Thật]** | Circuit circom ~8.3 nghìn ràng buộc phi tuyến; proof được dựng thật trong trình duyệt (snarkjs) và kiểm tra thật cả ở backend lẫn contract. Không có chế độ mock. |
| Trusted setup | **[Giả lập]** | Một bên, entropy cố định (công khai trong repo). Ai biết entropy có thể giả mạo proof. Chỉ chấp nhận được cho demo. |
| Chữ ký issuer trên attestation | **[Thật]** (mật mã) / **[Giả lập]** (issuer) | EdDSA-Poseidon trên BabyJubJub, được kiểm **bên trong circuit**. Nhưng issuer là `mock-vneid-issuer`, không phải hạ tầng BNeID/VNeID thật, OTP cố định `123456`. |
| VC | **[Thật]** (mật mã) / **[Giả lập]** (issuer) | Ed25519 trên canonical JSON, backend kiểm chữ ký, issuer, hạn, ràng buộc DID. Issuer giả lập. |
| Xác thực ví người dân | **[Thật]** | EIP-712, nonce dùng một lần, hết hạn 5 phút. Sau đó người dân được nhận diện bằng JWT 12 giờ (bearer token). |
| Xác thực công chứng viên | **[Thật]** cơ chế / **[Giả lập]** tài khoản | scrypt, khóa tạm sau 5 lần sai, JWT 8 giờ. Tài khoản demo hoặc file JSON, không có MFA. |
| Chữ ký số công chứng viên | **[Thật]** (X.509, ECDSA P-256) / **[Giả lập]** (CA) | Chuỗi chứng thư, hạn, thu hồi, key usage, ràng buộc nội dung được kiểm thật. CA (VNPT/Viettel/MISA) là CA tự sinh, khóa nằm trong file JSON, không HSM. Ký từ xa trên server. Chữ ký chỉ được kiểm **off-chain**. |
| Bằng chứng phiên video | **[Thật]** cơ chế / giới hạn | Server ghi hiện diện từ kết nối đã xác thực, nhận và băm chuỗi các đoạn ghi hình, đóng dấu bằng hash. Chứng minh có phiên với thiết bị của hai bên, **không** chứng minh người trước camera là người dân (không kiểm tra sống). |
| Smart contract | **[Thật]** (chạy trên Hardhat local) | Có kiểm soát truy cập, thứ tự bước, một công chứng hiệu lực cho mỗi tài liệu, pause, revoke, SBT bất khả chuyển nhượng. Chưa deploy mạng thật, chưa kiểm toán. |
| Mã hóa tài liệu/ghi hình | **[Thật]** (phía server) | AES-256-GCM, khóa riêng từng đối tượng bọc bằng master key. Không phải đầu-cuối: server giải mã được. |
| CID | **[Thật]** (định dạng) | CIDv1 raw sha2-256, đã kiểm với vector chuẩn. |
| IPFS | **[Chưa kiểm chứng]** | Có mã ghim lên node Kubo qua HTTP API, chỉ test với node giả. Mặc định dùng kho cục bộ, không có IPFS. |
| Blockchain | **[Giả lập]** | Hardhat node cục bộ, không có mạng công khai hay validator thật. |
| Nền tảng công chứng điện tử theo luật | **[Chưa làm]** | Hệ thống này **không phải** nền tảng công chứng điện tử mà luật yêu cầu (xem mục 5). |
| Profile, kênh trên chain, niêm yết, khóa tài sản, nhiều bên, neo lô Merkle (GĐ 1–6) | **[Thật]** (code, test hợp đồng và E2E); các nguồn ngoài (UBND, sổ tài sản, sổ di sản) **[Giả lập]**, nhận định của công chứng viên là bản ghi DB |
| Kiểm tra trên trình duyệt thật | **[Chưa làm]** (tự động) | Dựng proof trong trình duyệt, ví, camera mới chỉ kiểm bằng tay. Mọi test tự động chạy ở Node. |

## 3. Mô hình đe dọa

### 3.1 Tài sản cần bảo vệ
Tuổi và số CCCD của người dân; nội dung tài liệu; bản ghi video; tính toàn vẹn của chứng nhận (không giả được, không cấp sai người, không cấp hai lần); khóa của công chứng viên (CA store); khóa relayer; master key lưu trữ; JWT secret.

### 3.2 Các bên và giả định tin cậy
- **Tin cậy theo thiết kế:** issuer (BNeID) nói đúng năm sinh; CA cấp chứng thư đúng người; trình duyệt của người dân không bị cài mã độc.
- **Tin cậy một phần:** backend/operator (giữ master key, relayer, CA store). Đây là **điểm tin cậy tập trung lớn nhất** của prototype.
- **Không tin cậy:** người dân khác, công chứng viên độc hại, người quan sát trên mạng/chain, người xác minh công khai.

### 3.3 Bảng mối đe dọa

"Bằng chứng" là test hoặc kiểm tra tự động đã chạy; "Rủi ro còn lại" là phần không chặn được.

| # | Mối đe dọa | Biện pháp đã cài | Bằng chứng | Rủi ro còn lại |
|---|---|---|---|---|
| T1 | Giả mạo bằng chứng tuổi (sửa proof, sửa năm sinh, issuer lạ) | Groth16 + kiểm khóa issuer trong circuit, trong backend và trong contract | Test ZKP (proof bị sửa, năm sinh giả, issuer lạ); test `ZkpService`; E2E | **Trusted setup một bên**: ai biết entropy cố định thì giả được proof |
| T2 | Dùng lại proof cho ví khác | `holderAddress` là public signal | ZKP test, contract test, E2E "proof replayed" | — |
| T3 | Ghép proof của người lớn với VC của người chưa đủ tuổi | `didHash` ràng buộc proof với DID trong VC | E2E "minor using an adult proof" | — |
| T4 | Người chưa đủ 18 tuổi vượt qua | Điều kiện `birthYear + minAge <= currentYear` trong circuit | Circuit không dựng được witness cho người chưa đủ tuổi | **Độ chính xác theo năm**: người sinh năm 2007 qua được từ 1/1/2025 dù chưa tới sinh nhật. Cần ngày sinh để chính xác |
| T5 | Mạo danh ví/người dân khi tạo yêu cầu | Challenge EIP-712 một lần, hết hạn | Test `citizen-auth`, E2E "someone else's wallet" | Sau khi tạo, định danh là token bearer trong `localStorage`: ai chép được token thì đọc được yêu cầu và vào phòng |
| T6 | Công chứng cùng tài liệu hai lần | Quy tắc "một công chứng hiệu lực mỗi tài liệu" trong contract và DB; hash viết hoa/thường coi như một | Contract test, E2E (409) | — |
| T7 | Bỏ bước, làm sai thứ tự, ghi vào request không tồn tại | Máy trạng thái ở contract và backend; modifier `exists` | Contract test, `notarization.service.spec` | — |
| T8 | Giả bằng chứng video | Hiện diện do server ghi, ghi hình do server nhận và băm chuỗi, thời lượng tối thiểu, cần cả hai bên | `session.service.spec`, E2E | Không kiểm tra sống; camera ảo có thể phát video giả; thời lượng tối thiểu mặc định chỉ 10 giây |
| T9 | Giả chữ ký công chứng viên | Kiểm chuỗi chứng thư, hạn, thu hồi, key usage, nội dung ký | `pki.service.spec`, E2E | CA giả lập; chữ ký chỉ kiểm off-chain, contract không kiểm |
| T10 | Công chứng viên xử lý yêu cầu không phải của mình | Contract bắt một `notaryAddress` cho cả luồng | Contract test | Thực tế `notaryAddress` là **relayer** (một khóa dùng chung), nên "một công chứng viên" chỉ đúng ở mức DID và chữ ký CA |
| T11 | Sửa tài liệu/ghi hình đã lưu | AEAD gắn ngữ cảnh, CID kiểm khi đọc | `storage.spec`, `session.service.spec` | — |
| T12 | Mất đĩa/backup/bản ghim IPFS | Mã hóa lúc lưu | `storage.spec`, E2E (không thấy bản rõ trên đĩa) | Lộ master key là lộ tất cả |
| T13 | **Backend bị chiếm quyền** | Một phần: kiểm tra đầu vào, không tin dữ liệu client | — | **Cao**: đọc được mọi tài liệu (giữ master key), mint được chứng nhận (relayer có `NOTARY_ROLE`), dùng được khóa CA |
| T14 | Tấn công web (CORS lạ, brute-force, tiêm JSON vào metadata, ảnh hưởng khung) | CORS giới hạn, helmet, giới hạn tốc độ, khóa tài khoản, `tokenURI` thoát ký tự, header bảo mật | E2E (CORS, header, 429), contract test | **Chưa có CSP** (snarkjs cần WebAssembly); token nằm trong `localStorage` nên XSS là nguy hiểm |
| T15 | Quan sát chain để suy ra thông tin | Không đưa tuổi/CCCD lên chain; CID là của bản mã hóa | — | `docHash`, DID, ví, loại tài liệu là công khai: đoán được tài liệu ít biến thể; liên kết các công chứng cùng một người; commitment ổn định theo người dùng |
| T16 | Từ chối dịch vụ | Giới hạn tốc độ theo IP, giới hạn kích thước | E2E (429) | Trạng thái giới hạn nằm trong bộ nhớ, theo IP, không có cho WebSocket; không dùng chung nhiều instance; chưa kiểm tải |
| T17 | DB và chain lệch nhau | Ghi chain trước DB; đối soát; chặn trùng ở cả hai nơi | `reconcile.spec`, E2E | Đối soát chạy tay; request "mồ côi" chặn tài liệu cho tới khi admin revoke |
| T18 | Lộ bí mật (JWT, khóa relayer, master key) | Production không khởi động nếu thiếu/yếu/trùng giá trị đã công khai | `security.spec`, E2E | Bí mật nằm trong biến môi trường, không KMS/HSM; khóa Hardhat là công khai |
| T19 | Quản trị contract bị lạm quyền | Admin chuyển giao hai bước có độ trễ; khóa địa chỉ workflow của SBT; pause | Contract test | Admin là một ví EOA, cần multisig |

**Mối đe dọa T20–T30** (ép buộc, bỏ sót người thừa kế, giả xác nhận niêm yết, lách kênh, hủy đơn phương, chồng chéo tài sản, lạm dụng chứng thực chữ ký, sửa bản ghi nhẹ, lộ di chúc, hai ghế một người, chỉnh đồng hồ) nằm ở [EVALUATION.md](EVALUATION.md) mục 5.

### 3.4 Điều hệ thống **không** bảo vệ
Người dân thật bị ép buộc hoặc tự nguyện cho người khác dùng thiết bị; máy của người dân bị nhiễm mã độc; issuer cấp sai thông tin; công chứng viên thật cố tình công chứng sai (hệ thống chỉ chứng minh quy trình đã diễn ra, không chứng minh nội dung hợp pháp); tấn công mạng lượng tử vào đường cong elliptic.

## 4. Kết quả đo được

| Chỉ số | Giá trị | Nguồn |
|---|---|---|
| Ràng buộc circuit | ~8.341 phi tuyến, 1.332 tuyến tính; ptau 2^14 | `npm run zkp:compile` |
| Gas `initiateRequest` (kiểm proof thật) | 498.026 | `npm run gas` (Hardhat) |
| Gas `recordVideoSession` | 149.109 | như trên |
| Gas `submitCASignature` | 134.837 | như trên |
| Gas `mintNotarization` | 529.458 | như trên |
| **Gas cả luồng** | **1.311.430** | như trên |
| Gas `revokeNotarization` | 79.604 | như trên |
| Test | ZKP 12, contract 29, backend 120, E2E ~70 kiểm tra | các lệnh test trong README |
| Kiểm tra bản thân bộ test | Phá lần lượt 9 kiểm tra bảo mật: cả 9 lần test đều đỏ | script mutation chạy một lần, không nằm trong repo |

**Số đo cho các case nhiều bên, theo số bên, neo lô và thời gian dựng proof trên Node:** xem [EVALUATION.md](EVALUATION.md) mục 3–4. Bảng trên là của luồng một bên ban đầu.

**Chưa đo, không được nêu như một kết quả:** thời gian dựng proof trong trình duyệt (và trên điện thoại), kích thước proving key tải về, độ trễ end-to-end, chi phí gas quy ra tiền (phụ thuộc mạng), so sánh gas với thiết kế khác, hiệu năng dưới tải. Nếu hội đồng hỏi, đây là các số cần đo thêm trên trình duyệt thật.

## 5. Phân tích pháp lý

> **Cảnh báo:** đây là phân tích kỹ thuật dựa trên các nguồn công khai đã tra cứu, **không phải tư vấn pháp lý**. Số điều khoản dễ lệch giữa các nguồn (một nguồn đánh số khác nguồn khác); trước khi trích dẫn vào luận văn phải đối chiếu **văn bản gốc** trên cơ sở dữ liệu quốc gia về văn bản pháp luật. Nội dung dưới đây chỉ ghi những điểm đã tra được, và đánh dấu điểm chưa xác minh.

### 5.1 Khung pháp lý hiện hành (đã tra cứu)
- **Luật Công chứng 2024 (số 46/2024/QH15)**, ban hành 26/11/2024, **có hiệu lực từ 01/7/2025**, 76 điều. Lần đầu quy định **công chứng điện tử** (theo các nguồn: văn bản công chứng điện tử, điều kiện cung cấp dịch vụ, hai hình thức trực tiếp và trực tuyến). Nguồn: [thuvienphapluat.vn](https://thuvienphapluat.vn/van-ban/Dich-vu-phap-ly/Luat-cong-chung-2024-so-46-2024-QH15-524982.aspx), [luatvietnam.vn](https://luatvietnam.vn/tin-van-ban-moi/da-co-toan-van-luat-cong-chung-sua-doi-186-100205-article.html).
- **Nghị định 104/2025/NĐ-CP** (hiệu lực 01/7/2025) hướng dẫn chi tiết, trong đó có công chứng điện tử. Nguồn: [tổng hợp điểm mới](https://thuvienphapluat.vn/banan/tin-tuc/tong-hop-diem-moi-nghi-dinh-1042025nd-cp-quy-dinh-ve-cong-chung-co-hieu-luc-tu-0172025-16259.html), [bản dịch tiếng Anh](https://english.luatvietnam.vn/decree-no-104-2025-nd-cp-dated-may-15-2025-of-the-government-detailing-a-number-of-articles-of-and-providing-measures-to-implement-the-law-on-nota-400538-doc1.html).
- **Luật Bảo vệ dữ liệu cá nhân 2025 (số 91/2025/QH15)**, thông qua 26/6/2025, **có hiệu lực từ 01/01/2026**. Nguồn: [luatvietnam.vn](https://luatvietnam.vn/tin-van-ban-moi/da-co-luat-bao-ve-du-lieu-ca-nhan-2025-so-91-2025-qh15-186-102925-article.html), [PwC Việt Nam](https://www.pwc.com/vn/vn/publications/legal-news-brief/250811-personal-data-protection-law.html).

### 5.2 Điểm lệch cần sửa trong tư liệu cũ
README và phần "Legal Compliance" trước đây viết hệ thống "được thiết kế để tuân thủ" Luật Công chứng 2024 và Nghị định 13/2023/NĐ-CP. Hai điều cần điều chỉnh:
1. Với thời điểm hiện tại, **Luật Bảo vệ dữ liệu cá nhân 2025 đã có hiệu lực (1/1/2026)**. Tôi **chưa xác minh** quan hệ giữa Nghị định 13/2023 và luật này (còn hiệu lực, bị thay thế hay song song); cần kiểm tra trước khi viết luận văn dựa trên Nghị định 13.
2. Không nên khẳng định "tuân thủ". Xem 5.3.

### 5.3 Hệ thống đối chiếu với yêu cầu của công chứng điện tử
Theo các nguồn đã đọc (chưa đọc văn bản gốc từng điều):

| Yêu cầu theo nguồn tra cứu | Hệ thống hiện tại |
|---|---|
| Công chứng điện tử thực hiện trên **nền tảng công chứng điện tử** đáp ứng điều kiện của nghị định; tài khoản công chứng viên và tổ chức hành nghề được tạo trên nền tảng đó | **Không đáp ứng.** Đây là hệ thống độc lập, không phải nền tảng được công nhận; công chứng viên là tài khoản giả lập |
| Người dân dùng tài khoản định danh điện tử (nguồn nói mức 2 trở lên) và chữ ký số hợp lệ, hoặc được xác thực cấp chứng thư số qua VNeID tại thời điểm giao dịch | **Chỉ mô phỏng.** Issuer giả, người dân không có chữ ký số cá nhân; ví Ethereum không phải chữ ký số theo luật |
| Công chứng viên ký bằng chữ ký số hợp pháp | Mô phỏng: X.509 thật nhưng CA tự sinh, ký từ xa trên server của chính hệ thống |
| **Công chứng trực tuyến không áp dụng cho di chúc và hành vi pháp lý đơn phương** (theo nguồn đã tra) | **Xung đột với hệ thống:** giao diện có loại tài liệu "Di chúc" (`WILL`). Nếu mô tả hệ thống như công chứng trực tuyến thì cần loại bỏ hoặc giải thích |
| Hồ sơ công chứng điện tử, trách nhiệm lưu trữ theo luật (có điều khoản riêng) | Chưa có chính sách lưu trữ, thời hạn, xóa, sao lưu |
| Văn bản công chứng điện tử có giá trị pháp lý do công chứng viên chứng nhận theo luật | SBT **không phải** văn bản công chứng điện tử theo luật; nó là chứng nhận kỹ thuật |

**Kết luận pháp lý trung thực:** hệ thống là **bằng chứng khái niệm** về một kiến trúc có thể phục vụ công chứng điện tử, **không có giá trị pháp lý** và không thay thế nền tảng công chứng được công nhận. Cách diễn đạt an toàn trong luận văn: "đề xuất và hiện thực kiến trúc tham chiếu, có đối chiếu với khung pháp lý hiện hành", không "tuân thủ".

### 5.4 Dữ liệu cá nhân (chưa xác minh chi tiết)
Các điểm sau là **vấn đề cần phân tích với văn bản gốc**, tôi chưa tra được nội dung điều khoản: (a) dữ liệu nào là dữ liệu cá nhân nhạy cảm (ảnh/video khuôn mặt, số định danh); (b) cần có sự đồng ý của chủ thể và mục đích xử lý rõ ràng; (c) quyền xóa/rút lại đồng ý **mâu thuẫn về kỹ thuật** với dữ liệu đã ghi trên chain hoặc ghim IPFS (không xóa được). Thiết kế hiện tại giảm tác động bằng cách chỉ đưa hash và CID của bản mã hóa lên chain; xóa khóa của từng đối tượng sẽ làm bản mã không đọc được nhưng **tính năng này chưa được cài đặt**. (d) chuyển dữ liệu ra nước ngoài nếu dùng mạng công khai/node IPFS nước ngoài.

## 6. So sánh với các hướng tiếp cận khác

Đây là so sánh **định tính**, dựa trên đặc điểm công khai của từng hướng, không phải benchmark; tôi không có số đo cho các hệ thống khác.

| Tiêu chí | Công chứng truyền thống | Công chứng điện tử theo luật VN (nền tảng tập trung) | Ký số/e-sign thương mại (kiểu DocuSign) | Đóng dấu thời gian trên blockchain (hash lên chain) | **Hệ thống này** |
|---|---|---|---|---|---|
| Giá trị pháp lý ở VN | Có | Có | Tùy loại giao dịch | Không tự có | **Không (prototype)** |
| Xác minh độc lập, công khai | Khó | Qua cổng tham chiếu của hệ thống | Cần dịch vụ của nhà cung cấp | Có, bất kỳ ai | Có (chain + kiểm lại chữ ký) |
| Chứng minh tuổi không lộ dữ liệu | Không | Không | Không | Không | **Có (ZKP)** |
| Chống sửa/giả sau khi cấp | Giấy, lưu tại tổ chức | Tin cậy nhà vận hành | Tin cậy nhà cung cấp | Mạnh | Mạnh (chain) nhưng relayer vẫn tập trung |
| Bằng chứng gặp mặt | Trực tiếp | Trực tiếp/trực tuyến | Thường không có | Không | Video ghi bởi server (không kiểm tra sống) |
| Quyền riêng tư của tài liệu | Giữ tại văn phòng | Theo nền tảng | Theo nhà cung cấp | Chỉ lộ hash | Mã hóa phía server, hash công khai |
| Mức tập trung | Cao | Cao | Cao | Thấp | **Trung bình**: chain phi tập trung nhưng backend/relayer/CA tập trung |
| Chi phí/độ phức tạp | Thấp tới trung bình | Trung bình | Thấp | Thấp | Cao (ZKP, chain, gas) |

**Đóng góp thật sự của hệ thống (có thể nói với hội đồng):** (1) kết hợp chứng minh tuổi **không lộ dữ liệu** (ZKP gắn ví và DID, issuer ký trong circuit) với luồng công chứng; (2) bằng chứng phiên video do **server ghi**, không tin lời client; (3) chuỗi tin cậy chữ ký số **kiểm lại được** độc lập; (4) quy tắc nghiệp vụ trên chain (một công chứng hiệu lực mỗi tài liệu, thứ tự bước, SBT không chuyển nhượng); (5) bộ test và E2E kiểm cả tấn công, không chỉ đường đi đúng.

**Không nên tuyên bố:** "phi tập trung hoàn toàn", "tuân thủ luật", "an toàn cho production", "bảo vệ quyền riêng tư hoàn toàn".

## 7. Hạn chế và hướng phát triển (tổng hợp)

**Mật mã và ZKP:** trusted setup nhiều bên; thêm ngày sinh để tính tuổi chính xác (hiện theo năm); thu hồi attestation khi issuer hủy; giảm khả năng liên kết các yêu cầu (nullifier/commitment theo từng yêu cầu).

**Danh tính và xác thực:** tích hợp VNeID thật; chữ ký số của người dân; token trong cookie `HttpOnly` thay `localStorage`; MFA, nhật ký kiểm toán, quản lý tài khoản công chứng viên; giới hạn tốc độ dùng chung (Redis) và cho WebSocket.

**Bằng chứng video:** kiểm tra sống (liveness), so khớp khuôn mặt với dữ liệu CCCD (cần pháp lý cho phép), thời lượng và quy trình thực tế, chống camera ảo.

**Chữ ký và CA:** CA thật hoặc HSM, người dân và công chứng viên giữ khóa; kiểm chữ ký P-256 trên chain (RIP-7212) hoặc dùng đường cong có precompile.

**Hợp đồng và chain:** multisig cho admin; mỗi công chứng viên tự gửi giao dịch thay vì relayer chung; kiểm toán độc lập, fuzz, phân tích tĩnh; chọn mạng (riêng/liên minh/công khai) và mô hình quản trị.

**Dữ liệu:** mã hóa đầu-cuối với khóa do người dân giữ; KMS/HSM cho master key; chính sách lưu giữ và xóa (xóa khóa từng đối tượng); kiểm chứng với node IPFS thật; sao lưu và nhân bản DB; đối soát DB–chain tự động; cân nhắc hash có salt hoặc DID theo từng yêu cầu để giảm liên kết trên chain.

**Kiểm thử:** test trình duyệt tự động (Playwright, ví và camera giả); đo hiệu năng dựng proof trên thiết bị thật; kiểm thử tải; chạy CI trên GitHub (workflow đã viết, chưa chạy).

**Pháp lý:** làm việc với chuyên gia để đối chiếu từng điều khoản; xác định rõ phạm vi (loại bỏ di chúc và hành vi đơn phương nếu mô tả công chứng trực tuyến); phân tích dữ liệu cá nhân theo luật hiện hành.

## 8. Câu hỏi hội đồng có thể hỏi và câu trả lời trung thực

1. **"ZKP của em có thật không, hay chỉ mô phỏng?"** Thật: proof Groth16 dựng trong trình duyệt, kiểm ở backend và contract, không có chế độ mock. Điểm yếu: trusted setup một bên và entropy cố định.
2. **"Sao không ghi thẳng tuổi lên chain?"** Vì lộ dữ liệu cá nhân; ZKP chỉ chứng minh "đủ 18" gắn với ví và DID.
3. **"Hệ thống có hợp pháp không?"** Không, đây là bằng chứng khái niệm; luật yêu cầu nền tảng công chứng điện tử và chữ ký số hợp pháp (mục 5).
4. **"Nếu backend bị hack thì sao?"** Rủi ro cao nhất của prototype: đọc được tài liệu, dùng được khóa CA, và relayer có thể mint (mục T13). Hướng giảm: khóa do người dùng giữ, multisig, mỗi công chứng viên tự ký giao dịch.
5. **"Bằng chứng video chứng minh được gì?"** Có một phiên với thiết bị của cả hai bên trong thời lượng tối thiểu, ghi nguyên vẹn; không chứng minh danh tính người trước camera.
6. **"Quyền được xóa dữ liệu thì sao khi đã lên chain?"** Chain chỉ chứa hash/CID của bản mã hóa; xóa khóa đối tượng làm bản mã vô dụng. Tính năng đó chưa cài đặt.
7. **"Gas có đắt không?"** Một luồng đầy đủ ~1,31 triệu gas (số đo thật trên Hardhat); chi phí tiền tệ phụ thuộc mạng. Chưa so với thiết kế khác.
8. **"Thời gian dựng proof?"** Chưa đo trên trình duyệt thật; đây là số cần đo trước khi bảo vệ.
9. **"Vì sao có loại 'Di chúc'?"** Theo nguồn đã tra, công chứng trực tuyến không áp dụng cho di chúc; đây là chỗ cần loại bỏ hoặc giải thích.
10. **"Test có thực sự bắt lỗi không?"** Có: 9 kiểm tra bảo mật bị phá lần lượt thì đều có test đỏ; ngoài ra E2E tấn công thật (mục 4).
