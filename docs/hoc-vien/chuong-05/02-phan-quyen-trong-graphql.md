# Mô hình phân quyền trong GraphQL

> Tài liệu nguyên lý mức `L0` thuộc Chương 5 dành cho người học.
>
> Bài viết giải thích kiến trúc xử lý truy vấn của GraphQL, lý do phân quyền ở tầng trường và tầng đối tượng khác hẳn phân quyền ở tầng endpoint, cùng các rủi ro đặc thù đi kèm.

---

## 1. Kiến trúc GraphQL: một endpoint duy nhất và đồ thị dữ liệu

Trong mô hình REST quen thuộc, mỗi loại tài nguyên và hành động thường gắn với một đường dẫn cùng phương thức HTTP riêng biệt. Ví dụ, việc đọc danh sách sách, xem hồ sơ độc giả hay lập phiếu mượn thường nằm ở ba đường dẫn khác nhau, nên máy chủ dễ dàng gắn bộ kiểm tra quyền riêng cho từng đường dẫn đó.

**GraphQL** tổ chức giao tiếp theo một cách hoàn toàn khác. Thay vì mở hàng chục đường dẫn cố định, máy chủ GraphQL thường chỉ tiếp nhận mọi yêu cầu đọc (`query`) và ghi (`mutation`) qua **một endpoint HTTP duy nhất**, phổ biến là `POST /graphql`.

Bên trong thân yêu cầu, người gọi gửi một câu truy vấn mô tả chính xác hình dạng dữ liệu mình muốn nhận về. Máy chủ đối chiếu câu truy vấn với một **lược đồ (schema)** gồm các kiểu dữ liệu và các trường nối với nhau thành một đồ thị, rồi gọi lần lượt từng hàm giải quyết (**resolver**) ứng với từng trường để gom kết quả.

Hệ quả trực tiếp là lớp kiểm tra ở cổng vào HTTP chỉ biết người dùng đã đăng nhập hay chưa. Cổng vào đó không thể tự đoán trước truy vấn bên trong sẽ đi tới đối tượng nào, rẽ sang nhánh quan hệ nào hay yêu cầu đọc trường nhạy cảm nào trên đồ thị.

---

## 2. Khác biệt giữa phân quyền tầng endpoint và tầng trường

Khi chuyển từ REST sang GraphQL, bài toán phân quyền dịch chuyển từ việc canh giữ các cánh cửa đường dẫn sang việc bảo vệ từng nút và từng cạnh trên đồ thị dữ liệu. Sự khác biệt căn bản này thể hiện rõ ở hai đặc điểm của đồ thị: một đối tượng có thể được đi tới từ nhiều đường khác nhau, và các trường trên cùng một đối tượng có mức độ nhạy cảm khác nhau.

### 2.1. Ví dụ minh hoạ: hệ thống thư viện đại học

Hãy xét một ví dụ trung lập là **hệ thống thư viện đại học** cung cấp API bằng GraphQL. Lược đồ rút gọn gồm ba kiểu dữ liệu liên kết với nhau là sách (`Book`), độc giả (`Member`) và phiếu mượn (`LoanRecord`):

```graphql
type Book {
  code: ID
  title: String
  availableCopies: Int
  recentLoans: [LoanRecord]
}

type LoanRecord {
  id: ID
  borrowedAt: String
  dueAt: String
  book: Book
  borrower: Member
}

type Member {
  id: ID
  displayName: String
  phoneNumber: String
  fineBalance: Int
  librarianNote: String
  loans: [LoanRecord]
}

type Query {
  book(code: ID): Book
  member(id: ID): Member
  me: Member
}
```

Trong quy định nghiệp vụ của thư viện, mọi độc giả đều được tra cứu thông tin công khai của sách và xem lịch sử mượn của chính mình qua trường `me`. Chỉ có thủ thư mới được xem hồ sơ, số điện thoại, tiền phạt hay ghi chú kỷ luật của độc giả khác.

