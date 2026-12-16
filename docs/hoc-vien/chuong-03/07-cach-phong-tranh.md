# Cách phòng tránh từng loại lỗ hổng phía máy chủ

> Tài liệu nguyên lý mức `L0` thuộc Chương 3 dành cho người học.
>
> Bài viết này chuyển hoá toàn bộ nguyên lý từ bài `01` đến bài `06` thành biện pháp phòng tránh cụ thể, sáu đoạn mã TypeScript tự chứa, danh sách cách vá sai cần tránh và bảng kiểm rà soát khi review pull request.

---

## 1. Ba nguyên tắc phòng thủ chung của Chương 3

Sáu bài trước cho thấy hầu hết lỗ hổng phía máy chủ đều xoay quanh một điểm yếu lặp lại: ứng dụng để dữ liệu đến từ bên ngoài quyết định cấu trúc thực thi, đích đến kết nối hoặc kiểu đối tượng được khởi tạo. Vì vậy, mọi biện pháp phòng tránh hiệu quả đều đứng trên ba nguyên tắc nền tảng.

- **Tách tuyệt đối dữ liệu khỏi mã hoặc chỉ thị:** không bao giờ ghép trực tiếp dữ liệu chưa kiểm chứng vào chuỗi truy vấn, mã template, dòng lệnh shell hay luồng dựng đối tượng có hành vi.
- **Kiểm soát đầu vào theo danh sách trắng và lược đồ chặt:** chỉ chấp nhận những giá trị, kiểu nguyên thuỷ, tên cột, mã mẫu và tên miền đã định nghĩa trước thay vì cố chặn từng mẫu xấu.
- **Thu hẹp phạm vi tác động ở tầng hệ thống:** cấp quyền tối thiểu cho tài khoản cơ sở dữ liệu, tiến trình ứng dụng và mạng đầu ra để dù một lớp gặp sự cố, lớp tiếp theo vẫn giữ ranh giới an toàn.

Mỗi mục dưới đây áp dụng đúng ba nguyên tắc này vào từng nhóm lỗ hổng của Chương 3 trên các ngữ cảnh trung lập quen thuộc.

---

## 2. Phòng tiêm vào truy vấn dữ liệu (SQL và NoSQL)

Cả kho quan hệ lẫn kho phi quan hệ đều bị tiêm khi đầu vào từ bên ngoài thay đổi cấu trúc bộ lọc hoặc mệnh đề truy vấn. Cách phòng tránh vì thế phải tách phần khung cố định khỏi dữ liệu và xác thực kiểu chặt chẽ trước khi truy vấn.

### 2.1 Kho quan hệ (SQL): prepared statement và danh sách trắng cho cấu trúc động

Với giá trị dữ liệu trong mệnh đề `WHERE`, `INSERT` hay `UPDATE`, bạn luôn dùng câu lệnh chuẩn bị sẵn (prepared statement) hoặc truy vấn tham số hoá. Trình điều khiển cơ sở dữ liệu sẽ biên dịch khung SQL trước rồi mới gắn tham số vào vùng dữ liệu, nên giá trị đầu vào không thể thay đổi cú pháp câu lệnh.

Tuy nhiên, tham số hoá không áp dụng được cho tên bảng, tên cột hoặc hướng sắp xếp (`ASC`, `DESC`). Với những phần cấu trúc động đó, bạn phải ánh xạ đầu vào qua một bảng danh sách trắng tĩnh chứa các hằng số cố định trong mã nguồn.

Ví dụ dưới đây áp dụng trên ngữ cảnh hệ thống tra cứu lịch tàu chạy của bài `02`:

```ts
type SqlParam = string | number | boolean | null;

interface SqlClient {
  query<Row>(sql: string, params: readonly SqlParam[]): Promise<Row[]>;
}

interface TrainSchedule {
  routeCode: string;
  departureStation: string;
  departureTime: string;
  platform: string;
}

type SortColumn = 'departureTime' | 'routeCode' | 'platform';
type SortDirection = 'asc' | 'desc';

// Ánh xạ tĩnh giúp tên cột và hướng sắp xếp không bao giờ nhận trực tiếp chuỗi đầu vào.
const SORT_COLUMN_SQL: Readonly<Record<SortColumn, string>> = {
  departureTime: 'departure_time',
  routeCode: 'route_code',
  platform: 'platform',
};

const SORT_DIRECTION_SQL: Readonly<Record<SortDirection, 'ASC' | 'DESC'>> = {
  asc: 'ASC',
  desc: 'DESC',
};

function isSortColumn(value: string): value is SortColumn {
  return Object.prototype.hasOwnProperty.call(SORT_COLUMN_SQL, value);
}

function isSortDirection(value: string): value is SortDirection {
  return Object.prototype.hasOwnProperty.call(SORT_DIRECTION_SQL, value);
}

export async function searchTrainSchedules(
  db: SqlClient,
  routeCode: string,
  sortBy: string,
  direction: string,
): Promise<TrainSchedule[]> {
  const trimmedRoute = routeCode.trim();
  if (!/^[A-Z0-9-]{2,12}$/.test(trimmedRoute)) {
    throw new Error('Mã tuyến tàu không đúng định dạng cho phép.');
  }

  const columnSql = isSortColumn(sortBy) ? SORT_COLUMN_SQL[sortBy] : SORT_COLUMN_SQL.departureTime;
  const directionSql = isSortDirection(direction) ? SORT_DIRECTION_SQL[direction] : 'ASC';

  // Giá trị tìm kiếm đi qua tham số vị trí; phần cấu trúc chỉ lấy từ hằng số cố định.
  const sql = `
    SELECT route_code AS routeCode,
           departure_station AS departureStation,
           departure_time AS departureTime,
           platform
    FROM train_schedules
    WHERE route_code = ?
    ORDER BY ${columnSql} ${directionSql}
    LIMIT 50
  `;

  return db.query<TrainSchedule>(sql, [trimmedRoute]);
}
```

### 2.2 Kho phi quan hệ (NoSQL): xác thực kiểu nguyên thuỷ bằng lược đồ

Ở kho phi quan hệ, truy vấn thường nhận một đối tượng bộ lọc thay vì chuỗi SQL. Lỗi xảy ra khi ứng dụng đưa thẳng thân yêu cầu JSON vào bộ lọc mà không kiểm tra xem từng trường là chuỗi nguyên thuỷ hay là một đối tượng chứa toán tử điều kiện.

Cách phòng tránh đúng là luôn đi qua bước xác thực lược đồ (schema validation) để ép chặt kiểu dữ liệu nguyên thuỷ như `string`, `number` hoặc `boolean` cho từng trường. Trong dự án thực tế bạn có thể dùng thư viện lược đồ như Zod hoặc viết bộ kiểm tra tường minh như ví dụ danh bạ thư viện dưới đây, sau đó chỉ tạo đối tượng lọc mới từ các trường đã duyệt:

```ts
interface LibraryBook {
  isbn: string;
  title: string;
  author: string;
  category: string;
  available: boolean;
}

interface BookFilter {
  author: string;
  category?: string;
  available?: boolean;
}

interface BookCollection {
  find(filter: BookFilter): Promise<LibraryBook[]>;
}

type ValidationResult<T> = { ok: true; data: T } | { ok: false; error: string };

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Từ chối đối tượng hoặc mảng ở các trường lọc để chặn toán tử điều kiện ẩn.
export function parseBookFilter(rawInput: unknown): ValidationResult<BookFilter> {
  if (!isPlainRecord(rawInput)) {
    return { ok: false, error: 'Bộ lọc phải là một đối tượng JSON hợp lệ.' };
  }

  const { author, category, available } = rawInput;
  if (typeof author !== 'string' || author.trim().length === 0 || author.length > 80) {
    return { ok: false, error: 'Tên tác giả phải là chuỗi không rỗng dưới 80 ký tự.' };
  }

  if (category !== undefined && (typeof category !== 'string' || category.length > 40)) {
    return { ok: false, error: 'Danh mục phải là chuỗi ngắn hợp lệ.' };
  }

  if (available !== undefined && typeof available !== 'boolean') {
    return { ok: false, error: 'Trạng thái còn sách phải là giá trị đúng hoặc sai.' };
  }

  const filter: BookFilter = { author: author.trim() };
  if (category !== undefined && category.trim().length > 0) {
    filter.category = category.trim();
  }
  if (available !== undefined) {
    filter.available = available;
  }

  return { ok: true, data: filter };
}

export async function searchLibraryBooks(
  collection: BookCollection,
  rawBody: unknown,
): Promise<ValidationResult<LibraryBook[]>> {
  const parsed = parseBookFilter(rawBody);
  if (!parsed.ok) {
    return parsed;
  }

  const books = await collection.find(parsed.data);
  return { ok: true, data: books };
}
```

