# Xử lý đường dẫn tệp

> Tài liệu nguyên lý mức `L0` thuộc Chương 5 dành cho người học.
>
> Bài này giải thích cách hệ điều hành phân giải đường dẫn tệp, nguyên nhân gốc tạo ra lỗi duyệt đường dẫn và cách phòng tránh đúng ở phía máy chủ.

---

## 1. Đường dẫn tuyệt đối, đường dẫn tương đối và liên kết tượng trưng

Nhiều ứng dụng web cần đọc hoặc ghi tệp trên máy chủ, chẳng hạn tải tài liệu hướng dẫn, xuất hoá đơn hoặc trả ảnh bản đồ. Để tránh mở nhầm tệp ngoài ý muốn, bạn cần phân biệt rõ cách hệ điều hành hiểu các dạng đường dẫn.

**Đường dẫn tuyệt đối** (absolute path) chỉ định vị trí của một tệp tính từ gốc của hệ thống tệp, ví dụ `/srv/bus-maps/route-01.png`. Ý nghĩa của nó không thay đổi dù ứng dụng đang chạy ở thư mục làm việc nào.

**Đường dẫn tương đối** (relative path) chỉ định vị trí tính từ một thư mục làm việc hoặc một thư mục gốc cho trước. Loại đường dẫn này có thể chứa các đoạn điều hướng như `.` để chỉ thư mục hiện tại và `..` để đi ngược lên thư mục cha.

**Thư mục gốc cho phép** (base directory) là ranh giới logic mà người phát triển muốn giữ mọi thao tác tệp nằm gọn bên trong. Hệ điều hành không tự hiểu ranh giới này mà chỉ mở đúng vị trí sau khi phân giải xong toàn bộ đường dẫn nhận được.

**Liên kết tượng trưng** (symbolic link, gọi tắt là symlink) là một mục nằm trong thư mục nhưng trỏ tới một tệp hoặc thư mục khác trên đĩa. Về mặt tên gọi, liên kết đó trông như đang nằm bên trong thư mục gốc cho phép, nhưng dữ liệu thực tế có thể nằm ở một vùng hoàn toàn khác.

| Khái niệm            | Cách hệ điều hành xử lý                                           | Lưu ý khi kiểm soát truy cập                                       |
| -------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------ |
| Đường dẫn tuyệt đối  | Đi thẳng từ gốc hệ thống tệp                                      | Có thể ghi đè thư mục gốc khi ghép bằng một số hàm chuẩn           |
| Đường dẫn tương đối  | Đi từ thư mục hiện tại, giải quyết các đoạn điều hướng cha và con | Dễ dẫn ra ngoài thư mục cho phép nếu không kiểm tra vị trí cuối    |
| Liên kết tượng trưng | Theo đích liên kết trên hệ thống tệp thực tế                      | Đường dẫn chuỗi trông hợp lệ nhưng đích mở thực lại vượt ranh giới |

---

## 2. Nguyên lý lỗi duyệt đường dẫn (Path Traversal)

**Lỗi duyệt đường dẫn** (Path Traversal) xảy ra khi ứng dụng ghép trực tiếp đầu vào từ người dùng vào đường dẫn thư mục gốc rồi gọi hàm đọc hoặc ghi tệp của hệ điều hành. Nếu không xác minh vị trí đích cuối cùng, thao tác tệp có thể thoát ra khỏi thư mục dự kiến.

Bản chất của lỗi này nằm ở khoảng cách giữa giả định của ứng dụng và hành vi thực tế của hệ thống tệp. Ứng dụng giả định đầu vào chỉ là một tên tệp đơn lẻ nằm trong thư mục gốc, trong khi hệ điều hành luôn phân giải mọi đoạn điều hướng tương đối và liên kết có trong chuỗi đường dẫn.

### Ví dụ minh hoạ: dịch vụ tải bản đồ tuyến xe buýt

