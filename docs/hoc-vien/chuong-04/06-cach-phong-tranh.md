# Cách phòng tránh từng loại lỗ hổng phía trình duyệt

> Tài liệu nguyên lý mức `L0` thuộc Chương 4 dành cho người học.
>
> Bài viết tổng hợp biện pháp phòng tránh cụ thể cho năm nhóm lỗ hổng từ bài `01` đến bài `05`, kèm mã TypeScript tự chứa, danh sách các cách vá sai cần tránh và bảng kiểm khi review pull request.

---

## 1. Ba nguyên tắc phòng thủ nền tảng của Chương 4

Năm bài trước cho thấy hầu hết sự cố phía trình duyệt đều bắt nguồn từ việc để dữ liệu bên ngoài vượt qua ranh giới nguồn gốc (`origin`) hoặc ranh giới giữa dữ liệu và mã thực thi. Khi thiết kế và rà soát ứng dụng web, bạn nên đặt mọi biện pháp phòng tránh lên ba nguyên tắc cốt lõi dưới đây.

- **Giữ chặt ranh giới dữ liệu và mã:** luôn truyền dữ liệu vào đúng ngữ cảnh hiển thị bằng API an toàn hoặc mã hoá theo ngữ cảnh, thay vì ghép chuỗi trực tiếp vào HTML, JavaScript hay cấu trúc đối tượng.
- **Đối chiếu theo danh sách trắng chính xác:** nguồn gốc (`origin`), giao thức URL, tên thuộc tính cấu hình và tên trường dữ liệu đều phải được kiểm tra khớp tuyệt đối với tập giá trị cho phép.
- **Phòng thủ theo chiều sâu:** kết hợp sửa lỗi ở tầng mã nguồn với tiêu đề bảo mật trình duyệt (`Content-Security-Policy`, `Cache-Control`, `Vary`, thuộc tính cookie) để một lớp sai sót không làm mất toàn bộ tuyến bảo vệ.

Mỗi mục tiếp theo chuyển ba nguyên tắc này thành hướng dẫn cụ thể và mã TypeScript an toàn trên các ngữ cảnh trung lập quen thuộc của năm bài trước.

---

## 2. Phòng tránh kịch bản chéo trang (XSS)

Bản chất của XSS là trình duyệt diễn giải dữ liệu chưa được kiểm soát thành mã thực thi trong cùng nguồn gốc của trang web. Phòng tránh XSS vì thế bắt đầu từ việc chọn đúng cách xuất dữ liệu ở cả phía máy chủ lẫn phía trình duyệt, sau đó bổ sung lớp giảm thiểu tác động bằng CSP và cookie phiên.

### 2.1 Thoát ký tự đúng ngữ cảnh và ưu tiên API DOM an toàn

Trên phía trình duyệt, bạn nên tránh các điểm ghi phân tích chuỗi thành HTML như `innerHTML`, `outerHTML`, `document.write` hay `dangerouslySetInnerHTML`. Khi chỉ cần hiển thị văn bản thuần, hãy dùng `textContent` hoặc tạo phần tử bằng `document.createElement` rồi gán thuộc tính rõ ràng.

Trên phía máy chủ hoặc khi dựng chuỗi HTML tĩnh, bạn phải thoát ký tự theo đúng ngữ cảnh đầu ra. Với nội dung thẻ và giá trị thuộc tính đặt trong dấu ngoặc kép, cần thoát năm ký tự `&`, `<`, `>`, `"` và `'`. Với thuộc tính chứa liên kết như `href` hay `src`, thoát ký tự HTML là chưa đủ vì trình duyệt vẫn thực thi các giao thức như `javascript:`, nên bạn phải phân tích URL và chỉ chấp nhận giao thức trong danh sách trắng như `https:` và `http:`.

### 2.2 Dùng thư viện làm sạch HTML đã kiểm chứng khi cần định dạng

Một số tính năng như bài viết hoặc lời nhắn có định dạng bắt buộc cho phép một tập thẻ nhỏ như in đậm, in nghiêng hoặc danh sách. Trong trường hợp đó, bạn không nên tự viết bộ lọc bằng biểu thức chính quy mà phải dùng thư viện làm sạch HTML đã được cộng đồng kiểm chứng (chẳng hạn DOMPurify ở trình duyệt hoặc thư viện phân tích cây DOM tương đương phía máy chủ).

Khi cấu hình thư viện làm sạch, bạn chỉ bật danh sách trắng tối thiểu gồm các thẻ và thuộc tính thực sự cần thiết. Mọi thuộc tính sự kiện bắt đầu bằng `on` và các thẻ thực thi như `script`, `iframe`, `object` phải bị loại bỏ mặc định.

### 2.3 Content Security Policy chặt với `nonce` và cookie phiên `HttpOnly`

