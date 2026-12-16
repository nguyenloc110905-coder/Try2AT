# Tiêm vào lệnh hệ thống

> Tài liệu nguyên lý mức `L0` thuộc Chương 3 dành cho người học.
>
> Bài viết này áp dụng khung nguyên lý ở bài `01` cho lớp lỗ hổng tiêm vào lệnh hệ điều hành, làm rõ vai trò của shell trong điểm gãy và trình bày cách phòng tránh đúng ngay từ gốc.

---

## 1. Từ nguyên lý chung đến lệnh hệ điều hành

Ở bài `01`, bạn đã nắm một nguyên lý gốc cho mọi lỗ hổng tiêm dữ liệu: ứng dụng trộn **dữ liệu không tin cậy** vào chung kênh với **mã hoặc chỉ thị** trước khi gửi tới một trình thông dịch phía máy chủ. Với lỗ hổng **tiêm vào lệnh hệ thống (OS Command Injection)**, trình thông dịch đích chính là **shell của hệ điều hành**.

Trong thực tế, nhiều ứng dụng web cần thực hiện các tác vụ mức hệ thống như kiểm tra kết nối mạng, chuyển đổi định dạng tài liệu hoặc gọi một công cụ dòng lệnh bên ngoài. Khi ứng dụng tạo một chuỗi dòng lệnh bằng cách nối thêm giá trị từ yêu cầu người dùng rồi chuyển chuỗi đó cho shell xử lý, ranh giới giữa lệnh và dữ liệu lập tức biến mất.

Bốn mắt xích của bài `01` giữ nguyên bản chất tại đây. Đầu vào từ bên ngoài đi qua bước ghép chuỗi, rơi vào trình thông dịch shell, và làm thay đổi cấu trúc lệnh thực thi ngay trên máy chủ.

---

## 2. Vai trò của shell và điểm gãy bảo mật

### Shell làm gì khi nhận một chuỗi lệnh

Một trình **shell** (như `sh`, `bash` trên hệ thống tựa Unix hay trình dòng lệnh trên Windows) không chỉ đơn thuần gọi một tệp thực thi duy nhất. Shell là một trình thông dịch hoàn chỉnh với bộ quy tắc cú pháp riêng để điều khiển tiến trình và luồng dữ liệu.

Khi nhận vào một chuỗi văn bản, shell tự thực hiện nhiều bước diễn giải trước khi chạy chương trình đích. Nó tách tên lệnh với các đối số theo khoảng trắng, nhận diện toán tử phân tách hoặc nối tiếp nhiều lệnh, mở rộng biến môi trường, đánh giá lệnh con và điều hướng luồng vào ra.

Chính năng lực diễn giải mạnh mẽ này khiến shell rất tiện dụng khi thao tác trực tiếp trên máy chủ, nhưng lại trở thành nguồn rủi ro lớn nếu chuỗi lệnh có chứa dữ liệu chưa được tách biệt từ bên ngoài.

### Điểm gãy khi ghép chuỗi trong trạm giám sát hạ tầng

Xét một ví dụ trung lập là **trạm giám sát hạ tầng** cho phép người vận hành nhập một tên miền để máy chủ kiểm tra khả năng kết nối mạng. Ở hướng thiết kế đơn giản nhưng thiếu an toàn, ứng dụng lấy thẳng chuỗi tên miền người dùng gửi lên và ghép vào một câu lệnh hệ thống rồi giao cho shell chạy.

Khi đó, shell chỉ nhìn thấy một chuỗi văn bản duy nhất đã bị trộn lẫn. Nó không có thông tin nào để phân biệt phần khung lệnh cố định do lập trình viên viết sẵn với phần dữ liệu vừa chèn từ yêu cầu HTTP.

Nếu chuỗi tên miền chứa các ký tự điều khiển hoặc toán tử cú pháp mà shell hiểu là ranh giới lệnh, shell sẽ tự phân tách lại toàn bộ dòng lệnh. Kết quả là dữ liệu bị động biến thành đối số phụ hoặc một lệnh hệ điều hành mới chạy nối tiếp ngay sau lệnh gốc.

```text
Gọi qua shell bằng cách ghép chuỗi (mất ranh giới):

Khung lệnh cố định:  probe-host --timeout 3 <đầu_vào>
                                                ▲
                     [Đầu vào chứa ký tự điều khiển của shell]
                                      │
                                      ▼
       Shell đọc toàn bộ chuỗi đã trộn và tự phân tách cú pháp
                                      │
                                      ▼
   Chạy thêm lệnh ngoài ý muốn với đúng quyền của tiến trình ứng dụng
```

