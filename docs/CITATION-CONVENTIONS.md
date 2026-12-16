# Quy ước trích dẫn nguồn trong tài liệu nguyên lý

Tài liệu này quy định cách tham khảo, dẫn nguồn và trích dẫn tài liệu ngoài cho toàn bộ nhóm tài liệu nguyên lý trong `docs/hoc-vien/`. Người viết và người duyệt pull request tài liệu áp dụng thống nhất quy ước này để giữ đúng bản quyền và chất lượng nội dung của Try2AT.

## 1. Phạm vi áp dụng

Quy ước này áp dụng cho mọi tài liệu nguyên lý mức `L0` của năm chương và danh sách đọc thêm trong `docs/hoc-vien/` (bao gồm `docs/hoc-vien/tai-lieu-doc-them.md`). Quy ước cũng áp dụng cho liên kết ngoài đặt trong gợi ý mức `L3` thuộc thư mục `labs/` khi liên kết trỏ tới đặc tả chuẩn hoặc tài liệu giáo dục.

## 2. Nguyên tắc cốt lõi

- **Viết lại hoàn toàn bằng lời tiếng Việt của dự án:** Mọi khái niệm, cơ chế lỗ hổng và biện pháp phòng tránh đều được diễn giải lại theo mạch sư phạm của Try2AT. Tài liệu ngoài chỉ dùng để đối chiếu tính chính xác kỹ thuật và thuật ngữ chuẩn.
- **Không sao chép nguyên văn và không dịch sát từng câu:** Việc chép nguyên đoạn từ nguồn ngoài rồi dịch lại theo từng câu, giữ nguyên trình tự lập luận hoặc giữ nguyên ví dụ của bản gốc đều là sao chép. Khi đoạn nháp trùng mạch diễn đạt với nguồn ngoài, tác giả cần đóng tài liệu tham khảo và viết lại từ đầu.
- **Không dùng hình ảnh hoặc biểu đồ có bản quyền:** Không tải lại ảnh chụp màn hình, sơ đồ luồng hay hình minh hoạ từ OWASP, PortSwigger, MDN hoặc sách kỹ thuật khi chưa có giấy phép phù hợp. Thay vào đó, hãy tự vẽ sơ đồ bằng văn bản, Mermaid hoặc hình vẽ gốc của dự án.
- **Giữ đúng ranh giới mức `L0`:** Tài liệu nguyên lý chỉ trình bày cơ chế tổng quát và nguyên tắc phòng thủ, không dẫn bài giải lab, chuỗi bước khai thác hay kho payload mẫu.

## 3. Cách dẫn nguồn hợp lệ

Mỗi nguồn tham khảo đưa vào tài liệu nguyên lý hoặc bảng tài liệu đọc thêm phải có đủ bốn thành phần sau:

1. **Tên chuẩn của tài liệu:** Ghi đúng tiêu đề gốc từ nơi xuất bản, không tự ý rút gọn làm mất nghĩa.
2. **Tác giả hoặc tổ chức phát hành:** Nêu rõ đơn vị duy trì như OWASP, IETF, MDN Web Docs, WHATWG, MITRE, PortSwigger Web Security Academy hoặc nhóm duy trì công nghệ gốc. Tên tổ chức có thể đặt ngay trong nhãn liên kết chuẩn (ví dụ `OWASP ...`, `MDN Web Docs — ...`) hoặc ghi liền kề.
3. **Liên kết chính thức tới đúng mục:** Trỏ thẳng tới URL chính thức ở phiên bản ổn định hoặc có neo mục cụ thể (ví dụ `#section-4.1` hoặc `#origin`), không dẫn qua trang tổng hợp trung gian hay bản sao không chính thức.
4. **Ghi chú ngắn bằng lời của mình:** Viết một câu tiếng Việt nêu rõ người học nên đọc tài liệu đó để hiểu điều gì, thống nhất với cột "Nên đọc để hiểu điều gì" trong `docs/hoc-vien/tai-lieu-doc-them.md`.