`Content-Security-Policy` (CSP) là lớp phòng thủ chiều sâu giúp hạn chế mã tiêm trái phép chạy ngay cả khi một vị trí xuất dữ liệu bị sót. Một chính sách CSP chặt nên sinh chuỗi ngẫu nhiên dùng một lần (`nonce`) mới cho mỗi phản hồi HTTP, kết hợp `'strict-dynamic'` cho kịch bản hợp lệ, đặt `object-src 'none'` và `base-uri 'none'`.

Song song với CSP, mọi cookie mang phiên đăng nhập phải đặt `HttpOnly`, `Secure` và `SameSite=Lax` (hoặc `Strict`). Thuộc tính `HttpOnly` ngăn mã JavaScript đọc trực tiếp cookie qua `document.cookie`, giúp giảm mức độ lộ thông tin xác thực nếu xảy ra XSS. Tuy nhiên, `HttpOnly` không ngăn mã tiêm gửi yêu cầu thay mặt người dùng trong cùng nguồn gốc, nên đây chỉ là lớp phụ trợ chứ không thay thế việc xử lý đầu ra an toàn.

Đoạn mã TypeScript dưới đây minh hoạ cách xử lý an toàn trên ngữ cảnh trang tra cứu từ điển (`https://tudien.example.org`) và sổ lưu bút trực tuyến (`https://soluubut.example.org`) của bài `02`:

```ts
interface HtmlSanitizer {
  sanitize(dirtyHtml: string, allowedTags: readonly string[]): string;
}

interface GuestbookEntry {
  readonly author: string;
  readonly messageHtml: string;
  readonly referenceUrl: string;
}

const HTML_ESCAPE_MAP: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const ALLOWED_URL_PROTOCOLS = new Set<string>(['https:', 'http:']);
const ALLOWED_RICH_TAGS: readonly string[] = ['p', 'b', 'i', 'em', 'strong', 'ul', 'li'];

export function escapeHtml(input: string): string {
  return input.replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char] ?? char);
}

export function sanitizeHref(rawUrl: string, baseOrigin: string): string | null {
  try {
    const parsed = new URL(rawUrl, baseOrigin);
    if (!ALLOWED_URL_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

// Phía trình duyệt: dùng textContent thay vì innerHTML khi hiển thị từ khoá tìm kiếm.
export function renderDictionaryTerm(container: HTMLElement, rawTerm: string): void {
  const heading = document.createElement('h2');
  heading.textContent = `Kết quả tra cứu: ${rawTerm}`;
  container.replaceChildren(heading);
}

// Phía máy chủ: thoát ngữ cảnh văn bản, lọc HTML bằng thư viện kiểm chứng và kiểm tra giao thức URL.
export function renderGuestbookItemHtml(entry: GuestbookEntry, sanitizer: HtmlSanitizer): string {
  const safeAuthor = escapeHtml(entry.author);
  const safeBody = sanitizer.sanitize(entry.messageHtml, ALLOWED_RICH_TAGS);
  const safeHref = sanitizeHref(entry.referenceUrl, 'https://soluubut.example.org');
  const linkMarkup = safeHref
    ? `<a href="${escapeHtml(safeHref)}" rel="noopener noreferrer">Nguồn tham khảo</a>`
    : '';

  return `<article><h3>${safeAuthor}</h3><div>${safeBody}</div>${linkMarkup}</article>`;
}

// Chính sách CSP chặt theo nonce kèm tiêu đề cookie phiên an toàn.
export function buildBrowserDefenseHeaders(
  nonce: string,
  sessionToken: string,
): Record<string, string> {
  const csp = [
    "default-src 'none'",
    `script-src 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self'",
    "img-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join('; ');

  const sessionCookie = [
    `sid=${encodeURIComponent(sessionToken)}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
  ].join('; ');

  return {
    'Content-Security-Policy': csp,
    'Set-Cookie': sessionCookie,
  };
}
```

---

## 3. Phòng tránh ô nhiễm nguyên mẫu (Prototype Pollution)

Ô nhiễm nguyên mẫu xảy ra khi mã cho phép khoá từ dữ liệu ngoài đi qua các liên kết đặc biệt của ngôn ngữ JavaScript rồi ghi lên `Object.prototype`. Cách phòng tránh triệt để gồm hai lớp: loại bỏ khả năng chạm tới chuỗi nguyên mẫu khi thao tác đối tượng và kiểm tra đầu vào theo lược đồ danh sách trắng ngay tại cửa ngõ ứng dụng.

### 3.1 Chặn khoá đặc biệt và kiểm tra thuộc tính riêng bằng `Object.hasOwn`

Mọi hàm gộp đối tượng lồng nhau (`deep merge`), sao chép đệ quy hoặc gán giá trị theo chuỗi đường dẫn động đều phải từ chối rõ ràng ba khoá `__proto__`, `constructor` và `prototype`. Nếu bỏ sót `constructor`, kẻ xấu vẫn có thể đi vòng qua đường dẫn `constructor.prototype` để ghi vào cùng một đối tượng nguyên mẫu.

Khi đọc hoặc kiểm tra sự tồn tại của thuộc tính trên đối tượng cấu hình, bạn nên dùng `Object.hasOwn(obj, key)` thay vì toán tử `in` hay kiểm tra `obj[key] !== undefined`. `Object.hasOwn` chỉ trả về `true` cho thuộc tính nằm trực tiếp trên chính đối tượng đó và bỏ qua hoàn toàn các thuộc tính kế thừa từ `Object.prototype`.

### 3.2 Dùng `Object.create(null)` hoặc `Map` và kiểm tra đầu vào theo danh sách trắng

Khi cần lưu cặp khoá và giá trị có khoá động do người dùng quyết định (như bộ đếm, bảng ánh xạ thẻ hoặc từ điển tra cứu), bạn hãy ưu tiên `Map` hoặc đối tượng không có nguyên mẫu tạo từ `Object.create(null)`. Cả hai cấu trúc này đều không kế thừa từ `Object.prototype`, nên không thể vô tình đọc nhầm hay ghi đè các thuộc tính hệ thống.

Ở tầng tiếp nhận dữ liệu (JSON gửi từ trình duyệt hoặc tham số truy vấn), bạn nên xác thực và trích xuất từng trường hợp lệ qua lược đồ danh sách trắng thay vì gộp thẳng toàn bộ đối tượng thô vào trạng thái ứng dụng.

Đoạn mã TypeScript dưới đây áp dụng trên ngữ cảnh trình đọc sách trực tuyến (`https://docsach.example.com`) của bài `03`:

```ts
type ReaderTheme = 'sang' | 'toi' | 'giay';

interface ReaderPreferences {
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly theme: ReaderTheme;
}

const FORBIDDEN_KEYS = new Set<string>(['__proto__', 'constructor', 'prototype']);
const ALLOWED_THEMES = new Set<ReaderTheme>(['sang', 'toi', 'giay']);

const DEFAULT_PREFERENCES: ReaderPreferences = {
  fontSize: 16,
  lineHeight: 1.6,
  theme: 'sang',
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

// Hàm gộp đối tượng an toàn: chặn khoá nguyên mẫu và dùng đối tượng không nguyên mẫu.
export function safeMergeRecords(
  base: Readonly<Record<string, unknown>>,
  patch: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const result = Object.create(null) as Record<string, unknown>;

  for (const key of Object.keys(base)) {
    if (!FORBIDDEN_KEYS.has(key) && Object.hasOwn(base, key)) {
      result[key] = base[key];
    }
  }

  for (const key of Object.keys(patch)) {
    if (FORBIDDEN_KEYS.has(key) || !Object.hasOwn(patch, key)) {
      continue;
    }

    const incoming = patch[key];
    const current = result[key];
    if (isPlainRecord(current) && isPlainRecord(incoming)) {
      result[key] = safeMergeRecords(current, incoming);
    } else {
      result[key] = incoming;
    }
  }

  return result;
}

// Cách tốt nhất cho cấu hình: kiểm tra từng trường theo danh sách trắng thay vì gộp tuỳ ý.
export function parseReaderPreferences(rawInput: unknown): ReaderPreferences {
  if (!isPlainRecord(rawInput)) {
    return { ...DEFAULT_PREFERENCES };
  }

  const fontSize =
    Object.hasOwn(rawInput, 'fontSize') &&
    typeof rawInput.fontSize === 'number' &&
    rawInput.fontSize >= 12 &&
    rawInput.fontSize <= 32
      ? rawInput.fontSize
      : DEFAULT_PREFERENCES.fontSize;

  const lineHeight =
    Object.hasOwn(rawInput, 'lineHeight') &&
    typeof rawInput.lineHeight === 'number' &&
    rawInput.lineHeight >= 1.2 &&
    rawInput.lineHeight <= 2.4
      ? rawInput.lineHeight
      : DEFAULT_PREFERENCES.lineHeight;

  const rawTheme = Object.hasOwn(rawInput, 'theme') ? rawInput.theme : undefined;
  const theme: ReaderTheme =
    typeof rawTheme === 'string' && ALLOWED_THEMES.has(rawTheme as ReaderTheme)
      ? (rawTheme as ReaderTheme)
      : DEFAULT_PREFERENCES.theme;

  return { fontSize, lineHeight, theme };
}

// Dùng Map cho bảng tra cứu khoá động (ví dụ ghi chú theo mã chương).
export function createBookmarkStore(
  entries: readonly (readonly [string, number])[],
): Map<string, number> {
  const bookmarks = new Map<string, number>();
  for (const [chapterKey, pageNumber] of entries) {
    if (Number.isInteger(pageNumber) && pageNumber > 0) {
      bookmarks.set(chapterKey, pageNumber);
    }
  }
  return bookmarks;
}
```

---

## 4. Phòng tránh cấu hình sai CORS

CORS cho phép máy chủ mở rộng chính sách cùng nguồn gốc có kiểm soát để một số nguồn tin cậy đọc được phản hồi API. Vì đây là quyết định tin cậy đặt hoàn toàn ở phía máy chủ, cấu hình CORS phải rõ ràng, chặt chẽ và không bao giờ phản chiếu mù quáng tiêu đề người gửi.

### 4.1 Danh sách trắng `origin` khớp chính xác và `Vary: Origin`

Bạn nên lưu danh sách các nguồn gốc được phép trong một `Set<string>` chứa đầy đủ bộ ba giao thức, tên miền và cổng (nếu không phải cổng mặc định), rồi kiểm tra bằng `ALLOWED_ORIGINS.has(origin)`. Cách làm này loại bỏ toàn bộ lỗi phản xạ mù quáng, lỗi so khớp chuỗi con hay biểu thức chính quy lỏng lẻo.

Tuyệt đối không đưa chuỗi `'null'` vào danh sách trắng của API có dữ liệu nhạy cảm vì các khung `iframe` đặt thuộc tính `sandbox` hoặc trang mở từ tệp cục bộ đều gửi `Origin: null`. Ngoài ra, bất cứ khi nào giá trị `Access-Control-Allow-Origin` phụ thuộc vào `Origin` của yêu cầu, phản hồi phải kèm tiêu đề `Vary: Origin` để proxy hay bộ nhớ đệm trung gian không trả nhầm phản hồi đã cấp quyền cho nguồn gốc khác.

### 4.2 Tách API công khai với riêng tư và kết hợp phòng chống CSRF riêng

Đối với API công khai không cần cookie hay tiêu đề xác thực, bạn có thể trả về `Access-Control-Allow-Origin: *` và tuyệt đối không gửi `Access-Control-Allow-Credentials: true`. Đối với API riêng tư có xác thực, chỉ gửi `Access-Control-Allow-Origin` đúng bằng nguồn gốc đã khớp trong danh sách trắng cùng danh sách phương thức và tiêu đề tối thiểu cho yêu cầu tiền kiểm (`OPTIONS`).

Quan trọng hơn, CORS chỉ chặn mã JavaScript khác nguồn đọc phản hồi chứ không ngăn trình duyệt gửi đi yêu cầu đơn giản (như `POST` với biểu mẫu chuẩn) kèm cookie. Vì vậy, các điểm cuối thay đổi trạng thái luôn cần lớp phòng chống CSRF độc lập: đặt cookie `SameSite=Lax` hoặc `Strict`, kiểm tra tiêu đề `Origin` (hoặc `Sec-Fetch-Site`) và yêu cầu token chống CSRF cho các hành động nhạy cảm.

Đoạn mã TypeScript dưới đây minh hoạ trên ngữ cảnh dịch vụ dự báo thời tiết (`https://thoitiet.example.com` gọi `https://api.thoitiet.example.com`) của bài `04`:

```ts
interface IncomingHttpRequest {
  readonly method: string;
  readonly originHeader?: string;
  readonly csrfHeader?: string;
  readonly sessionCsrfToken?: string;
}

interface CorsResponseResult {
  readonly statusCode: number;
  readonly headers: Record<string, string>;
  readonly shouldEnd: boolean;
}

const TRUSTED_WEATHER_ORIGINS = new Set<string>([
  'https://thoitiet.example.com',
  'https://bandotroi.example.com',
]);

const MUTATING_METHODS = new Set<string>(['POST', 'PUT', 'PATCH', 'DELETE']);

export function evaluatePrivateApiCors(req: IncomingHttpRequest): CorsResponseResult {
  const headers: Record<string, string> = {
    Vary: 'Origin',
  };

  const origin = req.originHeader;
  const isTrustedOrigin =
    typeof origin === 'string' && origin !== 'null' && TRUSTED_WEATHER_ORIGINS.has(origin);

  if (isTrustedOrigin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  }

  if (req.method === 'OPTIONS') {
    if (!isTrustedOrigin) {
      return { statusCode: 403, headers, shouldEnd: true };
    }
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PATCH';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, X-CSRF-Token';
    headers['Access-Control-Max-Age'] = '600';
    return { statusCode: 204, headers, shouldEnd: true };
  }

  return { statusCode: 200, headers, shouldEnd: false };
}

// Phòng chống CSRF độc lập cho các yêu cầu thay đổi trạng thái dùng cookie phiên.
export function verifyStateChangeRequest(req: IncomingHttpRequest): boolean {
  if (!MUTATING_METHODS.has(req.method)) {
    return true;
  }

  if (typeof req.originHeader !== 'string' || !TRUSTED_WEATHER_ORIGINS.has(req.originHeader)) {
    return false;
  }

  return (
    typeof req.csrfHeader === 'string' &&
    typeof req.sessionCsrfToken === 'string' &&
    req.csrfHeader.length > 0 &&
    req.csrfHeader === req.sessionCsrfToken
  );
}
```

---

## 5. Phòng tránh lỗi nhắn tin giữa khung (`postMessage`)

Giao tiếp `window.postMessage` cho phép hai cửa sổ hoặc khung khác nguồn trao đổi thông điệp có chủ đích. Để không phá vỡ ranh giới tin cậy của chính sách cùng nguồn gốc, bạn cần kiểm soát đồng thời cả phía nhận lẫn phía gửi.

### 5.1 Phía bên nhận: kiểm tra khớp chính xác `event.origin` và xác thực `event.data`

Ngay dòng đầu tiên trong trình lắng nghe sự kiện `message`, mã phải kiểm tra `event.origin` khớp tuyệt đối với nguồn gốc tin cậy bằng toán tử `===` hoặc `Set.has(...)`. Khi biết trước cửa sổ đối tác (ví dụ `window.parent` hoặc `iframe.contentWindow`), bạn nên kiểm tra thêm `event.source` để chắc chắn thông điệp đi ra từ đúng khung dự kiến.

Sau khi xác minh nguồn gửi, bạn vẫn phải coi `event.data` là dữ liệu chưa đáng tin cho đến khi xác thực xong cấu trúc, loại hành động và kiểu của từng trường. Tuyệt đối không đưa nội dung từ `event.data` vào các điểm ghi nguy hiểm như `innerHTML`, `eval` hay `location.href` chưa kiểm tra giao thức.

### 5.2 Phía bên gửi: luôn chỉ định `targetOrigin` cụ thể

Khi gọi `targetWindow.postMessage(payload, targetOrigin)`, bạn luôn truyền nguồn gốc đích cụ thể gồm đầy đủ giao thức, tên miền và cổng. Không dùng `'*'` cho dữ liệu nhạy cảm, mã phiên hoặc lệnh điều khiển trạng thái vì trình duyệt sẽ bỏ qua kiểm tra nguồn gốc nếu khung đích bị điều hướng sang trang khác.

Đoạn mã TypeScript dưới đây áp dụng trên ngữ cảnh trang báo điện tử (`https://bao.example.com`) và khung trình phát âm thanh (`https://amthanh.example.net`) của bài `05`:

```ts
type PlayerCommand =
  | { readonly type: 'player:play'; readonly articleId: string }
  | { readonly type: 'player:pause' }
  | { readonly type: 'player:seek'; readonly seconds: number };

const NEWS_ORIGIN = 'https://bao.example.com';
const AUDIO_PLAYER_ORIGIN = 'https://amthanh.example.net';

function isValidPlayerCommand(data: unknown): data is PlayerCommand {
  if (typeof data !== 'object' || data === null) {
    return false;
  }

  const record = data as Record<string, unknown>;
  if (record.type === 'player:pause') {
    return true;
  }

  if (record.type === 'player:play') {
    return typeof record.articleId === 'string' && /^[a-z0-9-]{4,40}$/.test(record.articleId);
  }

  if (record.type === 'player:seek') {
    return (
      typeof record.seconds === 'number' &&
      Number.isFinite(record.seconds) &&
      record.seconds >= 0 &&
      record.seconds <= 7200
    );
  }

  return false;
}

// Phía gửi (trang báo điện tử): chỉ định chính xác targetOrigin, không dùng '*'.
export function sendCommandToAudioFrame(
  playerFrame: HTMLIFrameElement,
  command: PlayerCommand,
): boolean {
  const targetWindow = playerFrame.contentWindow;
  if (targetWindow === null) {
    return false;
  }
  targetWindow.postMessage(command, AUDIO_PLAYER_ORIGIN);
  return true;
}

// Phía nhận (khung trình phát âm thanh): kiểm tra chính xác event.origin, event.source và cấu trúc event.data.
export function registerAudioFrameListener(
  expectedParent: Window,
  onCommand: (command: PlayerCommand) => void,
): () => void {
  const handleMessage = (event: MessageEvent<unknown>): void => {
    if (event.origin !== NEWS_ORIGIN) {
      return;
    }

    if (event.source !== expectedParent) {
      return;
    }

    if (!isValidPlayerCommand(event.data)) {
      return;
    }

    onCommand(event.data);
  };

  window.addEventListener('message', handleMessage);
  return () => {
    window.removeEventListener('message', handleMessage);
  };
}
```

---

## 6. Phòng tránh rủi ro bộ nhớ đệm web (Web Cache)

Lớp đệm trung gian như CDN hay reverse proxy giúp tăng tốc tải trang, nhưng sẽ trở thành rủi ro nghiêm trọng nếu lưu nhầm dữ liệu riêng tư hoặc lưu phản hồi chịu ảnh hưởng của đầu vào ngoài khoá đệm (`unkeyed input`). Phòng tránh ở lớp này yêu cầu phối hợp chặt giữa máy chủ ứng dụng và cấu hình proxy.

### 6.1 Ngăn lưu đệm phản hồi riêng tư bằng `Cache-Control: private, no-store`

Mọi phản hồi gắn với phiên người dùng, chứa thông tin tài khoản hoặc phụ thuộc vào cookie xác thực đều phải trả rõ `Cache-Control: private, no-store`. Chỉ thị `private` báo cho bộ nhớ đệm dùng chung không được lưu bản phản hồi này cho người khác, còn `no-store` ngăn cả trình duyệt lẫn lớp đệm trung gian ghi lưu bản sao.

### 6.2 Khai báo đủ `Vary` và không tin đầu vào ngoài khoá đệm

Nếu một phản hồi công khai thay đổi nội dung dựa trên một tiêu đề yêu cầu (như `Accept-Encoding`, `Accept-Language` hay `Origin`), bạn phải khai báo đầy đủ các tiêu đề đó trong `Vary`. Khi đó, bộ nhớ đệm dùng chung sẽ tách riêng bản lưu cho từng biến thể thay vì trộn chung vào một khoá đệm.

Ở chiều ngược lại, máy chủ ứng dụng không được đọc các tiêu đề phụ trợ không nằm trong khoá đệm (chẳng hạn `X-Forwarded-Host` hay tiêu đề tuỳ biến từ ngoài mạng) để dựng liên kết tài nguyên tĩnh trong HTML. Đường dẫn gốc công khai của ứng dụng nên đọc từ biến cấu hình tĩnh do quản trị viên kiểm soát.

### 6.3 Không bật cache công khai theo đuôi tệp cho đường dẫn động

Để phòng đánh lừa bộ nhớ đệm (Web Cache Deception), proxy và CDN không nên quyết định lưu đệm công khai chỉ dựa vào đuôi tệp trong URL như `.css`, `.js` hay `.png`. Thay vào đó, lớp đệm cần tôn trọng tiêu đề `Cache-Control` do máy chủ gốc trả về và tách riêng tiền tố đường dẫn tĩnh (ví dụ `/static/`) với các đường dẫn động.

Ở phía máy chủ ứng dụng, bộ định tuyến nên khớp đường dẫn chính xác và trả về `404` khi xuất hiện đoạn đuôi thừa không tồn tại thay vì tự động rơi về trang hồ sơ người dùng.

Đoạn mã TypeScript dưới đây áp dụng trên ngữ cảnh trang tin tức (`https://tintuc.example.com`) của bài `05`:

```ts
type RouteVisibility = 'public-page' | 'static-asset' | 'user-private';

interface CachePolicyOptions {
  readonly visibility: RouteVisibility;
  readonly varyHeaders?: readonly string[];
  readonly publicMaxAgeSeconds?: number;
}

interface NewsArticle {
  readonly slug: string;
  readonly title: string;
}

const PUBLIC_SITE_ORIGIN = 'https://tintuc.example.com';
const PUBLIC_ASSET_ORIGIN = 'https://tintuc.example.com/static';

// Sinh tiêu đề Cache-Control và Vary rõ ràng theo mức độ riêng tư của phản hồi.
export function buildCacheResponseHeaders(options: CachePolicyOptions): Record<string, string> {
  if (options.visibility === 'user-private') {
    return {
      'Cache-Control': 'private, no-store',
      Vary: 'Cookie, Authorization',
    };
  }

  const maxAge = options.publicMaxAgeSeconds ?? 300;
  const headers: Record<string, string> =
    options.visibility === 'static-asset'
      ? { 'Cache-Control': `public, max-age=${maxAge}, immutable` }
      : { 'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}` };

  const varyList = Array.from(new Set(options.varyHeaders ?? ['Accept-Encoding']));
  if (varyList.length > 0) {
    headers.Vary = varyList.join(', ');
  }

  return headers;
}