### Hệ quả gắn liền với quyền hạn của tiến trình ứng dụng

Mọi lệnh bị tiêm thêm không chạy trong một vùng cô lập vô hại. Chúng được hệ điều hành thực thi dưới **đúng tài khoản và quyền hạn của tiến trình ứng dụng web** đang hoạt động.

Điều này đồng nghĩa tiến trình bị chi phối có thể đọc tệp cấu hình, truy xuất biến môi trường chứa khoá bí mật, sửa đổi dữ liệu trong vùng mà ứng dụng được phép ghi hoặc gửi kết nối tới các dịch vụ nội bộ. Nếu ứng dụng lại chạy bằng tài khoản hệ thống có đặc quyền cao, phạm vi ảnh hưởng có thể lan ra toàn bộ máy chủ.

---

## 3. Gọi qua shell và gọi trực tiếp tệp thực thi với mảng đối số

Cùng một nhu cầu khởi chạy chương trình ngoài, các nền tảng lập trình như Node.js thường cung cấp hai nhóm cơ chế mang bản chất bảo mật hoàn toàn trái ngược. Hiểu rõ ranh giới giữa hai nhóm này giúp bạn xử lý lỗ hổng tận gốc.

### Gọi qua shell (`exec` hoặc bật `shell: true`)

Nhóm thứ nhất chuyển toàn bộ yêu cầu dưới dạng **một chuỗi lệnh duy nhất** sang một tiến trình shell trung gian. Trong Node.js, hành vi này xảy ra khi bạn dùng `child_process.exec` hoặc khi gọi `spawn` hay `execFile` nhưng truyền tuỳ chọn `shell: true`.

Vì shell đứng ở giữa để phân tích chuỗi, mọi ký tự cú pháp trong phần đầu vào ghép thêm đều có thể thay đổi cấu trúc thực thi. Đây là cách gọi làm sụp đổ ranh giới giữa lệnh và dữ liệu.

### Gọi trực tiếp tệp thực thi với mảng đối số (`execFile` hoặc `spawn` với `shell: false`)

Nhóm thứ hai gọi thẳng giao diện của hệ điều hành để nạp tệp thực thi mục tiêu mà **không khởi chạy shell trung gian**. Trong Node.js, đó là `child_process.execFile` hoặc `child_process.spawn` ở trạng thái mặc định `shell: false`.

Ở chế độ này, tên tệp thực thi được cố định riêng, còn các tham số đi qua một **mảng chuỗi tách biệt (`argv`)**. Hệ điều hành trao từng phần tử trong mảng nguyên vẹn cho chương trình đích mà không trải qua bước phân tách cú pháp hay mở rộng biến của shell.

```text
Gọi trực tiếp tệp thực thi với mảng đối số (tách kênh rõ ràng):

Tệp thực thi cố định:  "/usr/local/bin/probe-host"
Mảng đối số riêng:     ["--timeout", "3", "--", domainInput]
                                                      ▲
                       [Mỗi phần tử chỉ là một chuỗi dữ liệu đơn lẻ]
                                      │
                                      ▼
         Hệ điều hành nạp trực tiếp tệp thực thi (không qua shell)
                                      │
                                      ▼
       Ký tự điều khiển shell không còn tác dụng tách hay nối lệnh mới
```

### Bảng so sánh hai cơ chế gọi tiến trình

| Tiêu chí             | Gọi qua shell (`exec`, `shell: true`)                  | Gọi trực tiếp (`execFile`, `spawn` với `shell: false`)                  |
| -------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------- |
| Kênh truyền tham số  | Một chuỗi văn bản duy nhất trộn lệnh và dữ liệu        | Tệp thực thi cố định và mảng đối số chuỗi tách biệt                     |
| Tiến trình shell     | Có shell trung gian phân tích cú pháp chuỗi            | Không khởi chạy shell trung gian                                        |
| Cách phân tách lệnh  | Shell tự tách từ, nối lệnh, mở rộng biến và điều hướng | Hệ điều hành truyền nguyên vẹn từng phần tử trong `argv`                |
| Rủi ro tiêm lệnh OS  | Rất cao nếu chuỗi có chứa đầu vào bên ngoài            | Loại bỏ khả năng shell diễn giải và chạy thêm lệnh mới                  |
| Rủi ro còn cần phòng | Cả tiêm lệnh shell lẫn tiêm đối số tuỳ chọn            | Vẫn cần kiểm soát **tiêm đối số tuỳ chọn** bằng danh sách trắng và `--` |

---

## 4. Vì sao lọc danh sách đen dễ sót và rủi ro tiêm đối số tuỳ chọn

### Danh sách đen ký tự đặc biệt luôn dễ bỏ sót

