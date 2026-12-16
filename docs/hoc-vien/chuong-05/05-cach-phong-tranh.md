# Cách phòng tránh từng loại lỗ hổng

> Tài liệu nguyên lý mức `L0` thuộc Chương 5 dành cho người học.
>
> Bài viết tổng hợp biện pháp phòng tránh cụ thể kèm mã ví dụ TypeScript an toàn cho bốn nhóm chủ đề trong Chương 5: bề mặt API REST, phân quyền GraphQL, xử lý đường dẫn tệp và nhận tệp từ người dùng.

---

## 1. Nguyên tắc nền tảng và thứ tự kiểm tra trong handler

Mọi biện pháp bảo vệ trong Chương 5 đều dựa trên hai nguyên tắc cốt lõi là **mặc định từ chối** và **phòng thủ theo chiều sâu**. Hệ thống chỉ mở đúng những endpoint, trường dữ liệu, đường dẫn và định dạng tệp nằm trong danh sách trắng tường minh. Khi một lớp kiểm tra gặp sự cố hoặc bị bỏ sót, lớp kế tiếp vẫn phải đủ khả năng chặn rủi ro.

Trong mỗi handler phía máy chủ, bạn cần giữ đúng thứ tự bảy bước kiểm tra sau:

1. **Xác thực:** xác định ai đang gửi yêu cầu từ phiên hoặc token hợp lệ phía máy chủ.
2. **Phân quyền:** kiểm tra người gọi có quyền thực hiện hành động trên tài nguyên đích hay không.
3. **Kiểm tra lược đồ đầu vào:** xác minh kiểu dữ liệu, giới hạn độ dài, khoảng giá trị và danh sách trắng trường hợp lệ.
4. **Giới hạn tần suất:** áp dụng hạn mức gọi theo người dùng, địa chỉ nguồn hoặc chi phí truy vấn.
5. **Kiểm tra điều kiện nghiệp vụ:** xác nhận trạng thái hợp lệ của đối tượng trước khi thay đổi.
6. **Thực thi:** đọc ghi dữ liệu qua lớp dịch vụ hoặc kho lưu trữ đã chuẩn hoá.
7. **Ghi log an toàn:** lưu thông tin phục vụ điều tra nhưng không ghi bí mật, mật khẩu hay token.

Đảo ngược bước kiểm tra lược đồ đầu vào lên trước bước xác thực và phân quyền có thể làm lộ thông tin nội bộ cho người chưa có quyền. Giữ cố định chuỗi kiểm tra này giúp bạn tránh khoảng trống logic khi mở rộng tính năng.

---

## 2. Phòng tránh hở bề mặt API REST

Để thu hẹp bề mặt tấn công của API REST, bạn không bao giờ trả nguyên bản ghi từ cơ sở dữ liệu ra phản hồi HTTP. Thay vào đó, mọi endpoint đều đi qua một lược đồ đầu ra danh sách trắng (DTO) để chỉ giữ lại các trường được phép công khai. Khi có thêm cột nội bộ mới trong cơ sở dữ liệu, lược đồ đầu ra giữ nguyên nên dữ liệu mới không tự động rò rỉ.

Song song với lọc đầu ra, bạn cần kiểm kê và đóng mọi lối vào dư thừa trên mạng. Các biện pháp bắt buộc gồm có:

- **Tắt endpoint và phiên bản cũ:** gỡ bỏ hoặc trả mã `410` cho các đường dẫn đã ngừng hỗ trợ thay vì để chạy song song thiếu lớp bảo vệ mới.
- **Khoá phương thức HTTP hợp lệ:** chỉ chấp nhận đúng phương thức đã khai báo cho từng tuyến đường và trả `405` cho các phương thức còn lại.
- **Áp giới hạn cứng cho phân trang và tần suất:** chặn tham số `limit` vượt ngưỡng cho phép, đồng thời gắn bộ đếm tần suất ngay trên máy chủ.
- **Ẩn chi tiết lỗi nội bộ:** chỉ trả mã lỗi ngắn gọn ra bên ngoài và ghi chi tiết ngoại lệ vào hệ thống log nội bộ.

