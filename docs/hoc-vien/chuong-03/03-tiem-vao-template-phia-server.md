# Tiêm vào template phía máy chủ

> Tài liệu nguyên lý mức `L0` thuộc Chương 3 dành cho người học.
>
> Bài viết này áp dụng khung nguyên lý ở bài `01` cho template engine phía máy chủ, giải thích vì sao dữ liệu trở nên nguy hiểm khi đi vào mã mẫu, phân biệt lỗi này với kịch bản chạy phía trình duyệt và nêu các nguyên tắc phòng tránh đúng.

---

## 1. Từ nguyên lý chung đến template engine phía máy chủ

Ở bài `01`, bạn đã thấy mọi lỗi tiêm dữ liệu đều bắt nguồn từ một điểm gãy chung: ứng dụng trộn **dữ liệu không tin cậy** vào chung kênh với **mã hoặc chỉ thị** trước khi gửi cho trình thông dịch. Ở bài `02`, trình thông dịch là bộ xử lý truy vấn của cơ sở dữ liệu.

Trong bài này, trình thông dịch phía máy chủ là **template engine (bộ kết xuất mẫu)**. Thay vì truy vấn kho lưu trữ, template engine chịu trách nhiệm kết hợp khung trình bày cố định với dữ liệu động để tạo ra văn bản hoặc trang HTML hoàn chỉnh trước khi gửi về trình duyệt.

Khi ứng dụng vô tình đưa đầu vào từ bên ngoài vào phần mã mẫu thay vì truyền làm dữ liệu biến, lỗ hổng **tiêm vào template phía máy chủ (Server-Side Template Injection — SSTI)** xuất hiện. Vì toàn bộ quá trình phân tích và đánh giá diễn ra ngay trên máy chủ, hệ quả của điểm gãy này có thể lan tới cấu hình hệ thống và quyền thực thi của tiến trình ứng dụng.

---

## 2. Template engine phía máy chủ hoạt động như thế nào

### Vai trò tách khung trình bày khỏi dữ liệu

Ứng dụng web thường cần dựng nhiều trang hoặc tài liệu có cùng bố cục nhưng khác nhau về nội dung hiển thị, chẳng hạn trang hồ sơ, thư thông báo hoặc thiệp chúc mừng. Nếu lập trình viên ghép thủ công từng thẻ HTML bằng cách nối chuỗi, mã nguồn sẽ nhanh chóng rối rắm và khó bảo trì.

Template engine giải quyết việc này bằng cách tách công việc thành hai thành phần độc lập:

- **Mẫu template cố định:** tệp hoặc chuỗi do lập trình viên chuẩn bị sẵn, định nghĩa bố cục tĩnh kèm các **vị trí đặt chỗ (placeholder)** và quy tắc hiển thị như lặp danh sách hay ẩn hiện khối nội dung.
- **Biến dữ liệu:** tập giá trị động thu thập lúc xử lý yêu cầu, chẳng hạn tên người nhận, ngày gửi hoặc danh sách sản phẩm.

### Hai bước xử lý trên máy chủ

Khi nhận yêu cầu, template engine thường xử lý theo hai bước nối tiếp nhau:

1. **Biên dịch mẫu (compile):** engine đọc chuỗi mã mẫu, nhận diện đâu là văn bản tĩnh và đâu là thẻ chỉ thị hoặc biểu thức, rồi chuyển mẫu đó thành cấu trúc thực thi trong bộ nhớ.
2. **Kết xuất dữ liệu (render):** engine gắn các giá trị từ đối tượng biến dữ liệu vào từng vị trí đặt chỗ, đánh giá những biểu thức đã có sẵn trong mẫu và xuất ra chuỗi kết quả cuối cùng.

Ở thiết kế đúng, chỉ phần **mẫu template cố định** đi qua bước biên dịch cú pháp. Giá trị trong **biến dữ liệu** chỉ đi vào ở bước kết xuất và luôn được xử lý như nội dung bị động.