---

## 3. Phòng tiêm vào template phía máy chủ (SSTI)

Tiêm vào template xảy ra khi ứng dụng nối chuỗi đầu vào từ bên ngoài vào mã nguồn template trước khi biên dịch. Khi đó, template engine đánh giá đầu vào như biểu thức thực thi trên máy chủ thay vì văn bản hiển thị.

Để phòng tránh tận gốc, bạn phải giữ toàn bộ khung template ở dạng tĩnh trong mã nguồn hoặc thư mục tin cậy đã đóng gói sẵn. Đầu vào từ người dùng chỉ được phép đi qua đối tượng biến ngữ cảnh (context) kèm chế độ tự động thoát ký tự đầu ra theo đúng định dạng HTML hoặc văn bản.

Nếu hệ thống có tính năng chọn mẫu như dịch vụ tạo thiệp chúc mừng ở bài `03`, bạn chỉ nhận một mã định danh nằm trong danh sách trắng thay vì nhận chuỗi mã template:

```ts
type CardTemplateId = 'birthday' | 'thankYou';

interface CardContext {
  readonly recipientName: string;
  readonly message: string;
}

type SafeTemplateRenderer = (context: CardContext) => string;

const HTML_ESCAPE_MAP: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(raw: string): string {
  return raw.replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char] ?? char);
}

// Khung mẫu cố định nằm trong mã nguồn tin cậy, không nhận chuỗi mẫu từ bên ngoài.
const CARD_TEMPLATES: Readonly<Record<CardTemplateId, SafeTemplateRenderer>> = {
  birthday: ({ recipientName, message }) =>
    `<article class="card"><h1>Chúc mừng ${escapeHtml(recipientName)}</h1><p>${escapeHtml(message)}</p></article>`,
  thankYou: ({ recipientName, message }) =>
    `<article class="card"><h1>Cảm ơn ${escapeHtml(recipientName)}</h1><p>${escapeHtml(message)}</p></article>`,
};

function isCardTemplateId(value: string): value is CardTemplateId {
  return Object.prototype.hasOwnProperty.call(CARD_TEMPLATES, value);
}

export function renderGreetingCard(
  templateId: string,
  recipientName: string,
  message: string,
): string {
  if (!isCardTemplateId(templateId)) {
    throw new Error('Mã mẫu thiệp không nằm trong danh sách cho phép.');
  }

  const cleanName = recipientName.trim().slice(0, 60);
  const cleanMessage = message.trim().slice(0, 240);

  // Đầu vào chỉ đi vào đối tượng biến ngữ cảnh, không bao giờ ghép thành mã mẫu mới.
  return CARD_TEMPLATES[templateId]({
    recipientName: cleanName,
    message: cleanMessage,
  });
}
```

Khi dùng một template engine có sẵn trên máy chủ, bạn áp dụng đúng nguyên tắc này: tải tệp mẫu tĩnh từ đĩa theo danh sách trắng, truyền đối tượng ngữ cảnh qua đối số dữ liệu của hàm kết xuất và giữ nguyên chế độ tự động thoát ký tự mặc định. Nếu nghiệp vụ thực sự yêu cầu người dùng tuỳ chỉnh bố cục, hãy dùng ngôn ngữ mẫu phi logic (logic-less) chạy trong môi trường cách ly thay vì engine có quyền truy cập runtime máy chủ.

---

## 4. Phòng tiêm vào lệnh hệ thống (OS Command Injection)

Mỗi lần ứng dụng gọi lệnh qua shell bằng một chuỗi ghép nối, shell sẽ tự phân tách chuỗi đó thành nhiều lệnh và đối số mới. Do đó, biện pháp an toàn nhất là **không gọi lệnh hệ điều hành** nếu ngôn ngữ hoặc thư viện chuẩn đã hỗ trợ sẵn tác vụ tương ứng.