Nhiều hệ thống từng giữ nguyên cách gọi qua shell rồi cố chặn một số ký tự đặc biệt bằng biểu thức thay thế chuỗi hoặc danh sách đen. Hướng xử lý này gần như luôn thất bại vì bốn nguyên nhân gốc sau:

- **Ngữ pháp shell rất rộng:** shell không chỉ tách lệnh bằng một vài dấu câu mà còn có cơ chế thay thế lệnh con, mở rộng biến môi trường, tách từ theo khoảng trắng hoặc ký tự xuống dòng và điều hướng luồng. Danh sách đen thủ công rất khó bao quát hết mọi tổ hợp cú pháp.
- **Khác biệt giữa các hệ điều hành và phiên bản shell:** cùng một chuỗi đầu vào có thể bị diễn giải khác nhau giữa các trình shell trên Linux, macOS và Windows. Một bộ lọc hoạt động trên môi trường thử nghiệm có thể hở khi triển khai sang máy chủ khác.
- **Không loại bỏ kênh bị trộn:** lọc chuỗi chỉ cố sửa dữ liệu trước khi đưa vào shell thay vì cắt bỏ shell trung gian. Chỉ cần sót một quy tắc phân tách duy nhất, ranh giới lệnh và dữ liệu vẫn bị phá vỡ.
- **Dễ cản trở dữ liệu hợp lệ:** khi danh sách đen bị mở rộng để vá lỗi, các ký tự bình thường trong tên tệp hoặc dữ liệu nghiệp vụ cũng dễ bị từ chối nhầm.

### Tiêm đối số tuỳ chọn (Argument Injection) khi thiếu dấu `--`

Tắt shell (`shell: false`) và truyền mảng đối số ngăn được việc chạy thêm lệnh mới qua shell, nhưng đó chưa phải toàn bộ câu chuyện. Bản thân chương trình đích khi nhận mảng `argv` vẫn tự chạy bộ phân tích tham số dòng lệnh của riêng nó.

Trong đa số công cụ dòng lệnh, những đối số bắt đầu bằng dấu gạch nối được hiểu là **tuỳ chọn cấu hình** thay vì giá trị dữ liệu thông thường. Nếu người dùng gửi vào một chuỗi bắt đầu bằng dấu gạch nối và ứng dụng đặt thẳng chuỗi đó vào mảng đối số, chương trình đích có thể hiểu nhầm đó là một tuỳ chọn hợp lệ.

Hiện tượng này gọi là **tiêm đối số tuỳ chọn (argument injection)**. Dù không có shell tham gia, kẻ tấn công vẫn có thể khiến công cụ đích bật chế độ ngoài dự định, thay đổi tệp đầu ra hoặc đọc tài nguyên khác với thiết kế ban đầu.

```text
Thiếu dấu "--" khi truyền đối số vị trí:

Mảng đối số:  ["--timeout", "3", domainInput]
                                     │
   Nếu domainInput bắt đầu bằng dấu gạch nối, chương trình đích có thể
   hiểu nhầm phần tử này là một tuỳ chọn cấu hình mới thay vì tên miền.

Có dấu "--" tách biệt phần tuỳ chọn và dữ liệu:

Mảng đối số:  ["--timeout", "3", "--", domainInput]
                                  │
   Dấu "--" báo kết thúc danh sách tuỳ chọn; mọi phần tử phía sau
   được chương trình đích xử lý như đối số dữ liệu vị trí.
```

Vì không phải chương trình dòng lệnh nào cũng hỗ trợ quy ước `--` theo chuẩn POSIX, bạn cần kiểm tra tài liệu của công cụ đích và luôn kết hợp dấu `--` với bước xác thực danh sách trắng cho đầu vào.

---

## 5. Cách phòng tránh đúng và ví dụ mã TypeScript

Phòng tránh tiêm vào lệnh hệ thống hiệu quả cần áp dụng theo thứ tự ưu tiên từ giải pháp loại bỏ bề mặt tấn công cho tới các lớp bảo vệ chiều sâu.