---

## 3. Phân biệt truyền biến dữ liệu với ghép đầu vào làm mã mẫu

Để thấy rõ ranh giới bảo mật, hãy xét một ví dụ trung lập là **dịch vụ tạo thiệp chúc mừng trực tuyến**. Người dùng chọn một mẫu thiệp có sẵn rồi nhập tên người nhận để máy chủ dựng ra tấm thiệp hoàn chỉnh.

### Cách an toàn: mẫu cố định nhận biến dữ liệu

Trong thiết kế chuẩn, khung thiệp được lưu cố định trong kho mã nguồn và chứa sẵn một vị trí đặt chỗ cho tên người nhận. Khi yêu cầu đến, ứng dụng gọi engine với hai đối số tách biệt: khung mẫu cố định và đối tượng dữ liệu chứa giá trị người dùng nhập.

```text
Luồng tách kênh an toàn (đầu vào chỉ là dữ liệu biến):

[Mẫu thiệp cố định] ──► Biên dịch một lần ──► [Cấu trúc mẫu đã chốt]
                                                        │
[Tên người nhận từ yêu cầu] ──► Truyền làm biến dữ liệu ┼──► Kết xuất an toàn
                                                        │
                                                        ▼
                                            [Thiệp hoàn chỉnh gửi trình duyệt]
```

Ví dụ ở mức khái niệm cho thấy hai kênh được tách riêng hoàn toàn:

```text
// Cách viết tách kênh (mẫu cố định, đầu vào nằm trong đối tượng dữ liệu)
mauThiepCoDinh = docTepMau("chuc-mung-co-ban")
ketQua = templateEngine.ketXuat(mauThiepCoDinh, {
  tenNguoiNhan: yeuCau.tenNguoiNhan
})
```

Nếu người dùng nhập một chuỗi chứa ký hiệu cú pháp của template engine vào ô tên người nhận, engine vẫn chỉ xem đó là văn bản bình thường cần in ra. Cấu trúc thực thi của mẫu thiệp không hề thay đổi.

### Cách gây lỗ hổng: ghép đầu vào vào chính chuỗi mẫu

Điểm gãy xảy ra khi lập trình viên ghép trực tiếp nội dung người dùng nhập vào chuỗi khung template rồi mới đưa cả chuỗi đã trộn cho engine biên dịch và kết xuất. Việc này thường xuất hiện khi ứng dụng cố dựng nhanh một đoạn mẫu động bằng cách nối chuỗi hoặc cho phép người dùng tự sửa nội dung mẫu trực tiếp.

```text
Luồng trộn kênh nguy hiểm (đầu vào trở thành mã nguồn template):

[Khung thiệp] + [Tên người nhận từ yêu cầu]
                     │
                     ▼  (nối chuỗi trước khi biên dịch)
        [Chuỗi mã mẫu đã bị trộn lẫn]
                     │
                     ▼  Biên dịch toàn bộ chuỗi
   [Cấu trúc thực thi chứa cả biểu thức từ đầu vào]
                     │
                     ▼  Đánh giá ngay trên máy chủ
    [Rò rỉ ngữ cảnh ứng dụng hoặc thực thi mã máy chủ]
```

Ví dụ ở mức khái niệm cho thấy đầu vào bị đẩy thẳng vào kênh mã mẫu:

```text
// Cách viết trộn kênh (đầu vào bị biên dịch như mã template)
chuoiMauDong = "Xin chào " + yeuCau.tenNguoiNhan + ", chúc mừng ngày đặc biệt."
ketQua = templateEngine.bienDichVaKetXuat(chuoiMauDong, {})
```

Khi `templateEngine.bienDichVaKetXuat` nhận `chuoiMauDong`, nó không có cách nào biết phần nào là chữ lập trình viên viết sẵn và phần nào đến từ yêu cầu HTTP. Nếu đầu vào chứa cú pháp hợp lệ của engine, toàn bộ đoạn đó sẽ được biên dịch và đánh giá như mã nguồn tin cậy của ứng dụng.