// Luôn dựng URL từ hằng cấu hình tĩnh thay vì tiêu đề phụ trợ ngoài khoá đệm.
export function buildCanonicalArticleLinks(article: NewsArticle): {
  readonly canonicalUrl: string;
  readonly stylesheetUrl: string;
} {
  const safeSlug = encodeURIComponent(article.slug);
  return {
    canonicalUrl: `${PUBLIC_SITE_ORIGIN}/tin-moi/${safeSlug}`,
    stylesheetUrl: `${PUBLIC_ASSET_ORIGIN}/news.v1.css`,
  };
}

// Khớp chặt đường dẫn động: từ chối đường dẫn ghép thêm đuôi tệp giả để tránh đánh lừa bộ nhớ đệm.
export function resolveProfileRoute(pathname: string): 'profile' | 'not-found' {
  return pathname === '/ho-so' ? 'profile' : 'not-found';
}
```

---

## 7. Các cách vá sai thường gặp và lý do cần tránh

Nhiều lỗi bảo mật phía trình duyệt quay trở lại ngay sau khi đã sửa vì đội phát triển chọn biện pháp chắp vá theo triệu chứng. Bảng dưới đây tổng hợp các cách vá sai phổ biến cho cả năm nhóm chủ đề trong Chương 4.

| Nhóm lỗ hổng       | Cách vá sai hay gặp                                                                         | Lý do vẫn thất bại                                                                                                                                    | Cách làm đúng                                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| XSS                | Viết biểu thức chính quy lọc danh sách đen các chuỗi như `<script>` hay `onerror`           | HTML và trình duyệt hỗ trợ nhiều biến thể thẻ, thuộc tính sự kiện, mã hoá ký tự và giao thức URL ngoài danh sách đen                                  | Dùng `textContent`, thoát ký tự theo đúng ngữ cảnh đầu ra, kiểm tra giao thức URL và dùng thư viện làm sạch HTML đã kiểm chứng                     |
| XSS                | Chỉ thêm `HttpOnly` cho cookie phiên rồi bỏ qua việc sửa điểm chèn HTML                     | `HttpOnly` chỉ che giá trị cookie khỏi `document.cookie`, không ngăn mã tiêm đọc dữ liệu trang hay gửi yêu cầu thay mặt người dùng                    | Sửa tận gốc chỗ xuất dữ liệu, kết hợp CSP chặt với `nonce` và `HttpOnly` làm lớp phụ trợ                                                           |
| Ô nhiễm nguyên mẫu | Chỉ gọi `Object.freeze(Object.prototype)` mà vẫn gộp đối tượng thô không kiểm tra           | Đóng băng nguyên mẫu dễ gây xung đột với một số thư viện bên thứ ba và không chặn được việc ghi đè thuộc tính ngoài dự kiến trên chính đối tượng đích | Chặn khoá `__proto__`, `constructor`, `prototype`, dùng `Object.hasOwn`, `Map` hoặc `Object.create(null)` và kiểm tra đầu vào theo danh sách trắng |
| CORS               | Kiểm tra `Origin` bằng `includes`, `startsWith`, `endsWith` hoặc regex thiếu neo `^` và `$` | Tên miền lạ có thể chứa tên miền tin cậy ở đầu, giữa hoặc cuối (hoặc lợi dụng dấu `.` chưa thoát trong regex) để vượt qua bộ lọc                      | So sánh khớp chính xác bằng `Set<string>` chứa đầy đủ bộ ba `origin`                                                                               |
| CORS               | Cho phép `Origin: null` hoặc quên `Vary: Origin` khi cấp quyền động                         | Nhiều ngữ cảnh không tin cậy gửi `Origin: null`; thiếu `Vary: Origin` khiến bộ nhớ đệm chia sẻ phản hồi CORS cho nguồn gốc khác                       | Từ chối `Origin: null` cho API nhạy cảm và luôn gửi `Vary: Origin`                                                                                 |
| CORS               | Coi cấu hình CORS chặt là đủ để chống CSRF                                                  | Trình duyệt vẫn gửi yêu cầu đơn giản kèm cookie tới máy chủ; CORS chỉ chặn đọc phản hồi chứ không chặn hành động thay đổi trạng thái                  | Triển khai lớp phòng CSRF độc lập (`SameSite`, kiểm tra `Origin`, token CSRF)                                                                      |
| `postMessage`      | Kiểm tra `event.origin` bằng `indexOf`/`includes` hoặc bỏ qua kiểm tra `event.data`         | Nguồn gốc giả dạng vượt qua so khớp chuỗi con; dữ liệu không kiểm tra kiểu dễ kích hoạt lỗi logic hoặc sink DOM nguy hiểm                             | Kiểm tra khớp tuyệt đối `event.origin === EXPECTED_ORIGIN` và xác thực lược đồ `event.data`                                                        |
| `postMessage`      | Đặt `targetOrigin = '*'` ở phía gửi cho tiện cấu hình                                       | Khung đích nếu bị điều hướng sang nguồn gốc khác sẽ nhận toàn bộ thông điệp nhạy cảm                                                                  | Truyền chính xác `targetOrigin` gồm giao thức, tên miền và cổng                                                                                    |
| Bộ nhớ đệm web     | Bật lưu đệm công khai ở CDN dựa trên đuôi `.css`, `.js` trong URL mà bỏ qua `Cache-Control` | Đường dẫn động ghép thêm đuôi tệp giả có thể bị lưu đệm công khai cùng nội dung riêng tư của người dùng                                               | Bắt buộc lớp đệm tôn trọng `Cache-Control`, đặt `private, no-store` cho phản hồi riêng tư và trả `404` cho đường dẫn thừa                          |

---

## 8. Bảng kiểm rà soát nhanh khi review PR

Khi kiểm tra mã nguồn mới hoặc xem xét pull request liên quan tới giao diện trình duyệt, API và cấu hình hạ tầng web, bạn có thể đối chiếu nhanh theo năm nhóm sau.

### XSS và bảo mật tài liệu HTML

- [ ] Mọi vị trí xuất dữ liệu thuần trên DOM đều dùng `textContent` hoặc cơ chế tự động thoát ký tự của khung giao diện, không dùng `innerHTML` hay `dangerouslySetInnerHTML` cho dữ liệu chưa làm sạch.
- [ ] Các thuộc tính liên kết (`href`, `src`, `action`) đều kiểm tra danh sách trắng giao thức (`https:`, `http:`) trước khi gán.
- [ ] Nội dung HTML có định dạng được làm sạch qua thư viện kiểm chứng với danh sách trắng thẻ và thuộc tính tối thiểu.
- [ ] Phản hồi trang web có tiêu đề `Content-Security-Policy` chặt theo `nonce` hoặc hash và cookie phiên có đủ `HttpOnly`, `Secure`, `SameSite`.

### Ô nhiễm nguyên mẫu

- [ ] Các hàm gộp sâu, sao chép đệ quy hoặc gán theo đường dẫn động đều chặn ba khoá `__proto__`, `constructor`, `prototype`.
- [ ] Dữ liệu cấu hình từ bên ngoài được xác thực qua lược đồ danh sách trắng trước khi sử dụng.
- [ ] Bảng tra cứu khoá động ưu tiên `Map` hoặc `Object.create(null)`, và kiểm tra thuộc tính riêng bằng `Object.hasOwn`.

### Cấu hình CORS

- [ ] Danh sách nguồn gốc tin cậy được kiểm tra khớp chính xác bằng `Set<string>`, không phản xạ mù quáng `Origin` và không tin `Origin: null`.
- [ ] Mọi phản hồi trả `Access-Control-Allow-Origin` động đều đính kèm tiêu đề `Vary: Origin`.
- [ ] Các điểm cuối thay đổi trạng thái dùng cookie phiên có cơ chế chống CSRF riêng biệt.

### Nhắn tin giữa khung (`postMessage`)

- [ ] Trình lắng nghe `message` kiểm tra chính xác `event.origin` ngay dòng đầu tiên và đối chiếu `event.source` khi có thể.
- [ ] Giá trị `event.data` được kiểm tra kiểu và định dạng rõ ràng trước khi xử lý hay cập nhật giao diện.
- [ ] Mọi lệnh gọi `postMessage` mang dữ liệu nhạy cảm hoặc lệnh nghiệp vụ đều truyền `targetOrigin` cụ thể thay vì `'*'`.

### Bộ nhớ đệm web

- [ ] Mọi phản hồi chứa dữ liệu người dùng hoặc phụ thuộc phiên đăng nhập đều trả `Cache-Control: private, no-store`.
- [ ] Mọi tiêu đề yêu cầu làm thay đổi nội dung phản hồi công khai đều có mặt trong `Vary`; ứng dụng không dựng URL từ tiêu đề phụ trợ ngoài khoá đệm.
- [ ] Bộ định tuyến đường dẫn động khớp chính xác (trả `404` cho đuôi thừa) và lớp đệm không bật lưu công khai chỉ dựa trên đuôi tệp trong URL.

---

## 9. Phạm vi tài liệu không làm và tóm tắt

### Phạm vi tài liệu này không làm

- Không trích dẫn mã nguồn hay chỉ đích danh lỗi của bất kỳ lab nào để giữ vững ranh giới mức `L0`.
- Không cung cấp payload thử nghiệm, kỹ thuật vượt bộ lọc hay chuỗi khai thác từng bước.
- Không đi sâu vào cấu hình chi tiết của từng nhà cung cấp CDN hay từng thư viện cụ thể ngoài phần nguyên tắc vận hành chung.

### Tóm tắt

Phòng tránh các lỗ hổng phía trình duyệt trong Chương 4 dựa trên sự nhất quán giữa mã nguồn và cấu hình HTTP. Khi bạn xuất dữ liệu đúng ngữ cảnh, tách bạch dữ liệu khỏi nguyên mẫu đối tượng, kiểm tra khớp chính xác nguồn gốc cho CORS lẫn `postMessage` và kiểm soát chặt chỉ thị bộ nhớ đệm, ranh giới bảo mật của trình duyệt sẽ được giữ vững ở nhiều lớp cùng lúc.