1. **Ưu tiên thư viện thuần ngôn ngữ thay vì gọi lệnh ngoài:** nếu ngôn ngữ hoặc thư viện chuẩn đã hỗ trợ sẵn tác vụ (như `node:dns` để phân giải tên miền, `node:fs` để thao tác tệp hay `node:zlib` để nén dữ liệu), hãy dùng trực tiếp API đó. Không gọi tiến trình ngoài đồng nghĩa loại bỏ hoàn toàn cả tiêm lệnh shell lẫn tiêm đối số tuỳ chọn.
2. **Nếu bắt buộc gọi chương trình ngoài, dùng mảng đối số với `shell: false`:** chỉ gọi `execFile` hoặc `spawn` ở chế độ tắt shell, cố định đường dẫn tuyệt đối của tệp thực thi trong mã nguồn và truyền từng tham số qua mảng riêng biệt.
3. **Kiểm tra đầu vào bằng danh sách trắng chặt chẽ:** chỉ chấp nhận đúng kiểu dữ liệu, giới hạn độ dài và tập ký tự hợp lệ theo nghiệp vụ, chẳng hạn tên miền chỉ gồm nhãn chữ cái, chữ số, dấu gạch nối ở giữa nhãn và không bắt đầu bằng dấu gạch nối.
4. **Dùng dấu `--` tách phần tuỳ chọn khỏi dữ liệu:** đặt `--` trước đối số vị trí đến từ đầu vào bên ngoài khi công cụ đích hỗ trợ để chặn tiêm đối số tuỳ chọn.
5. **Chạy theo nguyên tắc đặc quyền tối thiểu và giới hạn tài nguyên:** vận hành dịch vụ ứng dụng dưới tài khoản hệ điều hành có quyền hạn tối thiểu cần thiết, đồng thời luôn đặt thời gian chờ (`timeout`) và giới hạn dung lượng đầu ra (`maxBuffer`) cho mọi tiến trình con.

### Ví dụ 1: Ưu tiên dùng thư viện thuần ngôn ngữ trong TypeScript

Trong bối cảnh trạm giám sát cần kiểm tra xem một tên miền có phân giải được sang địa chỉ mạng hay không, bạn không cần gọi bất kỳ lệnh hệ thống nào. Mô-đun `node:dns/promises` có sẵn trong Node.js giải quyết trực tiếp tác vụ này kèm kiểm tra danh sách trắng và giới hạn thời gian chờ.

```ts
import { lookup } from 'node:dns/promises';

// Danh sách trắng chặt cho tên miền chuẩn, không cho phép dấu gạch nối ở đầu nhãn.
const HOSTNAME_PATTERN =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

type CheckResult =
  { ok: true; address: string } | { ok: false; reason: 'INVALID_HOSTNAME' | 'LOOKUP_FAILED' };

export function normalizeAllowedHostname(rawInput: string): string | null {
  const normalized = rawInput.trim().toLowerCase();
  if (HOSTNAME_PATTERN.test(normalized)) {
    return normalized;
  }
  return null;
}

export async function checkHostnameReachable(
  rawInput: string,
  timeoutMs = 3000,
): Promise<CheckResult> {
  const hostname = normalizeAllowedHostname(rawInput);
  if (hostname === null) {
    return { ok: false, reason: 'INVALID_HOSTNAME' };
  }

  let timer: NodeJS.Timeout | undefined;
  try {
    // Luôn đặt thời gian chờ để tránh treo yêu cầu khi phân giải DNS chậm.
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('DNS timeout')), timeoutMs);
    });
    const record = await Promise.race([lookup(hostname), timeoutPromise]);
    return { ok: true, address: record.address };
  } catch {
    return { ok: false, reason: 'LOOKUP_FAILED' };
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}
```

Đoạn mã trên không khởi chạy shell, không gọi tiến trình ngoài và từ chối mọi giá trị không khớp danh sách trắng ngay từ bước đầu.

### Ví dụ 2: Gọi tệp thực thi trực tiếp khi bắt buộc phải dùng công cụ ngoài

Trường hợp ứng dụng bắt buộc phải gọi một công cụ dòng lệnh chuyên dụng không có thư viện thay thế trong ngôn ngữ, bạn cần kết hợp đầy đủ bốn lớp bảo vệ: cố định đường dẫn tệp thực thi, tắt shell bằng `shell: false`, kiểm tra đầu vào theo danh sách trắng và đặt dấu `--` trước đối số vị trí.

```ts
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

// Cố định đường dẫn tệp thực thi trong mã nguồn, không nhận từ đầu vào bên ngoài.
const PROBE_BINARY = '/usr/local/bin/probe-host';
const HOSTNAME_PATTERN =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

type ProbeResult =
  { ok: true; output: string } | { ok: false; reason: 'INVALID_HOSTNAME' | 'EXECUTION_FAILED' };

export async function runHostProbe(rawInput: string): Promise<ProbeResult> {
  const hostname = rawInput.trim().toLowerCase();
  if (HOSTNAME_PATTERN.test(hostname) === false) {
    return { ok: false, reason: 'INVALID_HOSTNAME' };
  }

  // Đặt "--" trước đối số dữ liệu để công cụ đích không hiểu nhầm thành tuỳ chọn.
  const args: string[] = ['--mode', 'tcp', '--timeout', '3', '--', hostname];

  try {
    const { stdout } = await execFileAsync(PROBE_BINARY, args, {
      // Ghi tường minh shell: false để bảo đảm hệ điều hành không gọi shell trung gian.
      shell: false,
      timeout: 5000,
      maxBuffer: 64 * 1024,
    });
    return { ok: true, output: stdout.trim() };
  } catch {
    return { ok: false, reason: 'EXECUTION_FAILED' };
  }
}
```