### 2.2. Cùng một đối tượng nhưng có nhiều đường đi tới

Nếu xây dựng bằng REST, nhóm phát triển có thể đặt một quy tắc gọn gàng ở đường dẫn `GET /api/members/:id` để chỉ cho phép chính chủ hoặc thủ thư truy cập. Trong GraphQL, kiểm tra tương tự ở resolver gốc `Query.member(id)` là hoàn toàn chưa đủ.

Hãy nhìn hai đường đi khác nhau trên cùng đồ thị của thư viện để chạm tới đối tượng `Member`:

```text
Đường trực tiếp:
  Query.member(id) ──────────────────────────► Member   (có kiểm tra quyền chặt)

Đường vòng qua quan hệ lồng nhau:
  Query.book(code) ─► Book.recentLoans ─► LoanRecord.borrower ─► Member
      (công khai)         (quên kiểm quyền?)     (quên kiểm quyền?)
```

Ở đường trực tiếp, độc giả thường bị chặn ngay khi gọi `member(id)` của người khác. Tuy nhiên, giả sử người phát triển mở thêm trường liên kết `recentLoans` trên kiểu `Book` cho thủ thư dùng nhưng quên kiểm tra quyền trong resolver của `recentLoans` hoặc `borrower`. Khi đó, độc giả thường chỉ cần đi từ một cuốn sách công khai là chạm tới trọn vẹn phiếu mượn và hồ sơ `Member` của người khác.

Đây là điểm khác biệt lớn nhất so với mô hình endpoint. Trong GraphQL, việc thêm một trường liên kết mới giữa hai kiểu có thể vô tình tạo ra một lối rẽ vòng qua toàn bộ lớp kiểm tra quyền đã đặt ở nhánh truy vấn gốc.

### 2.3. Các trường trên cùng một đối tượng có mức độ nhạy cảm khác nhau

Sự khác biệt thứ hai nằm ngay bên trong từng kiểu đối tượng. Trên cùng kiểu `Member`, trường `displayName` có thể được hiển thị công khai bên cạnh nhận xét sách, trong khi `phoneNumber`, `fineBalance` và `librarianNote` là thông tin riêng tư hoặc nội bộ của thủ thư.

Trong REST, hai mức dữ liệu này thường nằm ở hai endpoint tách biệt, chẳng hạn một đường dẫn trả hồ sơ công khai rút gọn và một đường dẫn khác dành riêng cho chính chủ hoặc thủ thư. Trong GraphQL, tất cả các trường đó thường nằm chung trên cùng một kiểu `Member`, và người gọi tự chọn danh sách trường muốn nhận trong câu truy vấn.

Vì vậy, kiểm tra quyền ở mức đối tượng đôi khi vẫn chưa đủ. Máy chủ phải phân quyền xuống tới **tầng trường (field-level authorization)** để quyết định người gọi hiện tại được đọc trường nào trên đối tượng đó và bị từ chối ở trường nào.

### 2.4. Bảng so sánh hai mô hình phân quyền

Bảng dưới đây đối chiếu trực tiếp hai mô hình theo sáu tiêu chí thiết kế cốt lõi:

| Tiêu chí                          | Phân quyền tầng endpoint (REST)                                                 | Phân quyền tầng trường và đối tượng (GraphQL)                                     |
| --------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Điểm đặt kiểm tra quyền           | Gắn ở từng đường dẫn và phương thức HTTP (middleware hoặc controller).          | Gắn ở lớp dịch vụ nghiệp vụ và từng resolver của đối tượng hoặc trường nhạy cảm.  |
| Số đường dẫn tới một đối tượng    | Thường ít và cố định theo danh sách endpoint được khai báo.                     | Có thể có nhiều đường vòng qua các trường liên kết lồng nhau trên đồ thị.         |
| Phân tách độ nhạy cảm từng trường | Thường tách thành nhiều endpoint hoặc nhiều mẫu phản hồi riêng cho từng vai.    | Các trường công khai và nhạy cảm nằm chung trên một kiểu, phải lọc ở từng trường. |
| Rủi ro khi thêm quan hệ mới       | Chỉ ảnh hưởng đường dẫn mới tạo nếu không dùng chung phản hồi cũ.               | Thêm một trường liên kết có thể mở lối vòng qua kiểm tra quyền ở nhánh gốc.       |
| Cách kiểm soát tập trung          | Tập trung theo bảng định tuyến (route table) và middleware theo nhóm đường dẫn. | Tập trung quy tắc quyền tại lớp dịch vụ dùng chung mà mọi resolver đều phải gọi.  |
| Tác động khi một điểm kiểm bị hở  | Lộ dữ liệu trong phạm vi phản hồi cố định của endpoint đó.                      | Có thể kéo theo việc đi sâu qua nhiều quan hệ liên tiếp sang các kiểu khác.       |

---

## 3. Đặt kiểm tra quyền ở đâu trong kiến trúc GraphQL

Để mô hình phân quyền trong GraphQL không bị rò rỉ khi lược đồ phình to, bạn cần phân rõ trách nhiệm của ba lớp xử lý trên máy chủ.

**Lớp cổng vào HTTP (endpoint middleware)** chỉ nên đảm nhiệm bước xác thực danh tính và khởi tạo ngữ cảnh người gọi (gồm mã định danh và vai trò lấy từ phiên đã xác thực trên máy chủ). Lớp này cũng thực hiện các kiểm tra kỹ thuật chung như giới hạn kích thước gói tin, nhưng không thể thay thế kiểm tra quyền cho từng nhánh dữ liệu bên trong.

**Lớp dịch vụ nghiệp vụ (service layer)** là nơi đặt các quy tắc phân quyền cốt lõi cho đối tượng và hành động. Mọi resolver — từ truy vấn gốc như `Query.member` cho tới trường liên kết như `Book.recentLoans` hay `LoanRecord.borrower` — đều phải lấy dữ liệu thông qua lớp dịch vụ này kèm theo ngữ cảnh người gọi. Khi quy tắc quyền nằm tập trung ở một chỗ duy nhất, dù đồ thị có thêm bao nhiêu đường nối mới thì mọi lối đi tới `LoanRecord` hay `Member` đều qua cùng một chốt kiểm soát.

**Tầng trường (field resolver hoặc chính sách gắn theo trường)** chịu trách nhiệm cho các thuộc tính có độ nhạy cảm cao hơn phần còn lại của đối tượng. Với ví dụ thư viện, resolver của `Member.fineBalance` và `Member.librarianNote` cần kiểm tra riêng ngữ cảnh người gọi theo nguyên tắc mặc định từ chối, chỉ trả dữ liệu khi người gọi là chính chủ hoặc thủ thư hợp lệ.

---

## 4. Ba rủi ro đặc thù đi kèm truy vấn linh hoạt của GraphQL

Ngoài bài toán phân quyền theo đồ thị, tính linh hoạt trong cách GraphQL mô tả và thực thi truy vấn còn kéo theo ba rủi ro bảo mật đặc thù mà bạn cần tính tới ngay từ giai đoạn thiết kế.

### 4.1. Lược đồ tự mô tả (Introspection)

GraphQL tích hợp sẵn cơ chế **introspection**, cho phép người gọi hỏi trực tiếp máy chủ để nhận danh sách toàn bộ kiểu dữ liệu, trường, tham số và thao tác ghi hiện có trong lược đồ. Nhờ cơ chế này, các công cụ lập trình có thể tự sinh tài liệu, gợi ý cú pháp và kiểm tra kiểu dữ liệu rất thuận tiện trong giai đoạn phát triển.