Chỉ khi thật sự không có thư viện thuần ngôn ngữ phù hợp, bạn mới gọi tệp thực thi ngoài và bắt buộc tuân thủ bốn điều kiện đồng thời:

- Dùng `execFile` hoặc `spawn` với đường dẫn tệp thực thi cố định và đặt tường minh `shell: false`.
- Truyền từng đối số dưới dạng một phần tử riêng trong mảng, không ghép thành một chuỗi lệnh.
- Chèn dấu kết thúc tuỳ chọn `--` ngay trước đối số đến từ bên ngoài để chương trình không diễn giải giá trị động thành cờ tuỳ chọn.
- Xác thực đầu vào bằng danh sách trắng định dạng chặt, kèm giới hạn thời gian chờ (`timeout`) và kích thước bộ đệm (`maxBuffer`).

Đoạn mã dưới đây áp dụng trên ngữ cảnh trạm giám sát hạ tầng của bài `04`, thể hiện cả hai phương án theo đúng thứ tự ưu tiên:

```ts
import { execFile } from 'node:child_process';
import { createConnection } from 'node:net';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

// Chỉ cho phép tên miền chuẩn, không bắt đầu bằng dấu gạch ngang để chặn tiêm cờ.
const SAFE_HOSTNAME_PATTERN =
  /^(?=.{1,253}$)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

function assertSafeHostname(hostname: string): string {
  const normalized = hostname.trim().toLowerCase();
  if (!SAFE_HOSTNAME_PATTERN.test(normalized)) {
    throw new Error('Tên miền không hợp lệ.');
  }
  return normalized;
}

// Phương án ưu tiên: dùng thư viện mạng thuần ngôn ngữ, không tạo tiến trình ngoài.
export function checkTcpPort(host: string, port: number, timeoutMs = 3_000): Promise<boolean> {
  const safeHost = assertSafeHostname(host);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('Cổng kết nối không hợp lệ.');
  }

  return new Promise((resolve) => {
    const socket = createConnection({ host: safeHost, port });
    socket.setTimeout(timeoutMs);

    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });

    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });

    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

// Khi bắt buộc gọi chương trình ngoài: tắt shell, truyền mảng đối số và đặt dấu tách --.
export async function runSafePing(host: string): Promise<string> {
  const safeHost = assertSafeHostname(host);
  const { stdout } = await execFileAsync('/usr/bin/ping', ['-c', '1', '-W', '2', '--', safeHost], {
    shell: false,
    timeout: 5_000,
    maxBuffer: 16 * 1024,
  });
  return stdout;
}
```

---

## 5. Phòng yêu cầu phía máy chủ (SSRF)

Bài `05` đã chỉ ra vì sao kiểm tra chuỗi URL theo danh sách đen thường thất bại: tên miền có thể đổi bản ghi DNS giữa hai bước kiểm tra và kết nối, địa chỉ IP có nhiều dạng biểu diễn và phản hồi chuyển hướng HTTP có thể dẫn sang đích nội bộ. Phòng thủ SSRF vì thế cần phối hợp chặt cả tầng ứng dụng lẫn tầng mạng.

Ở tầng ứng dụng, mỗi yêu cầu ra ngoài nhận đích đến từ đầu vào cần đi qua bốn lớp bảo vệ nối tiếp nhau:

- **Danh sách trắng giao thức, cổng và tên miền:** chỉ cho phép `https:` trên cổng mặc định, cấm thông tin xác thực trong URL và chỉ chấp nhận tên miền thuộc danh sách tin cậy khi nghiệp vụ cho phép.
- **Phân giải DNS và chặn mọi IP không công cộng trước khi mở kết nối:** kiểm tra toàn bộ bản ghi IP trả về, từ chối mọi địa chỉ thuộc dải mạng riêng, loopback, link-local, metadata, mạng dùng chung nội bộ và địa chỉ IPv6 nội bộ hoặc ánh xạ IPv4.
- **Gắn kết nối vào đúng IP đã duyệt và kiểm soát chuyển hướng:** truyền thẳng IP vừa kiểm tra vào bước mở socket để đóng khoảng hở đổi DNS giữa chừng; tắt tự động chuyển hướng hoặc chạy lại toàn bộ chuỗi xác thực cho mỗi bước chuyển hướng, kèm giới hạn thời gian chờ và dung lượng tải.
- **Cô lập mạng đầu ra (egress) ở tầng hạ tầng:** đặt máy chủ hoặc dịch vụ tải tài nguyên ngoài vào vùng mạng tách biệt, chặn kết nối ra dải mạng nội bộ và dịch vụ hạ tầng bằng tường lửa hoặc proxy đầu ra riêng.