Giả sử một dịch vụ giao thông công cộng lưu ảnh bản đồ các tuyến xe buýt trong thư mục `/srv/bus-maps`. Khi người dùng chọn một tuyến, ứng dụng nhận tên tệp từ tham số yêu cầu, nối vào `/srv/bus-maps` rồi đọc tệp ảnh trả về.

```text
Luồng ghép chuỗi trực tiếp (dễ vượt ranh giới):

  Đầu vào người dùng ──▶ Ghép chuỗi vào /srv/bus-maps ──▶ Hệ điều hành phân giải
                                                          đoạn điều hướng cha / symlink
                                                                   │
                                                                   ▼
                                                          Mở tệp ngoài /srv/bus-maps


Luồng chuẩn hoá và kiểm tra ranh giới (an toàn):

  Đầu vào người dùng ──▶ Chuẩn hoá đường dẫn (resolve) ──▶ Phân giải đường dẫn thực (realpath)
                                                                   │
                                                                   ▼
                                                          Khẳng định bắt đầu bằng
                                                          "/srv/bus-maps/"
                                                            ├── Đúng ──▶ Cho phép đọc
                                                            └── Sai  ──▶ Từ chối yêu cầu
```

Ở luồng đầu tiên, chỉ cần đầu vào chứa đoạn điều hướng quay lên thư mục cha hoặc bắt đầu như một đường dẫn tuyệt đối, đường dẫn cuối cùng sau khi hệ điều hành phân giải sẽ rời khỏi `/srv/bus-maps`. Nếu ứng dụng có quyền đọc trên hệ thống tệp, các tệp cấu hình hoặc dữ liệu nội bộ ngoài thư mục bản đồ có thể bị đọc trái phép.

Với các chức năng ghi tệp, hệ quả còn nghiêm trọng hơn vì thao tác vượt thư mục có thể ghi đè tệp cấu hình, dữ liệu nghiệp vụ hoặc mã nguồn của chính ứng dụng. Nguyên nhân gốc trong cả hai trường hợp đều giống nhau: tin vào hình thức bề ngoài của chuỗi đầu vào thay vì xác minh vị trí đích thực sự.

---

## 3. Vai trò của chuẩn hoá đường dẫn và liên kết tượng trưng

Để kiểm tra xem một đường dẫn có nằm trong thư mục gốc hay không, máy chủ phải đưa đường dẫn đó về dạng duy nhất trước khi so sánh. Quá trình này gọi là **chuẩn hoá đường dẫn** (canonicalization).

Chuẩn hoá ở mức chuỗi, chẳng hạn bằng `path.resolve` trong Node.js, sẽ rút gọn các dấu phân cách dư thừa, giải quyết các đoạn `.` và `..`, rồi trả về một đường dẫn tuyệt đối duy nhất. Bước này giúp loại bỏ sự nhập nhằng về mặt cú pháp chuỗi.

Tuy nhiên, chuẩn hoá thuần chuỗi chưa kiểm tra trạng thái thực tế trên đĩa nên không phát hiện được liên kết tượng trưng. Giả sử bên trong `/srv/bus-maps` có một liên kết tượng trưng trỏ ra một tệp ở thư mục khác.

Khi chạy `path.resolve`, đường dẫn kết quả vẫn bắt đầu bằng `/srv/bus-maps/`, trông hoàn toàn hợp lệ về mặt chuỗi. Chỉ đến khi hệ điều hành mở tệp và đi theo liên kết đó, dữ liệu nằm ngoài thư mục gốc mới bị truy cập.

Để khép kín lỗ hổng này, ứng dụng cần phân giải **đường dẫn thực** (real path) bằng hàm hệ thống như `fs.realpath`. Hàm này lần theo toàn bộ liên kết tượng trưng từ gốc hệ thống tệp tới đích cuối cùng, cho bạn biết chính xác tệp thật đang nằm ở đâu trên đĩa.