Tuy nhiên, nếu cơ chế này vẫn mở công khai ở môi trường vận hành của ứng dụng đóng, máy chủ đang tự cung cấp bản đồ đầy đủ về cấu trúc bên trong của mình. Mọi trường nội bộ, trường liên kết thử nghiệm hay thao tác ghi chưa gắn trên giao diện đều có thể bị nhìn thấy ngay. Điều này mở rộng bề mặt trinh sát và làm lộ nhanh các điểm yếu nếu đâu đó thiếu kiểm tra quyền.

Ở môi trường vận hành của ứng dụng đóng, nguyên tắc phổ biến là tắt introspection cho người dùng ngoài. Dù vậy, bạn cần nhớ rõ rằng tắt introspection chỉ giảm khả năng thu thập thông tin về lược đồ, chứ hoàn toàn không phải là cơ chế phân quyền cho các trường nhạy cảm.

### 4.2. Truy vấn lồng sâu và bùng nổ độ phức tạp

Trên đồ thị dữ liệu, các kiểu thường tham chiếu chéo qua lại theo hai chiều. Trong ví dụ thư viện, từ một cuốn `Book` có thể đọc danh sách `recentLoans`, từ mỗi phiếu mượn đi sang `borrower`, rồi từ `borrower` lại đọc danh sách `loans` và quay lại `book`.

Một câu truy vấn hoàn toàn hợp lệ về mặt cú pháp có thể lặp vòng liên kết này sâu nhiều tầng. Nếu máy chủ thực thi mù quáng mà không tính trước chi phí, số lượng bản ghi cần tải và số truy vấn cơ sở dữ liệu có thể phình to theo cấp số nhân chỉ từ một yêu cầu HTTP rất ngắn, dẫn tới cạn CPU, đầy bộ nhớ hoặc treo kết nối dữ liệu.

Để kiểm soát rủi ro này, máy chủ GraphQL cần hai lớp chặn ngay trước khi chạy resolver: **giới hạn độ sâu tối đa** (query depth limit) để cắt các truy vấn lồng vượt ngưỡng cho phép, và **phân tích độ phức tạp truy vấn** (query complexity) để chấm điểm chi phí ước tính rồi từ chối câu truy vấn vượt ngân sách.

### 4.3. Gộp truy vấn và dùng bí danh (Batching và Aliasing)

Một đặc tính linh hoạt khác của GraphQL là cho phép người gọi gom nhiều nhánh xử lý vào cùng một yêu cầu HTTP tới `/graphql`. Cách thứ nhất là đặt nhiều **bí danh (alias)** để gọi lặp lại cùng một trường hoặc thao tác nhiều lần trong một câu truy vấn. Cách thứ hai là gửi một mảng nhiều câu truy vấn độc lập trong cùng một thân yêu cầu (**query batching**) nếu máy chủ bật tính năng xử lý theo lô.

Hãy hình dung trên hệ thống thư viện một câu truy vấn đặt nhiều bí danh nối tiếp nhau cho cùng thao tác kiểm tra trạng thái sách:

```graphql
query CheckMultipleBooks {
  first: book(code: "BK-101") {
    title
    availableCopies
  }
  second: book(code: "BK-102") {
    title
    availableCopies
  }
  third: book(code: "BK-103") {
    title
    availableCopies
  }
}
```

Về mặt chức năng, gom vài truy vấn nhỏ giúp giao diện giảm số vòng gọi mạng. Nhưng xét ở góc độ bảo mật, nếu lớp giới hạn tần suất (rate limiter) ở cổng vào chỉ đếm số lượng yêu cầu HTTP — ví dụ cho phép tối đa 20 yêu cầu trong một phút — thì một yêu cầu duy nhất chứa hàng trăm bí danh hoặc hàng chục truy vấn gộp vẫn chỉ bị tính là một lượt gọi.