Ví dụ dưới đây minh hoạ đầy đủ ba lớp kiểm soát ở tầng ứng dụng trên ngữ cảnh trình đọc tin RSS của bài `05`:

```ts
import { lookup } from 'node:dns/promises';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';

const ALLOWED_FEED_HOSTS: ReadonlySet<string> = new Set(['feeds.example.org', 'news.example.net']);
const MAX_REDIRECTS = 3;
const MAX_BODY_BYTES = 512 * 1024;
const REQUEST_TIMEOUT_MS = 5_000;

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a = 0, b = 0] = parts;

  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true;
  return false;
}

function isNonPublicIp(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    return isPrivateIpv4(address);
  }
  if (family !== 6) {
    return true;
  }

  const normalized = address.toLowerCase();
  // Chặn IPv6 loopback, chưa chỉ định, ULA, multicast, link-local và dạng ánh xạ IPv4.
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('ff')) {
    return true;
  }
  if (
    normalized.startsWith('fe8') ||
    normalized.startsWith('fe9') ||
    normalized.startsWith('fea') ||
    normalized.startsWith('feb')
  ) {
    return true;
  }
  if (normalized.startsWith('::ffff:')) {
    const mappedIpv4 = normalized.slice('::ffff:'.length);
    return isIP(mappedIpv4) === 4 ? isPrivateIpv4(mappedIpv4) : true;
  }
  return false;
}

async function resolveAndValidateTarget(
  rawUrl: string,
): Promise<{ url: URL; pinnedIp: string; family: 4 | 6 }> {
  const url = new URL(rawUrl);

  if (url.protocol !== 'https:') {
    throw new Error('Chỉ cho phép giao thức HTTPS.');
  }
  if (url.username !== '' || url.password !== '') {
    throw new Error('Không cho phép thông tin xác thực trong địa chỉ nguồn tin.');
  }
  if (url.port !== '' && url.port !== '443') {
    throw new Error('Chỉ cho phép cổng HTTPS mặc định.');
  }
  if (!ALLOWED_FEED_HOSTS.has(url.hostname.toLowerCase())) {
    throw new Error('Tên miền nguồn tin không nằm trong danh sách cho phép.');
  }

  // Kiểm tra toàn bộ bản ghi IP sau phân giải DNS để không lọt địa chỉ nội bộ nào.
  const records = await lookup(url.hostname, { all: true, verbatim: true });
  if (records.length === 0) {
    throw new Error('Không phân giải được địa chỉ máy chủ.');
  }
  for (const record of records) {
    if (isNonPublicIp(record.address)) {
      throw new Error('Địa chỉ đích phân giải sang phạm vi mạng không công cộng.');
    }
  }

  const first = records[0];
  if (!first || (first.family !== 4 && first.family !== 6)) {
    throw new Error('Không tìm thấy bản ghi IP hợp lệ.');
  }

  return { url, pinnedIp: first.address, family: first.family };
}

export async function fetchRssFeed(rawUrl: string, redirectDepth = 0): Promise<string> {
  if (redirectDepth > MAX_REDIRECTS) {
    throw new Error('Vượt quá số lần chuyển hướng cho phép.');
  }

  const { url, pinnedIp, family } = await resolveAndValidateTarget(rawUrl);

  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      {
        hostname: url.hostname,
        port: 443,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        servername: url.hostname,
        timeout: REQUEST_TIMEOUT_MS,
        // Cố định IP đã kiểm tra khi mở socket nhằm ngăn DNS đổi kết quả giữa chừng.
        lookup: (_host, options, callback) => {
          if (options.all) {
            callback(null, [{ address: pinnedIp, family }]);
            return;
          }
          callback(null, pinnedIp, family);
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const location = res.headers.location;

        // Kiểm tra lại toàn bộ quy tắc trên mỗi bước chuyển hướng thay vì tự động đi theo.
        if (status >= 300 && status < 400 && location) {
          res.resume();
          const nextUrl = new URL(location, url).toString();
          fetchRssFeed(nextUrl, redirectDepth + 1).then(resolve, reject);
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Nguồn tin trả mã trạng thái ${status}.`));
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;

        res.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_BODY_BYTES) {
            req.destroy(new Error('Nội dung nguồn tin vượt quá giới hạn kích thước.'));
            return;
          }
          chunks.push(chunk);
        });

        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        res.on('error', reject);
      },
    );

    req.on('timeout', () => req.destroy(new Error('Hết thời gian chờ tải nguồn tin.')));
    req.on('error', reject);
    req.end();
  });
}
```

Kiểm tra trong mã nguồn chỉ là lớp bảo vệ thứ nhất. Bạn vẫn cần kết hợp chính sách tường lửa egress ở tầng hạ tầng để tiến trình tải nội dung ngoài không thể kết nối tới mạng quản trị hay dịch vụ nội bộ ngay cả khi một nhánh mã bị bỏ sót.

---

## 6. Phòng giải tuần tự hoá không an toàn

Nguyên nhân gốc của lỗi giải tuần tự hoá nằm ở việc máy chủ tin cậy một luồng dữ liệu đến từ bên ngoài rồi cho phép runtime dựng lại đối tượng kèm kiểu lớp và hành vi thực thi. Vì vậy, nguyên tắc hàng đầu là **tuyệt đối không giải tuần tự hoá đối tượng có kiểu và hành vi từ nguồn không tin cậy**.

Khi cần trao đổi hoặc lưu trữ trạng thái, bạn chuyển sang định dạng chỉ dữ liệu thuần như JSON kèm hai lớp bảo vệ sau:

- **Kiểm tra lược đồ chặt sau khi phân tích:** chỉ chấp nhận danh sách khoá cố định, loại bỏ các khoá nguyên mẫu nguy hiểm (`__proto__`, `constructor`, `prototype`) và kiểm tra đúng kiểu, miền giá trị của từng trường.
- **Ký xác thực tính toàn vẹn bằng HMAC nếu dữ liệu đi qua trình duyệt:** ưu tiên giữ trạng thái nhạy cảm trên máy chủ; nếu bắt buộc gửi qua cookie hoặc tham số, hãy ký HMAC-SHA256 bằng khoá bí mật phía máy chủ và so sánh chữ ký theo thời gian hằng (`timingSafeEqual`) trước khi phân tích JSON.

Đoạn mã dưới đây minh hoạ cách lưu và đọc tuỳ chọn hiển thị của trình đọc tin an toàn bằng JSON có ký HMAC-SHA256 và xác thực lược đồ:

```ts
import { createHmac, timingSafeEqual } from 'node:crypto';