---

## 4. Vì sao template engine nguy hiểm khi dữ liệu trở thành mã mẫu

Nhiều người mới dễ hình dung template engine chỉ làm một việc đơn giản là tìm vị trí đặt chỗ rồi thay bằng chuỗi văn bản. Thực tế, phần lớn template engine hiện đại phía máy chủ mạnh hơn rất nhiều so với thao tác thay thế chuỗi tĩnh.

### Bộ đánh giá biểu thức tích hợp sẵn

Để hỗ trợ trình bày giao diện linh hoạt, template engine thường tích hợp sẵn **bộ đánh giá biểu thức (expression evaluator)** ngay trong tầng kết xuất. Mẫu template có thể thực hiện phép tính, rẽ nhánh điều kiện, duyệt mảng, gọi bộ lọc định dạng và gọi phương thức trên đối tượng dữ liệu được truyền vào.

Khi đầu vào người dùng trở thành một phần của chuỗi mẫu, người gửi yêu cầu gián tiếp sở hữu quyền viết biểu thức cho bộ đánh giá này chạy. Từ chỗ chỉ điền một chuỗi tên bình thường, đầu vào giờ có thể yêu cầu máy chủ thực hiện phép toán hoặc gọi thao tác xử lý bên trong ứng dụng.

### Quyền truy cập ngữ cảnh và đối tượng nội bộ của runtime

Template engine không chạy tách rời khỏi ứng dụng mà hoạt động ngay bên trong **môi trường chạy (runtime) phía máy chủ**. Trong lúc kết xuất, một biểu thức nằm trong mẫu thường nhìn thấy ngữ cảnh dựng trang, biến toàn cục của khung ứng dụng và chuỗi thuộc tính dẫn tới các đối tượng nội bộ của ngôn ngữ lập trình.

Từ các đối tượng nội bộ đó, một biểu thức không tin cậy có thể đi sâu hơn vào trạng thái đang chạy của ứng dụng. Phạm vi rủi ro lúc này vượt xa nội dung một tấm thiệp hay một trang web hiển thị.

### Ba mức hệ quả phổ biến trên máy chủ

Tuỳ vào năng lực của template engine và cách ứng dụng cấu hình ngữ cảnh kết xuất, SSTI có thể dẫn tới ba mức hệ quả tăng dần:

1. **Rò rỉ dữ liệu trong ngữ cảnh kết xuất:** biểu thức đọc được các biến nhạy cảm vốn chỉ dùng nội bộ để tính toán giao diện nhưng không định hiển thị ra ngoài.
2. **Đọc cấu hình và tệp phía máy chủ:** khi chạm được tới đối tượng cấu hình ứng dụng hoặc giao diện hệ thống của runtime, kẻ tấn công có thể xem biến môi trường, khoá kết nối hoặc tệp trên máy chủ.
3. **Thực thi mã trên máy chủ:** nếu biểu thức truy cập được cơ chế nạp mô-đun hoặc gọi tiến trình của runtime, đầu vào từ một ô văn bản bình thường có thể biến thành quyền chạy mã tuỳ ý dưới tài khoản hệ điều hành của ứng dụng.

Chính vì cầu nối từ **chuỗi văn bản mẫu** sang **ngữ cảnh runtime phía máy chủ** rất ngắn, SSTI thường được xếp vào nhóm lỗ hổng có mức độ nghiêm trọng cao.

---

## 5. So sánh nhanh giữa XSS phía trình duyệt và SSTI phía máy chủ

Cả XSS và SSTI đều có thể xuất phát từ một ô nhập liệu rồi hiển thị nội dung ra trang HTML, nên người mới học rất dễ nhầm hai lớp lỗ hổng này với nhau. Điểm khác biệt cốt lõi nằm ở **nơi mã được thông dịch và thực thi**.