Khi kết hợp cách viết này với tài khoản hệ điều hành có quyền hạn tối thiểu, ứng dụng vừa loại bỏ được điểm gãy shell vừa khoanh vùng được rủi ro tài nguyên.

---

## 6. Những điều không nên làm

Nhận diện sớm các cách xử lý sai giúp bạn tránh xây dựng lớp bảo vệ chỉ tạo cảm giác an toàn tạm thời.

- **Không ghép chuỗi đầu vào rồi truyền qua `exec` hoặc bật `shell: true`.** Dù bạn có kiểm tra chuỗi sơ bộ trước đó, việc đưa dữ liệu vào kênh diễn giải của shell luôn để lại nguy cơ phá vỡ ranh giới lệnh.
- **Không dùng danh sách đen ký tự đặc biệt hay hàm tự thay thế chuỗi làm lớp phòng thủ chính.** Cách làm này giữ nguyên kênh trộn lẫn, rất dễ bỏ sót cú pháp hợp lệ của shell và dễ hỏng khi đổi hệ điều hành.
- **Không để đầu vào bên ngoài quyết định tên tệp thực thi hoặc tự do bổ sung phần tử vào mảng đối số.** Tên chương trình và danh sách tuỳ chọn cấu hình phải luôn nằm trong tập cố định do mã nguồn kiểm soát.
- **Không chủ quan rằng tắt shell là đủ mà bỏ qua danh sách trắng và dấu `--`.** Nếu thiếu hai lớp kiểm soát này, ứng dụng vẫn có thể chịu rủi ro tiêm đối số tuỳ chọn ngay trên chính tệp thực thi đích.
- **Không chạy tiến trình ứng dụng bằng tài khoản toàn quyền của hệ điều hành và không bỏ qua giới hạn thời gian chờ.** Thiếu nguyên tắc đặc quyền tối thiểu làm khuếch đại mức thiệt hại khi có sự cố, còn thiếu `timeout` khiến tiến trình con có thể làm cạn tài nguyên máy chủ.

---

## 7. Tóm tắt và bước tiếp theo

Bạn có thể gói gọn nguyên lý và cách phòng tránh tiêm vào lệnh hệ thống trong năm ý chính sau:

1. **Tiêm vào lệnh hệ thống** xảy ra khi ứng dụng ghép đầu vào vào chuỗi lệnh chạy qua **shell**, khiến shell tự phân tách toán tử và thực thi thêm lệnh mới dưới đúng quyền của tiến trình ứng dụng.
2. **Gọi qua shell** (`exec`, `shell: true`) trộn lệnh và dữ liệu trong cùng một chuỗi văn bản, còn **gọi trực tiếp tệp thực thi với mảng đối số** (`execFile`, `spawn` với `shell: false`) loại bỏ shell trung gian và giữ từng phần tử là dữ liệu tách biệt.
3. **Danh sách đen ký tự đặc biệt** luôn dễ sót vì cú pháp shell rộng và khác nhau theo môi trường; ngoài ra, ngay cả khi đã tắt shell, thiếu dấu `--` và danh sách trắng vẫn có thể dẫn tới **tiêm đối số tuỳ chọn (argument injection)**.
4. **Thứ tự phòng tránh đúng** là ưu tiên thư viện thuần ngôn ngữ; nếu bắt buộc gọi tiến trình ngoài thì dùng mảng đối số với `shell: false`, kiểm tra danh sách trắng chặt, dùng `--` và chạy theo nguyên tắc đặc quyền tối thiểu kèm giới hạn tài nguyên.
5. Bài viết này khép lại bốn biểu hiện cụ thể của nguyên lý trộn dữ liệu với mã hoặc lệnh từ bài `01`.

Ở hai bài tiếp theo của Chương 3, bạn sẽ mở rộng sang hai lớp lỗ hổng phía máy chủ khác là **yêu cầu phía máy chủ (SSRF)** ở bài `05` và **giải tuần tự hoá không an toàn** ở bài `06`, trước khi tổng hợp toàn bộ biện pháp phòng tránh ở bài `07`.