Khi cả thư mục gốc lẫn đường dẫn đích đều đã qua `realpath`, phép kiểm tra ranh giới mới phản ánh đúng vị trí vật lý thực tế. Bất kỳ liên kết tượng trưng nào trỏ ra ngoài thư mục cho phép sẽ bị lộ đích thật và bị chặn ngay trước bước mở tệp.

---

## 4. Vì sao chỉ lọc chuỗi đơn giản không đủ

Khi mới gặp lỗi duyệt đường dẫn, nhiều người chọn cách tìm và xoá vài ký tự đặc biệt trong đầu vào thay vì chuẩn hoá đường dẫn. Cách tiếp cận theo danh sách đen này rất dễ bỏ sót và không nên dùng làm biện pháp bảo vệ chính.

### Xoá chuỗi quay về thư mục cha một lần duy nhất

Nếu mã nguồn chỉ chạy một phép thay thế để xoá đoạn điều hướng cha đúng một lượt, chuỗi đầu vào được lồng ghép sẽ tách phần giữa ra rồi ghép các phần còn lại thành một đoạn điều hướng hợp lệ mới. Việc lặp vòng thay thế cũng chỉ xử lý triệu chứng bề mặt mà không chứng minh được đích cuối cùng nằm trong thư mục gốc.

### Danh sách đen bỏ sót khác biệt về dấu phân cách và tầng giải mã

Một yêu cầu HTTP thường đi qua nhiều lớp như máy chủ trung gian, khung ứng dụng web rồi mới tới hàm xử lý tệp. Nếu bộ lọc chuỗi chạy trước một bước giải mã ở tầng sau, hoặc chỉ chặn một kiểu dấu phân cách trong khi hệ điều hành chấp nhận thêm kiểu khác, chuỗi vượt thư mục vẫn có thể xuất hiện lại ở bước mở tệp.

### Bỏ qua trường hợp đầu vào là đường dẫn tuyệt đối

Nhiều hàm chuẩn hoá như `path.resolve(baseDir, input)` sẽ bỏ qua hoàn toàn `baseDir` nếu `input` mang dạng đường dẫn tuyệt đối. Nếu bạn chỉ lọc đoạn đi lên thư mục cha mà quên kiểm tra lại ranh giới sau khi `resolve`, đường dẫn tuyệt đối vẫn trỏ thẳng ra ngoài thư mục gốc.

### Chỉ kiểm tra phần mở rộng ở cuối tên tệp

Kiểm tra tên tệp kết thúc bằng `.png` hay `.pdf` chỉ khẳng định phần đuôi của chuỗi. Nó không ngăn được đường dẫn trỏ sang một tệp có cùng phần mở rộng nằm ở thư mục khác ngoài phạm vi cho phép.

### So sánh tiền tố nhưng thiếu dấu phân cách ranh giới

Đây là lỗi vá rất hay gặp ngay cả khi đã dùng `path.resolve` và `realpath`. Giả sử thư mục gốc là `/srv/bus-maps`, còn hệ thống có thêm một thư mục cùng cấp là `/srv/bus-maps-internal`.

Nếu mã nguồn chỉ kiểm tra đường dẫn đích bắt đầu bằng `/srv/bus-maps` mà không gắn thêm dấu phân cách thư mục (`path.sep`), mọi tệp trong `/srv/bus-maps-internal` đều vượt qua phép so sánh này. Luôn phải gắn dấu phân cách ranh giới ở cuối đường dẫn thư mục gốc trước khi đối chiếu tiền tố.

| Cách vá sai thường gặp               | Vì sao thất bại                                  | Cách xử lý đúng                                           |
| ------------------------------------ | ------------------------------------------------ | --------------------------------------------------------- |
| Thay thế đoạn điều hướng cha một lần | Chuỗi lồng nhau tự ghép lại sau khi cắt bỏ       | Chuẩn hoá toàn bộ đường dẫn và kiểm tra ranh giới cuối    |
| Chặn vài ký tự theo danh sách đen    | Bỏ sót khác biệt dấu phân cách và thứ tự giải mã | Dùng mã định danh ánh xạ hoặc kiểm tra đường dẫn thực     |
| Chỉ kiểm tra phần mở rộng tệp        | Không chứng minh tệp nằm trong thư mục gốc       | Kiểm tra vị trí thực sau `realpath` rồi mới xét định dạng |
| So sánh tiền tố thiếu `path.sep`     | Khớp nhầm thư mục cùng cấp có chung phần đầu tên | So sánh với thư mục gốc đã gắn đúng một dấu `path.sep`    |