| Tiêu chí           | XSS (kịch bản chéo trang)                        | SSTI (tiêm vào template phía máy chủ)                           |
| ------------------ | ------------------------------------------------ | --------------------------------------------------------------- |
| Nơi thực thi       | Trình duyệt của người xem trang                  | Máy chủ đang chạy ứng dụng web                                  |
| Trình thông dịch   | Bộ phân tích HTML và JavaScript của trình duyệt  | Template engine phía máy chủ                                    |
| Thời điểm xảy ra   | Sau khi máy chủ trả trang về trình duyệt         | Ngay trong lúc máy chủ biên dịch và kết xuất mẫu                |
| Dấu hiệu phân biệt | Đầu vào biến thành thẻ hoặc kịch bản trên trang  | Đầu vào bị máy chủ đánh giá như biểu thức trước khi sinh HTML   |
| Phạm vi ảnh hưởng  | Phiên làm việc và dữ liệu hiển thị của người xem | Ngữ cảnh ứng dụng, cấu hình, tệp tin và tiến trình trên máy chủ |

Có hai hệ quả thực tế bạn cần phân biệt rõ từ bảng trên:

- **Tự động thoát ký tự HTML không chặn được SSTI.** Thoát ký tự HTML giúp vô hiệu hoá thẻ kịch bản gửi xuống trình duyệt để phòng XSS, nhưng quá trình đó xảy ra sau hoặc độc lập với bước biên dịch chuỗi mẫu. Nếu đầu vào đã bị ghép vào mã mẫu trước khi biên dịch, engine vẫn đánh giá biểu thức trên máy chủ bất kể kết quả sau đó có được thoát ký tự HTML hay không.
- **SSTI có thể gây hại ngay cả khi kết quả không hiển thị trực tiếp.** Trong XSS, mã phải được trình duyệt của nạn nhân tải về và chạy mới tạo ra tác động. Với SSTI, chỉ cần máy chủ biên dịch và đánh giá chuỗi mẫu chứa đầu vào, tác động phía máy chủ đã xảy ra ngay trong yêu cầu đó.

Bạn sẽ học chi tiết cơ chế bảo mật phía trình duyệt và các biến thể XSS ở Chương 4. Trong Chương 3, trọng tâm là nhận diện và chặn đứng điểm trộn kênh xảy ra ngay trên máy chủ.

---

## 6. Cách phòng tránh và những điều không nên làm

### Cách phòng tránh theo nguyên tắc tách kênh

Biện pháp bền vững nhất để tránh SSTI quay về đúng nguyên lý gốc ở bài `01`: không bao giờ để dữ liệu từ bên ngoài đi vào kênh mã nguồn của template engine.

1. **Luôn truyền đầu vào làm biến dữ liệu vào template tĩnh.** Giữ toàn bộ tệp mẫu cố định trong mã nguồn hoặc kho tin cậy do lập trình viên kiểm soát. Mọi dữ liệu người dùng nhập chỉ đi qua đối tượng biến dữ liệu ở bước kết xuất, kèm bật chế độ tự động thoát ký tự đầu ra theo đúng ngữ cảnh.
2. **Hạn chế tối đa nhu cầu cho người dùng tự chỉnh mã mẫu.** Với các tính năng như tuỳ biến thiệp chúc mừng hay thư thông báo, hãy cung cấp danh sách mẫu dựng sẵn và cho người dùng chỉnh nội dung qua từng trường dữ liệu riêng biệt hoặc khối bố cục có cấu trúc thay vì nhập thẳng mã template.
3. **Dùng template không logic nếu bắt buộc cần cú pháp mẫu cho người dùng.** Trong tình huống nghiệp vụ thật sự yêu cầu người dùng tự đặt vị trí chèn biến, hãy chọn loại **logic-less template** chỉ cho phép thay thế tên biến đã định sẵn, không có bộ đánh giá biểu thức, không gọi phương thức và không chạm tới đối tượng runtime.
4. **Áp dụng môi trường cách ly nghiêm ngặt nếu cần dựng mẫu phức tạp.** Khi sản phẩm bắt buộc cho phép tuỳ biến sâu hơn, cần kết hợp sandbox giới hạn danh sách trắng hàm và thuộc tính được phép dùng, đặt giới hạn thời gian và bộ nhớ thực thi, đồng thời chạy tác vụ dựng mẫu trong tiến trình tách biệt có đặc quyền tối thiểu.