### Ví dụ dẫn nguồn đúng và sai

**Trong bảng tài liệu đọc thêm (`docs/hoc-vien/tai-lieu-doc-them.md`):**

| Trường hợp | Tài liệu                                                                                                         | Ngôn ngữ | Nên đọc để hiểu điều gì                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Đúng       | [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) | EN       | Nắm nguyên tắc mặc định từ chối, tách biệt xác thực với phân quyền và cách tổ chức kiểm tra quyền theo vai trò hoặc thuộc tính. |
| Đúng       | [IETF RFC 7519 — JSON Web Token (JWT)](https://datatracker.ietf.org/doc/html/rfc7519)                            | EN       | Hiểu cấu trúc ba phần của JWT, ý nghĩa các claim chuẩn và sự khác biệt giữa mã hoá Base64URL với chữ ký mật mã.                 |
| Sai        | [Bài tổng hợp về JWT](https://blog-tong-hop.example/jwt-la-gi)                                                   | VI       | Đọc thêm về JWT để hiểu rõ hơn.                                                                                                 |

Mục sai ở bảng trên vi phạm ba điểm cùng lúc: dùng nguồn tổng hợp không chính thức, tự đặt tiêu đề và ghi chú chung chung không nêu trọng tâm cần đọc.

**Trong đoạn văn tài liệu nguyên lý:**

- **Đúng:** Để tra cứu danh sách claim chuẩn và quy tắc kiểm tra thời hạn, bạn có thể xem mục 4.1 trong [RFC 7519 — JSON Web Token (JWT)](https://datatracker.ietf.org/doc/html/rfc7519#section-4.1) của IETF.
- **Sai:** Theo nhiều nguồn trên mạng, JWT gồm ba phần nối nhau bằng dấu chấm và bạn có thể đọc thêm [tại đây](https://cheatsheetseries.owasp.org/).

### Thứ tự ưu tiên khi chọn nguồn

Khi cùng một chủ đề có nhiều tài liệu ngoài, ưu tiên chọn theo thứ tự từ trên xuống dưới:

1. **Đặc tả chuẩn chính thức:** IETF RFC, WHATWG Standard, OpenID Foundation, GraphQL Specification, CWE/MITRE.
2. **Tài liệu kỹ thuật và hướng dẫn phòng thủ từ tổ chức uy tín:** OWASP Cheat Sheet Series, OWASP WSTG, OWASP API Security Top 10, MDN Web Docs, tài liệu chính thức của Node.js hoặc PostgreSQL.
3. **Tài liệu giáo dục chuyên ngành có kiểm duyệt:** PortSwigger Web Security Academy, web.dev.

Không dẫn bài đăng diễn đàn, câu trả lời chưa kiểm chứng, bản dịch tự phát hoặc trang chia sẻ lời giải lab.

## 4. Quy định trích dẫn ngắn nguyên văn

Trong tài liệu nguyên lý, ưu tiên diễn giải hoàn toàn bằng tiếng Việt thay vì chép nguyên văn nguồn ngoài. Chỉ trích dẫn ngắn nguyên văn khi thật sự cần giữ nguyên độ chính xác của một định nghĩa chuẩn từ RFC, WHATWG hoặc OWASP.

Khi bắt buộc phải trích dẫn ngắn, tác giả phải đáp ứng đủ bốn điều kiện sau:

1. **Độ dài tối đa hai câu:** Không trích nguyên đoạn dài và không ghép nhiều câu rời rạc thành một khối trích dẫn lớn.
2. **Đánh dấu rõ ranh giới trích dẫn:** Đặt trích dẫn một câu trong ngoặc kép (`"..."`) nếu nằm trong dòng, hoặc dùng blockquote (`>`) khi tách thành khối riêng.
3. **Dẫn đúng số mục và nguồn gốc:** Ghi rõ tổ chức phát hành, tên tài liệu hoặc số RFC, số mục cụ thể (`Section`) và gắn liên kết trực tiếp tới nguồn chính thức ngay kế bên.
4. **Diễn giải độc lập bằng tiếng Việt:** Ngay sau trích dẫn, giải thích ý nghĩa thực tế bằng lời của dự án thay vì dịch nguyên văn từng từ.

### Ví dụ trích dẫn ngắn hợp lệ

> "JSON Web Token (JWT) is a compact, URL-safe means of representing claims to be transferred between two parties."
> — IETF, [RFC 7519 — JSON Web Token (JWT), Section 1](https://datatracker.ietf.org/doc/html/rfc7519#section-1)

Nói ngắn gọn, JWT là định dạng chuỗi gọn nhẹ giúp truyền các khẳng định dữ liệu an toàn qua URL hoặc tiêu đề HTTP giữa hai hệ thống.

## 5. Chính sách giấy phép đối với các nguồn thường dùng

Bảng dưới đây quy định cách xử lý cho các nhóm nguồn mở và nguồn tham khảo xuất hiện trong `docs/hoc-vien/tai-lieu-doc-them.md`. Với nguồn mới ngoài bảng, tác giả phải kiểm tra điều khoản bản quyền tại trang gốc trước khi trích dẫn.

| Nguồn tài liệu                                                                                       | Giấy phép gốc                                                             | Được phép làm trong Try2AT                                                                                                                            | Không được phép làm                                                                                                                     |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **OWASP** (Cheat Sheet Series, WSTG, API Security Top 10)                                            | CC BY-SA 4.0                                                              | Dẫn liên kết chính thức, viết lại kiến thức bằng lời của dự án, hoặc trích định nghĩa ngắn tối đa hai câu kèm ghi công và liên kết giấy phép khi cần. | Sao chép nguyên mục, dịch nguyên văn cả trang hoặc chép bảng kiểm của OWASP mà không tuân thủ điều khoản chia sẻ tương tự (ShareAlike). |
| **MDN Web Docs**                                                                                     | CC-BY-SA 2.5 trở lên (văn bản); mã ví dụ thường theo CC0 hoặc MIT tuỳ mục | Dẫn liên kết tới đúng trang tài liệu, tự diễn giải bằng tiếng Việt của dự án, trích ngắn tối đa hai câu kèm ghi công đầy đủ.                          | Sao chép đoạn giải thích, bảng thuộc tính hay hình minh hoạ từ MDN rồi dịch sát câu sang tiếng Việt.                                    |
| **IETF RFC** (ví dụ RFC 6265, RFC 7519, RFC 8725, RFC 9111, RFC 9700)                                | IETF Trust Legal Provisions (TLP)                                         | Dẫn liên kết chính thức trên `datatracker.ietf.org`, trích dẫn ngắn định nghĩa chuẩn tối đa hai câu và ghi rõ số RFC cùng số mục (`Section`).         | Chép nguyên nhiều mục đặc tả vào tài liệu nguyên lý thay vì tóm lược lại phần cốt lõi cho người học.                                    |
| **PortSwigger Web Security Academy**                                                                 | Bản quyền sở hữu riêng (All Rights Reserved)                              | **Chỉ dẫn liên kết** tới đúng bài viết kèm một câu mô tả lý do nên đọc bằng lời của dự án.                                                            | Sao chép nguyên văn, dịch sát từng câu, lấy lại hình minh hoạ, nội dung bài tập hay chuỗi payload từ PortSwigger.                       |
| **Nguồn chuẩn khác** (WHATWG, OpenID Connect, GraphQL Spec, CWE/MITRE, Node.js, PostgreSQL, web.dev) | Khác nhau theo tổ chức (CC BY 4.0, MIT, OWFa hoặc điều khoản riêng)       | Mặc định áp dụng mức an toàn nhất: dẫn liên kết chính thức và diễn giải lại hoàn toàn bằng lời tiếng Việt của dự án.                                  | Sao chép hình vẽ, bảng chuẩn hoặc đoạn văn dài khi chưa kiểm tra điều khoản tái sử dụng tại trang gốc.                                  |

Lưu ý về giấy phép chia sẻ tương tự (`CC BY-SA`): Nếu một tài liệu sao chép hoặc dịch trực tiếp nội dung mang giấy phép `CC BY-SA`, bản phái sinh phải phát hành dưới cùng giấy phép tương thích và ghi rõ phần đã chỉnh sửa. Vì vậy, viết lại hoàn toàn bằng diễn đạt riêng của dự án là cách sạch nhất để tránh xung đột giấy phép.

## 6. Bảng kiểm bắt buộc trước khi duyệt PR tài liệu nguyên lý

Người viết tự rà soát bảng kiểm này trước khi gửi pull request cho bất kỳ tệp nào trong `docs/hoc-vien/`. Người duyệt kiểm tra lại toàn bộ mục bên dưới; mọi vi phạm về sao chép nguyên văn, bản quyền hình ảnh hoặc lộ lời giải lab đều là nhận xét mức **Chặn**.

- [ ] Toàn bộ nội dung được viết lại hoàn toàn bằng lời tiếng Việt của dự án, không sao chép nguyên văn và không dịch sát từng câu từ tài liệu ngoài.
- [ ] Mọi nguồn dẫn đều có đủ bốn thành phần: tên chuẩn tài liệu, tác giả hoặc tổ chức, liên kết chính thức tới đúng mục và một câu ghi chú nêu lý do nên đọc.
- [ ] Tất cả liên kết đều trỏ tới trang chính thức còn hoạt động, không dẫn blog tự phát chưa kiểm chứng hoặc trang tổng hợp lời giải lab.
- [ ] Nếu có trích dẫn ngắn nguyên văn, mỗi trích dẫn tối đa hai câu, đặt trong ngoặc kép hoặc blockquote và dẫn đúng số mục hoặc số RFC.
- [ ] Không có hình ảnh, sơ đồ hoặc bảng biểu có bản quyền được sao chép từ nguồn ngoài khi chưa có giấy phép phù hợp.
- [ ] Mọi mục dẫn tới PortSwigger Web Security Academy chỉ chứa liên kết chính thức và mô tả ngắn bằng lời của dự án, không sao chép hay dịch lại nội dung gốc.
- [ ] Nội dung và nguồn dẫn giữ đúng ranh giới mức `L0`, không nhắc tên lab, bối cảnh cụ thể hay chuỗi payload khai thác sẵn.
- [ ] Văn phong tuân thủ quy ước tài liệu: câu ngắn, mỗi đoạn tối đa ba câu, xưng hô thống nhất và không dùng dấu chấm than.

## 7. Điều quy ước này không làm

- **Không thay thế quy trình kiểm tra giấy phép mã nguồn:** Quy ước này chỉ điều chỉnh cách tham khảo và trích dẫn trong tài liệu học tập, không áp dụng cho việc đánh giá giấy phép thư viện npm trong mã nguồn.
- **Không thay thế tư vấn pháp lý chính thức:** Bảng chính sách giấy phép dùng để hướng dẫn thao tác an toàn hằng ngày; nếu cần tái sử dụng trực tiếp nội dung bên thứ ba ở phạm vi lớn hơn trích dẫn ngắn, phải kiểm tra nguyên văn giấy phép gốc và xin duyệt từ người phụ trách dự án.
- **Không bắt buộc dẫn nguồn cho kiến thức nền tảng phổ thông:** Các khái niệm phổ quát như phương thức HTTP hay cấu trúc URL không cần gắn trích dẫn từng câu, trừ khi bạn nêu số liệu cụ thể hoặc trích định nghĩa chuẩn từ đặc tả.