---

## 5. Cách phòng đúng

Nguyên tắc cốt lõi khi xử lý đường dẫn tệp là không bao giờ tin hình thức chuỗi do người dùng gửi lên. Tuỳ yêu cầu nghiệp vụ, bạn chọn một trong hai hướng dưới đây theo đúng thứ tự ưu tiên.

### 5.1 Ưu tiên hàng đầu: ánh xạ bằng mã định danh gián tiếp và danh sách trắng

Cách an toàn nhất là tách hoàn toàn đầu vào người dùng khỏi hệ thống tệp. Người dùng chỉ gửi một mã định danh trừu tượng như mã tuyến xe buýt, còn máy chủ tra cứu trong danh sách trắng cố định hoặc cơ sở dữ liệu để lấy tên tệp nội bộ tương ứng.

Khi mã định danh không tồn tại trong bảng ánh xạ, máy chủ từ chối ngay yêu cầu. Chuỗi do người dùng gửi không bao giờ được nối vào đường dẫn đĩa, nhờ đó loại bỏ tận gốc lỗi duyệt đường dẫn.

```ts
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const MAP_STORAGE_DIR = '/srv/bus-maps';

const ROUTE_MAP_ALLOWLIST: Readonly<Record<string, string>> = {
  'route-01': 'route-01.png',
  'route-08': 'route-08.png',
  'route-19': 'route-19.png',
};

type MapLoadResult = { ok: true; data: Buffer } | { ok: false; reason: 'NOT_FOUND' };

export async function loadBusMapByRouteId(routeId: string): Promise<MapLoadResult> {
  // Kiểm tra khoá riêng của bảng ánh xạ để tránh khớp nhầm thuộc tính kế thừa.
  if (!Object.prototype.hasOwnProperty.call(ROUTE_MAP_ALLOWLIST, routeId)) {
    return { ok: false, reason: 'NOT_FOUND' };
  }

  const fileName = ROUTE_MAP_ALLOWLIST[routeId];
  if (fileName === undefined) {
    return { ok: false, reason: 'NOT_FOUND' };
  }

  const filePath = path.join(MAP_STORAGE_DIR, fileName);
  const data = await readFile(filePath);
  return { ok: true, data };
}
```

### 5.2 Khi bắt buộc dùng tên tệp: chuẩn hoá và khẳng định ranh giới

Trong một số hệ thống xuất tệp hoặc kho tài liệu tĩnh, ứng dụng buộc phải nhận tên tệp từ đầu vào. Khi đó, bạn phải đi đủ bốn bước sau trước khi mở tệp:

1. Từ chối sớm đầu vào rỗng hoặc chứa ký tự null (`\0`), và giới hạn định dạng tên tệp theo danh sách trắng nếu nghiệp vụ chỉ cần tên tệp phẳng trong một thư mục.
2. Phân giải đường dẫn thực của thư mục gốc bằng `fs.realpath`.
3. Tạo đường dẫn ứng viên bằng `path.resolve(realBaseDir, requestedName)` và khẳng định đường dẫn này bắt đầu bằng `realBaseDir` kèm `path.sep`.
4. Gọi `fs.realpath` trên đường dẫn ứng viên để mở mọi liên kết tượng trưng, rồi khẳng định lại một lần nữa đường dẫn thực kết quả vẫn bắt đầu bằng `realBaseDir` kèm `path.sep`.