Đoạn mã TypeScript dưới đây minh hoạ cách lọc phản hồi bằng DTO danh sách trắng, chuẩn hoá phân trang và tách biệt thông báo lỗi cho ví dụ ứng dụng tra cứu lịch tàu hoả công cộng:

```ts
type TrainRecord = {
  trainCode: string;
  route: string;
  departureTime: string;
  availableCoaches: number;
  // Các trường nội bộ không bao giờ được trả ra API công khai
  dispatchNote: string;
  updatedByStaffId: string;
  technicalSealCode: string;
};

type PublicTrainDto = {
  trainCode: string;
  route: string;
  departureTime: string;
  availableCoaches: number;
};

type ApiResponse<T> =
  { status: 200; body: T } | { status: 400 | 405 | 410 | 429 | 500; body: { error: string } };

const MAX_PAGE_SIZE = 50;
const DEFAULT_PAGE_SIZE = 20;

function toPublicTrainDto(record: TrainRecord): PublicTrainDto {
  // Chỉ chọn tường minh các trường công khai theo danh sách trắng
  return {
    trainCode: record.trainCode,
    route: record.route,
    departureTime: record.departureTime,
    availableCoaches: record.availableCoaches,
  };
}

function parsePagination(
  rawLimit: unknown,
  rawOffset: unknown,
): { limit: number; offset: number } | null {
  const limit = rawLimit === undefined ? DEFAULT_PAGE_SIZE : Number(rawLimit);
  const offset = rawOffset === undefined ? 0 : Number(rawOffset);

  if (!Number.isInteger(limit) || !Number.isInteger(offset)) {
    return null;
  }
  if (limit < 1 || offset < 0) {
    return null;
  }

  return {
    limit: Math.min(limit, MAX_PAGE_SIZE),
    offset,
  };
}

async function handleListTrains(input: {
  method: string;
  isRateLimited: boolean;
  query: { limit?: unknown; offset?: unknown };
  listRecords: (limit: number, offset: number) => Promise<TrainRecord[]>;
}): Promise<ApiResponse<{ items: PublicTrainDto[]; limit: number; offset: number }>> {
  if (input.method !== 'GET') {
    return { status: 405, body: { error: 'METHOD_NOT_ALLOWED' } };
  }

  if (input.isRateLimited) {
    return { status: 429, body: { error: 'RATE_LIMITED' } };
  }

  const page = parsePagination(input.query.limit, input.query.offset);
  if (!page) {
    return { status: 400, body: { error: 'INVALID_PAGINATION' } };
  }

  try {
    const records = await input.listRecords(page.limit, page.offset);
    return {
      status: 200,
      body: {
        items: records.map(toPublicTrainDto),
        limit: page.limit,
        offset: page.offset,
      },
    };
  } catch {
    // Không trả stack trace hay chi tiết câu truy vấn cơ sở dữ liệu ra client
    return { status: 500, body: { error: 'INTERNAL_ERROR' } };
  }
}

function handleDeprecatedV1Trains(): ApiResponse<never> {
  return { status: 410, body: { error: 'API_VERSION_RETIRED' } };
}
```

Trong ví dụ trên, ngay cả khi `listRecords` lấy cả bản ghi chứa `dispatchNote` và `technicalSealCode`, hàm `toPublicTrainDto` vẫn chặn hoàn toàn các trường nội bộ trước khi tuần tự hoá JSON. Đồng thời, `handleDeprecatedV1Trains` đóng hẳn phiên bản cũ thay vì để tồn tại một bản sao không còn được bảo trì.

---

## 3. Phòng tránh lỗi phân quyền và lạm dụng GraphQL