interface ReaderPreferences {
  readonly theme: 'light' | 'dark';
  readonly itemsPerPage: number;
  readonly compactMode: boolean;
}

const ALLOWED_KEYS: ReadonlySet<string> = new Set(['theme', 'itemsPerPage', 'compactMode']);
const FORBIDDEN_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);

function signPayload(encodedPayload: string, secretKey: Buffer): string {
  return createHmac('sha256', secretKey).update(encodedPayload).digest('base64url');
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function encodeSignedPreferences(prefs: ReaderPreferences, secretKey: Buffer): string {
  const encodedPayload = Buffer.from(JSON.stringify(prefs), 'utf8').toString('base64url');
  const signature = signPayload(encodedPayload, secretKey);
  return `${encodedPayload}.${signature}`;
}

function validatePreferences(raw: unknown): ReaderPreferences {
  if (!isPlainRecord(raw)) {
    throw new Error('Dữ liệu tuỳ chọn không đúng cấu trúc đối tượng.');
  }

  for (const key of Object.keys(raw)) {
    if (FORBIDDEN_KEYS.has(key) || !ALLOWED_KEYS.has(key)) {
      throw new Error('Phát hiện thuộc tính không nằm trong danh sách cho phép.');
    }
  }

  const { theme, itemsPerPage, compactMode } = raw;
  if (theme !== 'light' && theme !== 'dark') {
    throw new Error('Giá trị giao diện không hợp lệ.');
  }
  if (
    typeof itemsPerPage !== 'number' ||
    !Number.isInteger(itemsPerPage) ||
    itemsPerPage < 10 ||
    itemsPerPage > 100
  ) {
    throw new Error('Số mục mỗi trang nằm ngoài phạm vi cho phép.');
  }
  if (typeof compactMode !== 'boolean') {
    throw new Error('Cờ hiển thị gọn không hợp lệ.');
  }

  return { theme, itemsPerPage, compactMode };
}

export function decodeSignedPreferences(token: string, secretKey: Buffer): ReaderPreferences {
  const parts = token.split('.');
  if (parts.length !== 2) {
    throw new Error('Định dạng token không hợp lệ.');
  }

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    throw new Error('Thiếu dữ liệu hoặc chữ ký xác thực.');
  }

  // Xác minh chữ ký theo thời gian hằng trước khi phân tích JSON để từ chối dữ liệu bị sửa.
  const expectedBuffer = Buffer.from(signPayload(encodedPayload, secretKey), 'utf8');
  const providedBuffer = Buffer.from(providedSignature, 'utf8');
  if (
    expectedBuffer.length !== providedBuffer.length ||
    !timingSafeEqual(expectedBuffer, providedBuffer)
  ) {
    throw new Error('Chữ ký xác thực không khớp.');
  }

  const parsed: unknown = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  return validatePreferences(parsed);
}
```

---

## 7. Những cách vá sai cần tránh và lý do thất bại

Trong thực tế, nhiều lỗ hổng vẫn tồn tại sau khi sửa vì đoạn mã vá chỉ chặn triệu chứng bề mặt thay vì tách ranh giới dữ liệu và lệnh. Bảng dưới đây tổng hợp năm cách vá sai phổ biến bạn tuyệt đối không nên dùng.

| Cách vá sai phổ biến                                       | Vì sao cách này thất bại                                                                                                                      | Hướng làm đúng                                                                                                                    |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Lọc theo danh sách đen từ khoá hoặc ký tự đặc biệt         | Ngôn ngữ truy vấn, shell và template có rất nhiều cú pháp tương đương; danh sách đen luôn bỏ sót biến thể mới.                                | Dùng cơ chế tách kênh bản địa (prepared statement, `shell: false`, biến ngữ cảnh tĩnh) kết hợp danh sách trắng.                   |
| Tự thoát ký tự thủ công bằng biểu thức chính quy chắp vá   | Quy tắc thoát phụ thuộc sâu vào ngữ cảnh cú pháp và bảng mã ký tự; thay thế chuỗi thủ công rất dễ hở trường hợp biên.                         | Dùng API tham số hoá của trình điều khiển và bộ thoát ký tự có sẵn theo ngữ cảnh của thư viện tin cậy.                            |
| Chỉ kiểm tra chuỗi URL trước khi gọi mạng trong phòng SSRF | Không ngăn được chuyển hướng sang đích nội bộ, sai khác giữa hai bộ phân tích URL hay tên miền đổi bản ghi DNS giữa chừng.                    | Kiểm tra danh sách trắng, phân giải DNS và chặn mọi IP không công cộng, gắn IP đã duyệt, kiểm soát chuyển hướng và cô lập egress. |
| Mã hoá Base64 luồng dữ liệu rồi coi đó là biện pháp bảo vệ | Base64 chỉ là phép biểu diễn chuỗi thuận nghịch, bất kỳ ai cũng giải mã, chỉnh sửa và mã hoá lại được mà không cần khoá bí mật.               | Dùng định dạng chỉ dữ liệu thuần kèm lược đồ chặt và ký HMAC-SHA256 xác thực toàn vẹn trước khi phân tích.                        |
| Tin rằng dùng ORM hay kho phi quan hệ tự động hết lỗi tiêm | Các hàm truy vấn thô, tên cột động trong ORM hoặc bộ lọc đối tượng chưa kiểm kiểu trong kho phi quan hệ vẫn phá vỡ ranh giới dữ liệu và lệnh. | Tránh ghép chuỗi vào truy vấn thô, ánh xạ cột động qua danh sách trắng và luôn xác thực kiểu nguyên thuỷ bằng lược đồ.            |

---

## 8. Bảng kiểm rà soát khi review PR

Khi review mã nguồn phía máy chủ, bạn có thể rà nhanh theo năm nhóm kiểm tra dưới đây trước khi chấp thuận merge.

### Truy vấn dữ liệu (SQL và NoSQL)

- [ ] Mọi truy vấn SQL đều dùng prepared statement hoặc truy vấn tham số hoá cho toàn bộ giá trị đầu vào.
- [ ] Không có phép nối chuỗi hay nội suy biến đầu vào vào câu SQL thô; tên cột, tên bảng và hướng sắp xếp đều đi qua bảng danh sách trắng tĩnh.
- [ ] Mọi trường đưa vào bộ lọc NoSQL đều đã qua lược đồ xác thực kiểu nguyên thuỷ (`string`, `number`, `boolean`) và không nhận nguyên đối tượng từ thân yêu cầu.

### Template phía máy chủ

- [ ] Toàn bộ khung template nằm trong tệp hoặc hằng số tin cậy; không biên dịch chuỗi có ghép đầu vào từ bên ngoài.
- [ ] Dữ liệu người dùng chỉ đi qua đối tượng biến ngữ cảnh và chế độ tự động thoát ký tự đầu ra vẫn đang bật.
- [ ] Nếu cho chọn mẫu hiển thị, mã mẫu được đối chiếu với danh sách trắng cố định thay vì nhận đường dẫn hoặc tên tệp tuỳ ý.

### Lệnh hệ thống

- [ ] Đã kiểm tra khả năng dùng thư viện thuần ngôn ngữ trước khi quyết định gọi chương trình ngoài.
- [ ] Nếu gọi tệp thực thi ngoài, mã dùng `execFile` hoặc `spawn` với `shell: false`, đường dẫn tệp rõ ràng và mảng đối số tách biệt.
- [ ] Có dấu tách `--` trước đối số động, kiểm tra danh sách trắng định dạng chặt và có cấu hình `timeout` cùng `maxBuffer`.

### Yêu cầu mạng ra ngoài và SSRF

- [ ] Đích đến được kiểm tra bằng bộ phân tích URL chuẩn, chỉ cho phép giao thức `https:`, cổng hợp lệ và tên miền thuộc danh sách trắng khi có thể.
- [ ] Toàn bộ bản ghi IP sau phân giải DNS được kiểm tra chặn mạng riêng, loopback, link-local, metadata và IPv6 nội bộ hoặc ánh xạ IPv4 trước khi mở kết nối.
- [ ] Kết nối dùng đúng IP đã kiểm tra, tắt tự động chuyển hướng hoặc xác thực lại từng bước chuyển hướng, có giới hạn thời gian chờ và kích thước phản hồi, đồng thời có lớp cô lập mạng egress.

### Tuần tự hoá và dữ liệu trạng thái

- [ ] Không dùng cơ chế giải tuần tự hoá đối tượng có kiểu và hành vi trên dữ liệu đến từ trình duyệt, webhook hay kênh không tin cậy.
- [ ] Dữ liệu trao đổi dùng định dạng chỉ dữ liệu thuần như JSON kèm kiểm tra lược đồ chặt và chặn các khoá nguyên mẫu nguy hiểm.
- [ ] Nếu trạng thái đi qua phía trình duyệt, dữ liệu được ký HMAC-SHA256 ở máy chủ và xác minh chữ ký bằng `timingSafeEqual` trước khi phân tích.

---

## 9. Tổng kết Chương 3

Qua bảy bài viết mức `L0`, bạn đã đi trọn một vòng từ nguyên lý gốc về ranh giới giữa dữ liệu và mã, bốn biểu hiện tiêm dữ liệu, cơ chế SSRF, rủi ro giải tuần tự hoá cho đến các đoạn mã phòng tránh và bảng kiểm rà soát cụ thể. Khi chuyển sang thực hành các lab và bài thi cuối chương, hãy giữ thói quen nhìn thẳng vào ranh giới tin cậy và điểm giao nhau giữa dữ liệu với thành phần thông dịch thay vì ghi nhớ rời rạc từng triệu chứng.