Sự lệch pha này làm vô hiệu hoá cơ chế chống thử sai mã nhạy cảm, chống dò dữ liệu hàng loạt và chống lạm dụng tài nguyên. Vì vậy, kiểm soát tần suất trong GraphQL phải kết hợp giới hạn số bí danh, giới hạn hoặc tắt xử lý lô khi không cần thiết, và tính hạn mức theo **chi phí thao tác thực tế** thay vì chỉ đếm số gói tin HTTP.

---

## 5. Những hiểu nhầm thường gặp và điều không nên làm

Hiểu rõ các lỗi thiết kế hay gặp giúp bạn tránh tạo kẽ hở khi làm việc với API dạng đồ thị:

- **Không đặt toàn bộ kỳ vọng phân quyền vào lớp middleware ở đường dẫn `/graphql`.** Một cổng vào duy nhất chỉ xác minh được danh tính người gọi, không thể biết truy vấn bên trong đang chạm vào đối tượng hay trường nhạy cảm nào.
- **Không chỉ kiểm tra quyền ở truy vấn gốc rồi mặc định các trường liên kết con đều an toàn.** Một đối tượng có thể được tiếp cận từ nhiều nhánh quan hệ khác nhau, nên mọi nhánh dẫn tới dữ liệu nhạy cảm đều phải đi qua kiểm tra quyền.
- **Không sao chép điều kiện kiểm tra quyền rải rác trong từng resolver.** Quy tắc phân tán rất dễ lệch nhau và bị bỏ sót mỗi khi thêm trường liên kết mới; hãy đặt logic phân quyền tập trung tại lớp dịch vụ nghiệp vụ dùng chung.
- **Không coi việc tắt introspection là biện pháp bảo vệ dữ liệu.** Ẩn lược đồ chỉ làm giảm thông tin phơi bày ra ngoài, không thể ngăn người gọi truy vấn đúng tên trường nếu resolver hoặc lớp dịch vụ thiếu kiểm tra quyền.
- **Không dùng duy nhất bộ đếm yêu cầu HTTP để giới hạn tần suất cho GraphQL.** Bí danh và gộp truy vấn cho phép nhồi nhiều thao tác vào một yêu cầu duy nhất, nên máy chủ cần kiểm soát đồng thời độ sâu, độ phức tạp và chi phí thực thi.

---

## 6. Tóm tắt và bước tiếp theo

Bạn có thể ghi nhớ bốn điểm cốt lõi về mô hình phân quyền trong GraphQL:

1. GraphQL gom mọi thao tác đọc và ghi qua một endpoint duy nhất rồi duyệt đồ thị bằng từng resolver, nên kiểm tra ở tầng đường dẫn không thể thay thế kiểm tra ở tầng đối tượng và tầng trường.
2. Cùng một đối tượng có thể được đi tới qua nhiều nhánh quan hệ lồng nhau, và các trường trên cùng một đối tượng có thể mang mức độ nhạy cảm khác nhau.
3. Quy tắc phân quyền cần đặt tập trung ở lớp dịch vụ nghiệp vụ mà mọi resolver đều gọi qua, kết hợp kiểm tra riêng cho các trường nhạy cảm theo nguyên tắc mặc định từ chối.
4. Bên cạnh phân quyền, máy chủ GraphQL cần kiểm soát chặt ba rủi ro đặc thù là lược đồ tự mô tả (introspection), truy vấn lồng sâu quá mức và việc gộp nhiều thao tác bằng bí danh hoặc lô truy vấn.

Với hai bài đầu của Chương 5, bạn đã hoàn thành mạch kiến thức về bề mặt API và phân quyền trong GraphQL. Ở hai bài tiếp theo, bạn sẽ chuyển sang mạch xử lý tệp trên máy chủ — bắt đầu từ **xử lý đường dẫn tệp** rồi đến **tiếp nhận tệp từ người dùng** — trước khi bài cuối tổng hợp các mẫu phòng tránh kèm mã ví dụ cụ thể.