Vì GraphQL chỉ mở một endpoint HTTP duy nhất và cho phép đi tới cùng một đối tượng qua nhiều nhánh quan hệ, kiểm tra quyền ở cổng vào HTTP là chưa đủ. Bạn cần đặt toàn bộ quy tắc phân quyền vào **lớp dịch vụ nghiệp vụ dùng chung** và yêu cầu mọi resolver gọi qua lớp đó. Nhờ vậy, một trường nhạy cảm hay một nhánh quan hệ mới thêm vào đều chịu chung quy tắc kiểm tra.

Bên cạnh phân quyền ở từng trường và từng đối tượng, máy chủ GraphQL cần thêm ba hàng rào cấu hình và giới hạn truy vấn:

- **Tắt introspection ở môi trường vận hành:** khi API không mở công khai cho đối tác bên ngoài, tắt tính năng tự mô tả lược đồ để tránh phơi bày toàn bộ danh sách kiểu và trường.
- **Giới hạn độ sâu và độ phức tạp truy vấn:** từ chối các câu truy vấn lồng quá ngưỡng cho phép hoặc có tổng chi phí tính toán vượt trần trước khi chạy resolver.
- **Kiểm soát bí danh và gộp truy vấn:** giới hạn số lượng bí danh trong một tài liệu truy vấn, giới hạn kích thước mảng gộp yêu cầu và tính hạn mức tần suất theo tổng chi phí thay vì chỉ đếm số yêu cầu HTTP.

Đoạn mã TypeScript sau minh hoạ lớp dịch vụ phân quyền cho ví dụ hệ thống thư viện đại học (gồm độc giả và phiếu mượn) cùng bộ kiểm tra chính sách truy vấn GraphQL:

```ts
type LibraryActor = {
  readerId: string;
  role: 'reader' | 'librarian';
};

type ReaderRecord = {
  id: string;
  displayName: string;
  phoneNumber: string;
};

type LoanRecord = {
  id: string;
  bookTitle: string;
  readerId: string;
  dueDate: string;
};

class ForbiddenError extends Error {
  constructor(message = 'FORBIDDEN') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

class LibraryService {
  constructor(
    private readonly readers: ReadonlyMap<string, ReaderRecord>,
    private readonly loans: readonly LoanRecord[],
  ) {}

  private assertCanAccessReader(actor: LibraryActor, targetReaderId: string): void {
    if (actor.role === 'librarian' || actor.readerId === targetReaderId) {
      return;
    }
    throw new ForbiddenError();
  }

  getReaderPublicProfile(readerId: string): { id: string; displayName: string } | null {
    const reader = this.readers.get(readerId);
    if (!reader) {
      return null;
    }
    return { id: reader.id, displayName: reader.displayName };
  }

  getReaderPhoneNumber(actor: LibraryActor, targetReaderId: string): string | null {
    this.assertCanAccessReader(actor, targetReaderId);
    return this.readers.get(targetReaderId)?.phoneNumber ?? null;
  }

  getLoansForReader(actor: LibraryActor, targetReaderId: string): LoanRecord[] {
    this.assertCanAccessReader(actor, targetReaderId);
    return this.loans.filter((loan) => loan.readerId === targetReaderId);
  }
}

// Mọi resolver đều gọi qua lớp dịch vụ thay vì đọc trực tiếp nguồn dữ liệu
const resolvers = {
  Query: {
    reader: (_parent: unknown, args: { id: string }, ctx: { service: LibraryService }) =>
      ctx.service.getReaderPublicProfile(args.id),
  },
  Reader: {
    phoneNumber: (
      parent: { id: string },
      _args: unknown,
      ctx: { actor: LibraryActor; service: LibraryService },
    ) => ctx.service.getReaderPhoneNumber(ctx.actor, parent.id),
    loans: (
      parent: { id: string },
      _args: unknown,
      ctx: { actor: LibraryActor; service: LibraryService },
    ) => ctx.service.getLoansForReader(ctx.actor, parent.id),
  },
};

type GraphqlPolicyConfig = {
  environment: 'development' | 'production';
  maxDepth: number;
  maxComplexity: number;
  maxAliases: number;
  maxBatchOperations: number;
};

type ParsedQueryMetrics = {
  isIntrospection: boolean;
  depth: number;
  complexity: number;
  aliasCount: number;
  operationCount: number;
};

const PROD_GRAPHQL_POLICY: GraphqlPolicyConfig = {
  environment: 'production',
  maxDepth: 6,
  maxComplexity: 200,
  maxAliases: 10,
  maxBatchOperations: 5,
};

function validateGraphqlRequest(
  metrics: ParsedQueryMetrics,
  policy: GraphqlPolicyConfig = PROD_GRAPHQL_POLICY,
): { allowed: true; cost: number } | { allowed: false; reason: string } {
  if (policy.environment === 'production' && metrics.isIntrospection) {
    return { allowed: false, reason: 'INTROSPECTION_DISABLED' };
  }
  if (metrics.operationCount > policy.maxBatchOperations) {
    return { allowed: false, reason: 'BATCH_LIMIT_EXCEEDED' };
  }
  if (metrics.depth > policy.maxDepth) {
    return { allowed: false, reason: 'QUERY_DEPTH_EXCEEDED' };
  }
  if (metrics.aliasCount > policy.maxAliases) {
    return { allowed: false, reason: 'ALIAS_LIMIT_EXCEEDED' };
  }
  if (metrics.complexity > policy.maxComplexity) {
    return { allowed: false, reason: 'QUERY_COMPLEXITY_EXCEEDED' };
  }
  // Trả về chi phí truy vấn để bộ giới hạn tần suất trừ đúng vào hạn mức người gọi
  return { allowed: true, cost: metrics.complexity };
}
```