Đoạn mã TypeScript dưới đây minh hoạ đầy đủ trình tự bảo vệ cho thao tác đọc tệp bản đồ:

```ts
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';

type SafeReadResult =
  { ok: true; data: Buffer } | { ok: false; reason: 'INVALID_PATH' | 'NOT_FOUND' };

function isPathInsideBase(targetPath: string, realBaseDir: string): boolean {
  // Gắn đúng một dấu phân cách ở cuối thư mục gốc để tránh khớp nhầm thư mục cùng tiền tố.
  const baseWithSep = realBaseDir.endsWith(path.sep) ? realBaseDir : `${realBaseDir}${path.sep}`;
  return targetPath.startsWith(baseWithSep);
}

export async function readMapFileSafely(
  baseDir: string,
  requestedName: string,
): Promise<SafeReadResult> {
  if (requestedName.length === 0 || requestedName.includes('\0')) {
    return { ok: false, reason: 'INVALID_PATH' };
  }

  // Phân giải thư mục gốc trước để ranh giới so sánh luôn là đường dẫn thực trên đĩa.
  const realBaseDir = await realpath(baseDir);

  // Chặn sớm các đường dẫn tương đối hoặc tuyệt đối vượt khỏi ranh giới trước khi chạm đĩa.
  const candidatePath = path.resolve(realBaseDir, requestedName);
  if (!isPathInsideBase(candidatePath, realBaseDir)) {
    return { ok: false, reason: 'INVALID_PATH' };
  }

  // Mở toàn bộ liên kết tượng trưng để xác minh vị trí vật lý cuối cùng của tệp đích.
  let realTargetPath: string;
  try {
    realTargetPath = await realpath(candidatePath);
  } catch {
    return { ok: false, reason: 'NOT_FOUND' };
  }

  if (!isPathInsideBase(realTargetPath, realBaseDir)) {
    return { ok: false, reason: 'INVALID_PATH' };
  }

  const data = await readFile(realTargetPath);
  return { ok: true, data };
}
```

### Lưu ý khi áp dụng trong thực tế

Với thao tác tạo tệp mới chưa tồn tại trên đĩa, `realpath` sẽ báo lỗi nếu gọi trực tiếp trên đường dẫn tệp đích. Trong tình huống đó, bạn gọi `realpath` trên thư mục cha đã tồn tại để xác minh ranh giới, sau đó chỉ ghép thêm một tên tệp đơn lẻ không chứa dấu phân cách.

Trên hệ thống tệp không phân biệt chữ hoa và chữ thường như Windows hoặc cấu hình mặc định của macOS, phép so sánh tiền tố cần đưa cả hai đường dẫn về cùng dạng chữ trước khi đối chiếu. Đồng thời, phản hồi HTTP gửi ra ngoài nên dùng thông báo chung cho cả nhánh đường dẫn không hợp lệ lẫn tệp không tồn tại để không làm lộ cấu trúc thư mục nội bộ của máy chủ.

---

## 6. Tóm tắt nguyên tắc cần nhớ

- Không ghép trực tiếp tên tệp do người dùng nhập vào đường dẫn thư mục gốc rồi chuyển thẳng cho hàm đọc hoặc ghi tệp.
- Ưu tiên dùng mã định danh gián tiếp và bảng ánh xạ danh sách trắng ở máy chủ thay vì nhận tên tệp từ đầu vào.
- Không dựa vào phép thay thế chuỗi một lần, danh sách đen ký tự hay kiểm tra phần mở rộng để chống lỗi duyệt đường dẫn.
- Khi bắt buộc làm việc với tên tệp, hãy chuẩn hoá bằng `path.resolve`, phân giải đường dẫn thực bằng `realpath` để chặn liên kết tượng trưng và khẳng định đích cuối bắt đầu bằng thư mục gốc kèm `path.sep`.
- Trả thông báo lỗi trung tính ở tầng HTTP và không bao giờ phản hồi đường dẫn nội bộ của máy chủ ra bên ngoài.