Bạn sẽ xem đoạn mã TypeScript minh hoạ cách truyền dữ liệu an toàn vào template cố định ở bài `07` cuối chương.

### Những điều không nên làm

Nhận diện các cách vá sai giúp bạn không tạo ra lớp phòng vệ dễ bị vượt qua khi ứng dụng mở rộng.

- **Không ghép đầu vào vào chuỗi mẫu rồi chặn bằng danh sách đen ký tự hoặc từ khoá.** Giống như lỗi truy vấn ở bài `02`, cách lọc chuỗi kiểu danh sách đen giữ nguyên kênh trộn lẫn, dễ bỏ sót cú pháp thay thế của engine và dễ làm hỏng nội dung văn bản hợp lệ của người dùng.
- **Không coi chế độ tự động thoát ký tự HTML là biện pháp phòng SSTI.** Cơ chế này chỉ bảo vệ tầng hiển thị trên trình duyệt chống XSS, không ngăn được engine biên dịch chuỗi đầu vào khi đầu vào bị nối trực tiếp vào nguồn mẫu.
- **Không tin tuyệt đối vào sandbox mặc định của một template engine đầy đủ tính năng.** Nhiều engine vốn thiết kế cho lập trình viên tin cậy nên vẫn có thể lộ đường đi gián tiếp tới đối tượng nội bộ của runtime; sandbox chỉ nên là lớp phòng thủ bổ sung sau khi đã loại bỏ nhu cầu thực thi mã mẫu không tin cậy.
- **Không xem dữ liệu đọc lại từ cơ sở dữ liệu là an toàn để nối vào chuỗi mẫu.** Nếu người dùng lưu một mẫu thiệp hoặc chữ ký cá nhân vào kho dữ liệu rồi ứng dụng lấy chuỗi đó ghép làm mã mẫu ở lần hiển thị sau, điểm tiêm template vẫn hình thành nguyên vẹn.

---

## 7. Tóm tắt và bước tiếp theo

Bạn có thể tóm gọn bài học này trong bốn điểm chính sau:

1. Template engine phía máy chủ tách việc dựng nội dung thành hai vai trò: **mẫu template cố định** (mã chỉ thị) và **biến dữ liệu** (giá trị bị động).
2. Lỗ hổng **SSTI** xảy ra khi ứng dụng nối thẳng đầu vào người dùng vào chuỗi mã mẫu trước khi biên dịch, phá vỡ ranh giới giữa dữ liệu và mã theo đúng nguyên lý ở bài `01`.
3. Điểm nguy hiểm của SSTI nằm ở việc template engine có bộ đánh giá biểu thức và chạy ngay trong runtime phía máy chủ, nên có thể dẫn tới rò rỉ cấu hình hoặc thực thi mã trên máy chủ — nghiêm trọng hơn và khác bản chất so với XSS phía trình duyệt.
4. Cách phòng tránh triệt để là luôn truyền đầu vào qua biến dữ liệu của template cố định; nếu nghiệp vụ bắt buộc cho người dùng chỉnh mẫu, chỉ dùng template không logic hoặc môi trường cách ly nghiêm ngặt có đặc quyền tối thiểu.

Ở bài `04` tiếp theo, bạn sẽ áp dụng cùng nguyên lý tách kênh dữ liệu và lệnh cho trình thông dịch thứ tư của Chương 3 là shell của hệ điều hành, trước khi tổng hợp mã phòng tránh hoàn chỉnh ở bài `07`.