Cách tổ chức này tách rõ quyền đọc trường công khai (`displayName`) với quyền đọc trường nhạy cảm (`phoneNumber`) và quan hệ con (`loans`). Dù truy vấn đi trực tiếp từ `Query.reader` hay rẽ vòng từ một đối tượng khác sang `Reader`, hàm `assertCanAccessReader` vẫn luôn chạy.

---

## 4. Phòng tránh lỗi duyệt đường dẫn tệp

Cách an toàn nhất để tránh lỗi duyệt đường dẫn (Path Traversal) là **không nhận tên tệp trực tiếp từ người dùng**. Ứng dụng chỉ nhận một mã định danh gián tiếp (ví dụ mã tuyến xe buýt) rồi tra cứu trong bảng ánh xạ cố định hoặc cơ sở dữ liệu phía máy chủ để lấy đường dẫn thực tế. Khi đầu vào không bao giờ được nối vào đường dẫn hệ thống tệp, nguy cơ thoát thư mục gần như triệt tiêu hoàn toàn.

Trong tình huống bắt buộc phải tra cứu theo tên tệp tương đối, bạn cần tuân thủ chặt bốn bước sau:

1. Loại bỏ ngay đầu vào rỗng, đầu vào chứa ký tự kết thúc chuỗi (`\0`) hoặc đường dẫn tuyệt đối.
2. Chuẩn hoá thư mục gốc bằng đường dẫn thực (`realpath`) và kết hợp với đầu vào bằng `path.resolve`.
3. Kiểm tra đường dẫn ứng viên bắt đầu đúng bằng đường dẫn gốc **kèm dấu phân cách thư mục** (`path.sep`) để tránh nhầm lẫn giữa hai thư mục có chung tiền tố tên.
4. Gọi `realpath` một lần nữa trên đường dẫn ứng viên rồi kiểm tra lại tiền tố thư mục gốc để chặn liên kết tượng trưng (symlink) trỏ ra ngoài, sau đó xác nhận đích là tệp thông thường.

Đoạn mã TypeScript dưới đây trình bày đồng thời cả hai hướng cho dịch vụ tải bản đồ tuyến xe buýt:

```ts
import fs from 'node:fs/promises';
import path from 'node:path';

// Cách 1 (ưu tiên): ánh xạ mã định danh gián tiếp sang tên tệp cố định
const BUS_ROUTE_MAPS: ReadonlyMap<string, string> = new Map([
  ['bus-01', 'tuyen-01.png'],
  ['bus-02', 'tuyen-02.png'],
  ['bus-14', 'tuyen-14.png'],
]);

function resolveMapByRouteId(baseDir: string, routeId: string): string | null {
  const fixedFileName = BUS_ROUTE_MAPS.get(routeId);
  if (!fixedFileName) {
    return null;
  }
  return path.resolve(baseDir, fixedFileName);
}

// Cách 2 (khi bắt buộc dùng tên tệp): chuẩn hoá, khử symlink và kiểm tra tiền tố có dấu phân cách
function isInsideDirectory(parentRealPath: string, targetPath: string): boolean {
  const prefix = parentRealPath.endsWith(path.sep)
    ? parentRealPath
    : `${parentRealPath}${path.sep}`;
  return targetPath.startsWith(prefix);
}

async function resolveSafeFilePath(
  baseDir: string,
  requestedRelativePath: string,
): Promise<string | null> {
  if (
    requestedRelativePath.length === 0 ||
    requestedRelativePath.includes('\0') ||
    path.isAbsolute(requestedRelativePath)
  ) {
    return null;
  }

  const baseRealPath = await fs.realpath(baseDir);
  const candidatePath = path.resolve(baseRealPath, requestedRelativePath);

  if (!isInsideDirectory(baseRealPath, candidatePath)) {
    return null;
  }

  let targetRealPath: string;
  try {
    // Khử mọi liên kết tượng trưng trước khi so sánh lần cuối
    targetRealPath = await fs.realpath(candidatePath);
  } catch {
    // Không phân biệt lỗi không tồn tại với lỗi ngoài phạm vi khi trả phản hồi HTTP
    return null;
  }

  if (!isInsideDirectory(baseRealPath, targetRealPath)) {
    return null;
  }

  const stat = await fs.stat(targetRealPath);
  if (!stat.isFile()) {
    return null;
  }

  return targetRealPath;
}
```

Lưu ý chi tiết `prefix` kết thúc bằng `path.sep` trong hàm `isInsideDirectory`. Nếu thư mục gốc là `/data/maps` và thiếu dấu phân cách này, một đường dẫn như `/data/maps-private/secret.txt` vẫn sẽ vượt qua phép kiểm tra `startsWith` và gây rò dữ liệu.

---

## 5. Phòng tránh rủi ro khi nhận tệp từ người dùng

Nhận tệp tải lên là chuỗi xử lý kéo dài từ lúc đọc luồng byte, xác minh định dạng, lưu trữ trên đĩa đến khi phục vụ tệp lại cho trình duyệt. Bạn không thể dựa vào tên tệp hay tiêu đề `Content-Type` do phía gửi khai báo vì cả hai đều dễ dàng thay đổi tuỳ ý. Thay vào đó, mỗi tệp cần đi qua đủ sáu lớp phòng vệ liên tiếp:

- **Giới hạn dung lượng và hạn mức sớm:** cắt luồng ngay khi vượt kích thước tối đa (ví dụ `5 MB`) và giới hạn số tệp theo từng tài khoản.
- **Xác minh magic bytes theo danh sách trắng:** kiểm tra các byte chữ ký ở đầu nội dung tệp để khẳng định đúng định dạng cho phép thay vì nhìn phần mở rộng.
- **Tái mã hoá nội dung tệp:** giải mã rồi xuất lại ảnh sạch qua thư viện xử lý ảnh nhằm loại bỏ siêu dữ liệu ẩn và dữ liệu dư thừa đính kèm.
- **Đổi sang tên ngẫu nhiên vô nghĩa:** bỏ hoàn toàn tên tệp gốc khi lưu trữ, dùng định danh ngẫu nhiên gắn với phần mở rộng đã xác minh từ danh sách trắng.
- **Lưu ngoài thư mục thực thi và tách tên miền phục vụ:** lưu tệp ở thư mục ngoài vùng web gốc không có quyền thực thi (hoặc kho lưu trữ đối tượng riêng) và phục vụ qua origin riêng biệt, kèm lịch dọn tệp định kỳ.
- **Gắn tiêu đề phản hồi an toàn:** luôn trả `X-Content-Type-Options: nosniff`, `Content-Type` theo loại đã xác minh và `Content-Disposition: attachment` cho tệp tải xuống.

Đoạn mã TypeScript sau minh hoạ đầy đủ quy trình tiếp nhận, lưu trữ và tạo tiêu đề trả tệp cho ví dụ cổng nộp ảnh dự thi phong cảnh:

```ts
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

type AllowedImageFormat = 'png' | 'jpeg';

type ImageSpec = {
  extension: '.png' | '.jpg';
  mimeType: 'image/png' | 'image/jpeg';
};

const IMAGE_SPECS: Record<AllowedImageFormat, ImageSpec> = {
  png: { extension: '.png', mimeType: 'image/png' },
  jpeg: { extension: '.jpg', mimeType: 'image/jpeg' },
};

function detectImageFormat(buffer: Buffer): AllowedImageFormat | null {
  // Chữ ký đầu tệp PNG: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;

  if (isPng) {
    return 'png';
  }

  // Chữ ký đầu tệp JPEG: FF D8 FF
  const isJpeg =
    buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

  if (isJpeg) {
    return 'jpeg';
  }

  return null;
}

type SaveUploadResult =
  | {
      ok: true;
      storedName: string;
      mimeType: ImageSpec['mimeType'];
      byteLength: number;
    }
  | {
      ok: false;
      error: 'EMPTY_OR_TOO_LARGE' | 'UNSUPPORTED_FORMAT' | 'INVALID_IMAGE_CONTENT';
    };

async function saveContestPhoto(params: {
  rawBuffer: Buffer;
  storageDir: string;
  reencodeImage: (source: Buffer, format: AllowedImageFormat) => Promise<Buffer>;
}): Promise<SaveUploadResult> {
  if (params.rawBuffer.byteLength === 0 || params.rawBuffer.byteLength > MAX_PHOTO_BYTES) {
    return { ok: false, error: 'EMPTY_OR_TOO_LARGE' };
  }

  const detectedFormat = detectImageFormat(params.rawBuffer);
  if (!detectedFormat) {
    return { ok: false, error: 'UNSUPPORTED_FORMAT' };
  }

  let cleanBuffer: Buffer;
  try {
    // Tái mã hoá để xác minh cấu trúc ảnh hợp lệ và loại bỏ dữ liệu thừa
    cleanBuffer = await params.reencodeImage(params.rawBuffer, detectedFormat);
  } catch {
    return { ok: false, error: 'INVALID_IMAGE_CONTENT' };
  }

  if (cleanBuffer.byteLength === 0 || cleanBuffer.byteLength > MAX_PHOTO_BYTES) {
    return { ok: false, error: 'EMPTY_OR_TOO_LARGE' };
  }

  const spec = IMAGE_SPECS[detectedFormat];
  const storedName = `${crypto.randomUUID()}${spec.extension}`;
  const baseRealPath = await fs.realpath(params.storageDir);
  const destinationPath = path.resolve(baseRealPath, storedName);

  // Ghi mới hoàn toàn với quyền chỉ đọc ghi cho chủ sở hữu, không có quyền thực thi
  await fs.writeFile(destinationPath, cleanBuffer, { flag: 'wx', mode: 0o600 });

  return {
    ok: true,
    storedName,
    mimeType: spec.mimeType,
    byteLength: cleanBuffer.byteLength,
  };
}

function buildSafeDownloadHeaders(
  mimeType: ImageSpec['mimeType'],
  storedName: string,
): Record<string, string> {
  return {
    'Content-Type': mimeType,
    'Content-Disposition': `attachment; filename="${storedName}"`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, max-age=3600',
  };
}
```

Trong thực tế, ngoài đoạn mã nhận tệp ở tầng ứng dụng, bạn cần cấu hình giới hạn kích thước thân yêu cầu ngay ở reverse proxy để cắt sớm các gói tin quá lớn trước khi nạp vào bộ nhớ. Đồng thời, định kỳ chạy tác vụ dọn các tệp tạm hoặc tệp hết hạn giúp tránh rủi ro đầy ổ đĩa theo thời gian.

---

## 6. Những cách vá sai thường gặp và lý do cần tránh

Nhiều lỗi bảo mật lặp lại không phải vì thiếu ý định phòng vệ, mà vì chọn cách vá cảm tính chỉ che triệu chứng bề mặt. Bảng dưới đây tổng hợp các biện pháp không nên áp dụng và nguyên nhân gốc khiến từng cách đều thất bại:

| Nhóm chủ đề     | Cách vá sai phổ biến                                                          | Vì sao thất bại                                                                                                        |
| --------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Bề mặt API REST | Giữ nguyên JSON trả thừa trường rồi ẩn trên giao diện trình duyệt             | Người gọi có thể truy cập thẳng API bằng công cụ HTTP và đọc toàn bộ trường nội bộ bị che trên màn hình.               |
| Bề mặt API REST | Chỉ ẩn đường dẫn phiên bản cũ khỏi tài liệu mà không tắt tuyến đường          | Đường dẫn cũ vẫn đang lắng nghe trên máy chủ và thường thiếu các lớp kiểm tra quyền hoặc giới hạn tần suất mới.        |
| GraphQL         | Chỉ kiểm tra đăng nhập ở middleware của `/graphql`, bỏ trống resolver con     | Mọi người dùng đã đăng nhập đều có thể đi theo nhánh quan hệ trên đồ thị để đọc trường nhạy cảm của đối tượng khác.    |
| GraphQL         | Giới hạn tần suất chỉ đếm số yêu cầu HTTP gửi tới `/graphql`                  | Một yêu cầu HTTP có thể gộp nhiều truy vấn hoặc dùng nhiều bí danh, nhân lượng xử lý lên hàng chục lần vẫn qua hạn.    |
| Đường dẫn tệp   | Xoá chuỗi quay về thư mục cha một lần duy nhất bằng hàm thay thế chuỗi        | Chuỗi lồng nhau sau khi xoá một lượt vẫn có thể tái tạo thành đoạn điều hướng hợp lệ hoặc vượt qua bằng mã hoá khác.   |
| Đường dẫn tệp   | Kiểm tra `resolvedPath.startsWith(baseDir)` nhưng quên dấu phân cách thư mục  | Thư mục anh em có cùng tiền tố tên (như `/data/maps-private` so với `/data/maps`) vẫn khớp tiền tố và bị mở trái phép. |
| Đường dẫn tệp   | Chỉ dùng `path.resolve` mà không gọi `fs.realpath`                            | Liên kết tượng trưng đặt trong thư mục hợp lệ vẫn dẫn hệ điều hành đọc tệp nằm ngoài ranh giới cho phép.               |
| Nhận tệp        | Chỉ kiểm phần mở rộng tệp hoặc tin tiêu đề `Content-Type` trình duyệt gửi lên | Cả hai đều là chuỗi văn bản phía gửi tự đặt, không chứng minh nội dung nhị phân bên trong là định dạng an toàn.        |
| Nhận tệp        | Lưu tệp tải lên trong thư mục tĩnh công khai trên cùng origin ứng dụng        | Tệp có thể bị máy chủ diễn giải sai hoặc bị trình duyệt chạy mã kịch bản trong ngữ cảnh tin cậy của ứng dụng chính.    |

---

## 7. Bảng kiểm rà soát nhanh khi review PR

Khi tự kiểm tra mã nguồn hoặc review PR có liên quan đến API, GraphQL hay xử lý tệp, bạn có thể đối chiếu nhanh qua bảng kiểm bốn nhóm dưới đây.

### Bề mặt API REST

- [ ] Mọi handler đều chạy đủ thứ tự: xác thực, phân quyền, kiểm tra lược đồ đầu vào, giới hạn tần suất, kiểm tra nghiệp vụ.
- [ ] Mọi phản hồi JSON đều đi qua DTO hoặc lược đồ đầu ra danh sách trắng, không trả trực tiếp bản ghi cơ sở dữ liệu.
- [ ] Không còn endpoint thử nghiệm, phương thức HTTP dư thừa hoặc phiên bản API cũ chưa tắt.
- [ ] Các API danh sách đều có ngưỡng phân trang tối đa (`limit`) và không trả chi tiết lỗi kỹ thuật nội bộ ra ngoài.

### Phân quyền và cấu hình GraphQL

- [ ] Quy tắc phân quyền nằm ở lớp dịch vụ nghiệp vụ dùng chung và được gọi ở mọi resolver, kể cả trường nhạy cảm và nhánh quan hệ.
- [ ] Tính năng introspection đã tắt ở môi trường vận hành đối với API không công khai.
- [ ] Có giới hạn cứng cho độ sâu truy vấn, độ phức tạp, số bí danh và số lượng thao tác gộp trong một yêu cầu.
- [ ] Cơ chế giới hạn tần suất tính theo chi phí truy vấn thay vì chỉ đếm số yêu cầu HTTP.

### Xử lý đường dẫn tệp

- [ ] Ưu tiên dùng mã định danh gián tiếp tra cứu bảng ánh xạ phía máy chủ thay vì nhận tên tệp từ người dùng.
- [ ] Nếu buộc phải dùng đường dẫn tương đối, đã chặn ký tự `\0` và đường dẫn tuyệt đối trước khi chuẩn hoá.
- [ ] Đã chuẩn hoá bằng `path.resolve` kết hợp `fs.realpath` và kiểm tra tiền tố thư mục gốc có kèm `path.sep`.
- [ ] Phản hồi khi từ chối không tiết lộ cấu trúc thư mục hay phân biệt chi tiết lý do nội bộ.

### Nhận và phục vụ tệp từ người dùng

- [ ] Giới hạn kích thước và số lượng tệp ngay từ lớp tiếp nhận luồng và cấu hình máy chủ.
- [ ] Kiểm tra định dạng bằng danh sách trắng dựa trên chữ ký đầu tệp (`magic bytes`) và tái mã hoá nội dung khi phù hợp.
- [ ] Sinh tên tệp ngẫu nhiên phía máy chủ, bỏ hoàn toàn tên tệp gốc khi ghi xuống đĩa.
- [ ] Lưu ngoài thư mục web gốc không có quyền thực thi, phục vụ qua tên miền tách origin kèm `Content-Disposition: attachment` và `X-Content-Type-Options: nosniff`, có lịch dọn tệp định kỳ.

---

## 8. Tóm tắt

Bốn nhóm chủ đề trong Chương 5 đều xoay quanh một điểm chung: không bao giờ tin vào ranh giới hình thức như màn hình giao diện, tên đường dẫn bề mặt, phần mở rộng tệp hay tiêu đề yêu cầu. Phòng tránh bền vững luôn đến từ danh sách trắng tường minh, đặt kiểm tra quyền gần dữ liệu thực, chuẩn hoá đường dẫn thật sự ở cấp hệ điều hành và tách biệt hoàn toàn không gian lưu trữ cũng như phục vụ tệp người dùng.

Khi bước sang phần thực hành lab và bài thi cuối chương, bạn có thể dùng lại bảng kiểm ở mục 7 để rà soát tư duy phòng thủ cho từng chức năng gặp phải.
