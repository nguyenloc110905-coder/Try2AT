# Cách phòng tránh từng loại lỗ hổng trong Chương 1

> Tài liệu nguyên lý mức `L0` thuộc Chương 1 dành cho người học mới bắt đầu.
>
> Bài này tổng hợp biện pháp phòng tránh cụ thể kèm mã TypeScript an toàn cho bốn nhóm chủ đề trong Chương 1: kiểm soát truy cập mặc định từ chối, phân quyền dọc và ngang (IDOR), gán thuộc tính hàng loạt và luồng nghiệp vụ nhiều bước.

---

## 1. Kiểm soát truy cập và nguyên tắc mặc định từ chối

Mọi biện pháp bảo vệ trong Chương 1 đều bắt đầu từ nguyên tắc **mặc định từ chối** (_deny by default_). Một tuyến đường hoặc thao tác mới tạo ra luôn bị chặn cho tới khi bạn khai báo rõ ràng ai được phép gọi nó ở phía máy chủ.

Thay vì viết rời rạc các câu lệnh kiểm tra trong từng hàm xử lý, bạn cần đặt kiểm tra xác thực và vai trò ở một lớp bảo vệ trung gian tập trung (_middleware_ hoặc _guard_). Cách gom tập trung giúp bạn không bỏ quên quyền khi mở rộng chức năng mới, đồng thời đảm bảo mọi tuyến đường dùng chung một nguồn phiên đã xác thực ở máy chủ.

Trong mỗi handler phía máy chủ, bạn cần giữ cố định thứ tự bảy bước kiểm tra sau:

1. **Xác thực:** xác định danh tính người gọi từ phiên hoặc token đã kiểm chứng ở máy chủ, trả `401` nếu thiếu hoặc hết hạn.
2. **Phân quyền:** đối chiếu vai trò và phạm vi truy cập được phép trước khi đọc hay xử lý đầu vào.
3. **Kiểm tra lược đồ đầu vào:** xác minh kiểu dữ liệu, giới hạn độ dài và danh sách trắng trường hợp lệ.
4. **Giới hạn tần suất:** chặn người gọi vượt ngưỡng số lần gửi yêu cầu trong một khoảng thời gian.
5. **Kiểm tra điều kiện nghiệp vụ:** xác nhận trạng thái hiện tại của bản ghi có thoả điều kiện tiên quyết hay không.
6. **Thực thi:** đọc hoặc ghi dữ liệu qua lớp kho lưu trữ (_repository_) có phạm vi rõ ràng.
7. **Ghi log an toàn:** lưu thông tin phục vụ kiểm tra sự cố như mã phiên, hành động và kết quả, tuyệt đối không ghi mật khẩu hay token.

Đảo bước kiểm tra lược đồ đầu vào lên trước xác thực hoặc phân quyền có thể để lộ cấu trúc dữ liệu nội bộ cho người chưa có quyền. Giữ đúng chuỗi bảy bước giúp bạn khóa chặt ranh giới tin cậy ngay từ cửa vào của máy chủ.

Đoạn mã TypeScript dưới đây minh hoạ một guard phân quyền tập trung áp dụng mặc định từ chối trên ngữ cảnh hệ thống thư viện trực tuyến (vai trò `reader` và `librarian`):

```ts
type LibraryRole = 'reader' | 'librarian';

type VerifiedSession = {
  readonly userId: string;
  readonly tenantId: string;
  readonly role: LibraryRole;
};

type HttpRequest = {
  readonly sessionCookie: string | undefined;
  readonly params: Readonly<Record<string, string>>;
  readonly body: unknown;
};

type HttpResponse<T = unknown> =
  | { readonly status: 200; readonly body: T }
  | {
      readonly status: 400 | 401 | 403 | 404 | 409;
      readonly body: { readonly error: string };
    };

type SessionStore = {
  verify(cookie: string): Promise<VerifiedSession | null>;
};

type RouteHandler = (req: HttpRequest, session: VerifiedSession) => Promise<HttpResponse>;

function withAccessControl(
  sessionStore: SessionStore,
  allowedRoles: readonly LibraryRole[],
  handler: RouteHandler,
): (req: HttpRequest) => Promise<HttpResponse> {
  // Mặc định từ chối: cấu hình thiếu vai trò cho phép thì không bao giờ mở tuyến đường
  if (allowedRoles.length === 0) {
    return async () => ({ status: 403, body: { error: 'FORBIDDEN' } });
  }

  const roleAllowlist = new Set<LibraryRole>(allowedRoles);

  return async (req: HttpRequest): Promise<HttpResponse> => {
    // Bước 1: xác thực từ kho phiên phía máy chủ, không đọc vai trò từ req.body hay header tự khai
    if (!req.sessionCookie) {
      return { status: 401, body: { error: 'UNAUTHORIZED' } };
    }

    const session = await sessionStore.verify(req.sessionCookie);
    if (!session) {
      return { status: 401, body: { error: 'UNAUTHORIZED' } };
    }

    // Bước 2: phân quyền dọc theo danh sách trắng vai trò tập trung
    if (!roleAllowlist.has(session.role)) {
      return { status: 403, body: { error: 'FORBIDDEN' } };
    }

    return handler(req, session);
  };
}

// Chỉ thủ thư mới được gọi thao tác xoá đầu sách
function createDeleteBookEndpoint(
  sessionStore: SessionStore,
  deleteBook: (tenantId: string, bookId: string) => Promise<boolean>,
): (req: HttpRequest) => Promise<HttpResponse> {
  return withAccessControl(sessionStore, ['librarian'], async (req, session) => {
    const bookId = req.params['bookId'];
    if (!bookId || bookId.trim().length === 0) {
      return { status: 400, body: { error: 'INVALID_BOOK_ID' } };
    }

    const deleted = await deleteBook(session.tenantId, bookId);
    if (!deleted) {
      return { status: 404, body: { error: 'NOT_FOUND' } };
    }

    return { status: 200, body: { deletedBookId: bookId } };
  });
}
```

Điểm quan trọng của mẫu thiết kế trên là không handler nào tự lấy danh tính từ thân yêu cầu hay tiêu đề trình duyệt gửi lên. Mọi tuyến đường đều nhận đối tượng `session` đã được `sessionStore.verify` kiểm chứng xong xuôi trước khi mã nghiệp vụ kịp chạy.

---

## 2. Phòng tránh vượt quyền dọc, vượt quyền ngang và IDOR

Kiểm tra vai trò ở guard tập trung chỉ giải quyết chiều dọc, tức ngăn độc giả gọi chức năng của thủ thư. Để chặn vượt quyền ngang và lỗ hổng tham chiếu đối tượng trực tiếp (IDOR), bạn phải buộc mọi truy vấn dữ liệu mang kèm phạm vi sở hữu lấy từ phiên đã xác thực.

Nguyên tắc thực thi gồm ba ràng buộc gắn chặt với nhau:

- **Lấy `ownerId` và `tenantId` từ phiên máy chủ:** tuyệt đối không đọc hai giá trị này từ tham số đường dẫn, chuỗi truy vấn hay thân JSON do trình duyệt gửi lên.
- **Đưa điều kiện sở hữu thẳng vào truy vấn kho dữ liệu:** không truy vấn theo mỗi `recordId` rồi mới kiểm tra rải rác ở tầng trên. Mọi hàm trong repository phải nhận bắt buộc phạm vi sở hữu và ràng buộc ngay trong mệnh đề `WHERE` (chẳng hạn `WHERE id = ? AND tenant_id = ? AND owner_id = ?`).
- **Trả mã `404` thống nhất:** khi bản ghi không tồn tại hoặc thuộc về người khác, truy vấn có phạm vi đều trả kết quả rỗng và handler trả cùng một mã `404`. Cách này ngăn người gọi dò xem mã định danh nào đang tồn tại trong hệ thống.

Trong hệ thống nhiều vai trò kết hợp nhiều cơ sở — như hệ thống quản lý phòng khám nhiều cơ sở ở các bài trước — hai chiều phân quyền luôn đi cùng nhau. Bệnh nhân chỉ xem được hồ sơ mang đúng `ownerId` của mình trong đúng cơ sở, còn bác sĩ chỉ xem được hồ sơ thuộc cơ sở (`tenantId`) nơi mình công tác và được phân công phụ trách.

Đoạn mã TypeScript sau minh hoạ lớp repository và handler truy vấn hồ sơ bệnh án có gắn phạm vi bắt buộc và trả `404` thống nhất:

```ts
type ClinicRole = 'patient' | 'doctor';

type ClinicSession = {
  readonly userId: string;
  readonly tenantId: string;
  readonly role: ClinicRole;
};

type MedicalRecord = {
  readonly id: string;
  readonly tenantId: string;
  readonly ownerId: string;
  readonly assignedDoctorId: string;
  readonly summary: string;
  readonly createdAtIso: string;
};

type ScopedRecordQuery =
  | {
      readonly kind: 'patient_scope';
      readonly recordId: string;
      readonly tenantId: string;
      readonly ownerId: string;
    }
  | {
      readonly kind: 'doctor_scope';
      readonly recordId: string;
      readonly tenantId: string;
      readonly assignedDoctorId: string;
    };

type MedicalRecordRepository = {
  // Repository không cung cấp hàm findById trần để tránh gọi nhầm thiếu phạm vi
  findOneScoped(query: ScopedRecordQuery): Promise<MedicalRecord | null>;
};

type PublicMedicalRecordDto = {
  readonly id: string;
  readonly summary: string;
  readonly createdAtIso: string;
};

type RecordResponse =
  | { readonly status: 200; readonly body: PublicMedicalRecordDto }
  | { readonly status: 400 | 404; readonly body: { readonly error: string } };

async function getMedicalRecordHandler(
  recordId: string | undefined,
  session: ClinicSession,
  repo: MedicalRecordRepository,
): Promise<RecordResponse> {
  if (!recordId || !/^[a-zA-Z0-9_-]{1,64}$/.test(recordId)) {
    return { status: 400, body: { error: 'INVALID_RECORD_ID' } };
  }

  // Phạm vi tenantId và ownerId/assignedDoctorId luôn lấy từ phiên máy chủ, không lấy từ request
  const query: ScopedRecordQuery =
    session.role === 'doctor'
      ? {
          kind: 'doctor_scope',
          recordId,
          tenantId: session.tenantId,
          assignedDoctorId: session.userId,
        }
      : {
          kind: 'patient_scope',
          recordId,
          tenantId: session.tenantId,
          ownerId: session.userId,
        };

  const record = await repo.findOneScoped(query);

  // Trả 404 thống nhất cho cả không tồn tại lẫn không thuộc phạm vi quyền để không lộ tồn tại bản ghi
  if (!record) {
    return { status: 404, body: { error: 'NOT_FOUND' } };
  }

  return {
    status: 200,
    body: {
      id: record.id,
      summary: record.summary,
      createdAtIso: record.createdAtIso,
    },
  };
}
```

Nhờ bỏ hẳn hàm `findById` không có phạm vi ở lớp repository, trình biên dịch TypeScript ép mọi điểm gọi phải truyền đủ `tenantId` cùng `ownerId` hoặc `assignedDoctorId`. Ngay cả khi người gọi thử truyền một mã hồ sơ hợp lệ của người khác, truy vấn vẫn không khớp và hệ thống chỉ trả đúng một mã `404` nhất quán.

---

## 3. Phòng tránh gán thuộc tính hàng loạt (Mass Assignment)

Lỗ hổng gán thuộc tính hàng loạt xuất hiện khi máy chủ lấy thẳng dữ liệu từ thân yêu cầu HTTP và đưa vào câu lệnh tạo hoặc cập nhật mô hình dữ liệu. Cách phòng tránh triệt để duy nhất là áp dụng **danh sách trắng trường được phép ghi** bằng DTO kết hợp lược đồ kiểm tra đầu vào (như `zod`).

Bạn cần thực hiện đồng bộ ba bước sau ở mọi endpoint nhận dữ liệu cập nhật:

1. **Khai báo lược đồ danh sách trắng theo từng chức năng:** mỗi chức năng tự sửa hồ sơ có một lược đồ riêng chỉ liệt kê các trường người gọi thực sự được sửa. Dùng `.strict()` để chủ động từ chối ngay khi yêu cầu chứa thêm trường lạ ngoài danh sách.
2. **Trích xuất tường minh sang DTO:** sau khi lược đồ xác nhận hợp lệ, tạo một đối tượng DTO chỉ chứa đúng các thuộc tính cho phép ghi, không truyền lại đối tượng `rawBody` ban đầu.
3. **Khoá cột cập nhật ở lớp repository:** câu lệnh ghi xuống cơ sở dữ liệu chỉ nhận đúng kiểu DTO và chỉ cập nhật từng cột tường minh, tuyệt đối không nhận kiểu `Partial<Model>` hay duyệt động các khoá của đối tượng.

Đoạn mã TypeScript dưới đây dùng `zod` để bảo vệ chức năng tự cập nhật hồ sơ thành viên câu lạc bộ (ngữ cảnh ở Bài 04), tách biệt rõ trường cá nhân với các trường nội bộ như `membershipTier`, `isVerified` và `role`:

```ts
import { z } from 'zod';

type MemberRole = 'member' | 'moderator';

type MemberRecord = {
  readonly id: string;
  readonly tenantId: string;
  readonly displayName: string;
  readonly bio: string;
  readonly avatarUrl: string | null;
  // Các trường do hệ thống quản lý, tuyệt đối không nhận từ biểu mẫu hồ sơ cá nhân
  readonly membershipTier: 'standard' | 'sponsor';
  readonly isVerified: boolean;
  readonly role: MemberRole;
};

type MemberSession = {
  readonly userId: string;
  readonly tenantId: string;
};

// Lược đồ danh sách trắng chỉ liệt kê đúng ba trường chủ tài khoản được tự sửa
const UpdateMemberProfileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(80),
    bio: z.string().trim().max(300),
    avatarUrl: z
      .string()
      .url()
      .refine((value) => value.startsWith('https://'), {
        message: 'Avatar URL must use HTTPS',
      })
      .nullable(),
  })
  .strict();

type UpdateMemberProfileDto = z.infer<typeof UpdateMemberProfileSchema>;

type MemberRepository = {
  // Chỉ nhận DTO hẹp và định danh từ phiên, không nhận Partial<MemberRecord>
  updateOwnProfile(
    tenantId: string,
    memberId: string,
    patch: UpdateMemberProfileDto,
  ): Promise<MemberRecord | null>;
};

type ProfileUpdateResponse =
  | {
      readonly status: 200;
      readonly body: {
        readonly displayName: string;
        readonly bio: string;
        readonly avatarUrl: string | null;
      };
    }
  | { readonly status: 400 | 404; readonly body: { readonly error: string } };

async function updateOwnProfileHandler(
  rawBody: unknown,
  session: MemberSession,
  repo: MemberRepository,
): Promise<ProfileUpdateResponse> {
  const parsed = UpdateMemberProfileSchema.safeParse(rawBody);
  if (!parsed.success) {
    // Mọi trường lạ như membershipTier, isVerified hay role bị từ chối ngay tại đây
    return { status: 400, body: { error: 'INVALID_PROFILE_INPUT' } };
  }

  // Trích xuất tường minh từng trường hợp lệ thay vì dùng toán tử trải đối tượng từ rawBody
  const safePatch: UpdateMemberProfileDto = {
    displayName: parsed.data.displayName,
    bio: parsed.data.bio,
    avatarUrl: parsed.data.avatarUrl,
  };

  const updated = await repo.updateOwnProfile(session.tenantId, session.userId, safePatch);

  if (!updated) {
    return { status: 404, body: { error: 'NOT_FOUND' } };
  }

  return {
    status: 200,
    body: {
      displayName: updated.displayName,
      bio: updated.bio,
      avatarUrl: updated.avatarUrl,
    },
  };
}
```

Khi đội ngũ phát triển bổ sung thêm cột mới vào bảng thành viên về sau (ví dụ cột `creditBalance` hay `isSuspended`), lược đồ `UpdateMemberProfileSchema` và kiểu `UpdateMemberProfileDto` không đổi. Dữ liệu mới vì thế không bao giờ tự động bị mở ra cho yêu cầu cập nhật hồ sơ.

---

## 4. Phòng tránh lỗi bỏ bước trong luồng nghiệp vụ

Với quy trình nhiều bước, xác thực đúng người và kiểm tra đúng chủ sở hữu vẫn chưa đủ. Bạn cần mô hình hoá vòng đời đối tượng thành một **bảng chuyển trạng thái hợp lệ ở máy chủ**, sau đó ràng buộc trạng thái hiện tại ngay trong câu lệnh cập nhật bên trong một giao dịch cơ sở dữ liệu (_transaction_).

Cơ chế phòng vệ chuẩn dựa trên hai lớp kiểm tra phối hợp nhau:

- **Bảng chuyển trạng thái tường minh:** khai báo tập trạng thái nguồn được phép đi tới từng trạng thái đích, bao gồm cả trạng thái kết thúc (từ đó không còn đường chuyển nào khác).
- **Cập nhật có điều kiện trong giao dịch:** câu lệnh cập nhật luôn gắn kèm điều kiện `WHERE id = ? AND tenant_id = ? AND owner_id = ? AND status = expectedStatus` và kiểm tra số dòng bị ảnh hưởng đúng bằng một. Nếu hai yêu cầu gửi song song hoặc một yêu cầu cố bỏ bước, chỉ giao dịch đầu tiên khớp đúng `expectedStatus` mới thành công, mọi yêu cầu còn lại nhận `updatedRows === 0` và bị từ chối với mã `409`.

Đoạn mã TypeScript dưới đây cài đặt bảng chuyển trạng thái và cập nhật có điều kiện trong giao dịch cho quy trình đăng ký thi chứng chỉ ở Bài 05:

```ts
type ExamStatus = 'subject_selected' | 'fee_confirmed' | 'admit_card_issued' | 'cancelled';

type CandidateSession = {
  readonly userId: string;
  readonly tenantId: string;
};

type ExamRegistration = {
  readonly id: string;
  readonly tenantId: string;
  readonly candidateId: string;
  readonly status: ExamStatus;
  readonly admitCardCode: string | null;
};

// Bảng chuyển trạng thái hợp lệ duy nhất ở máy chủ; trạng thái kết thúc có mảng đích rỗng
const ALLOWED_TRANSITIONS: Readonly<Record<ExamStatus, readonly ExamStatus[]>> = {
  subject_selected: ['fee_confirmed', 'cancelled'],
  fee_confirmed: ['admit_card_issued', 'cancelled'],
  admit_card_issued: [],
  cancelled: [],
};

function isTransitionAllowed(from: ExamStatus, to: ExamStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

type ConditionalUpdateInput = {
  readonly registrationId: string;
  readonly tenantId: string;
  readonly candidateId: string;
  readonly expectedStatus: ExamStatus;
  readonly nextStatus: ExamStatus;
  readonly admitCardCode: string;
};

type ExamTransaction = {
  findRegistrationScoped(
    registrationId: string,
    tenantId: string,
    candidateId: string,
  ): Promise<ExamRegistration | null>;
  // Thực thi UPDATE exam_registrations SET status = ?, admit_card_code = ?
  // WHERE id = ? AND tenant_id = ? AND candidate_id = ? AND status = ?
  // Trả về số dòng thực sự được cập nhật (0 hoặc 1)
  compareAndSwapStatus(input: ConditionalUpdateInput): Promise<number>;
};

type ExamRegistrationStore = {
  runInTransaction<T>(work: (tx: ExamTransaction) => Promise<T>): Promise<T>;
};

type IssueAdmitCardResponse =
  | { readonly status: 200; readonly body: { readonly admitCardCode: string } }
  | {
      readonly status: 400 | 404 | 409;
      readonly body: { readonly error: string };
    };

async function issueAdmitCardHandler(
  registrationId: string | undefined,
  session: CandidateSession,
  store: ExamRegistrationStore,
  generateAdmitCardCode: () => string,
): Promise<IssueAdmitCardResponse> {
  if (!registrationId || !/^[a-zA-Z0-9_-]{1,64}$/.test(registrationId)) {
    return { status: 400, body: { error: 'INVALID_REGISTRATION_ID' } };
  }

  const expectedStatus: ExamStatus = 'fee_confirmed';
  const nextStatus: ExamStatus = 'admit_card_issued';

  // Khẳng định chuyển trạng thái hợp lệ theo bảng thiết kế trước khi chạm vào dữ liệu
  if (!isTransitionAllowed(expectedStatus, nextStatus)) {
    return { status: 409, body: { error: 'INVALID_STATE_TRANSITION' } };
  }

  return store.runInTransaction(async (tx) => {
    const registration = await tx.findRegistrationScoped(
      registrationId,
      session.tenantId,
      session.userId,
    );

    if (!registration) {
      return { status: 404, body: { error: 'NOT_FOUND' } };
    }

    // Kiểm tra xem trạng thái hiện tại trong cơ sở dữ liệu có được phép chuyển sang bước cấp phiếu không
    if (
      registration.status !== expectedStatus ||
      !isTransitionAllowed(registration.status, nextStatus)
    ) {
      return { status: 409, body: { error: 'PREREQUISITE_STEP_NOT_COMPLETED' } };
    }

    const admitCardCode = generateAdmitCardCode();

    // Cập nhật có điều kiện WHERE status = expectedStatus chặn đồng thời cả bỏ bước lẫn gửi lặp song song
    const updatedRows = await tx.compareAndSwapStatus({
      registrationId: registration.id,
      tenantId: session.tenantId,
      candidateId: session.userId,
      expectedStatus,
      nextStatus,
      admitCardCode,
    });

    if (updatedRows !== 1) {
      return { status: 409, body: { error: 'STATE_CONFLICT' } };
    }

    return { status: 200, body: { admitCardCode } };
  });
}
```

Cách viết trên bảo vệ quy trình theo hai lớp cùng lúc. Nếu hồ sơ mới ở trạng thái `subject_selected`, điều kiện tiên quyết chặn ngay trước khi sinh mã phiếu. Nếu hai yêu cầu cấp phiếu chạy vào cùng một thời điểm, ràng buộc `WHERE status = 'fee_confirmed'` trong giao dịch đảm bảo chỉ đúng một giao dịch cập nhật được bản ghi.

---

## 5. Những cách vá sai thường gặp và lý do cần tránh

Rất nhiều sự cố trong thực tế xảy ra sau khi lập trình viên đã "vá" nhưng chọn biện pháp chỉ che triệu chứng bề mặt. Bảng dưới đây tổng hợp các cách làm không nên áp dụng và lý do từng cách đều thất bại:

| Nhóm lỗ hổng             | Cách vá sai phổ biến                                                                      | Vì sao thất bại                                                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Kiểm soát truy cập       | Ẩn nút bấm, ẩn đường dẫn trên menu hoặc chuyển hướng bằng mã giao diện trình duyệt        | Người gọi gửi trực tiếp yêu cầu HTTP tới máy chủ sẽ bỏ qua hoàn toàn toàn bộ lớp giao diện.                                 |
| Kiểm soát truy cập       | Đọc `role`, `tenantId` hoặc `ownerId` từ tiêu đề hay thân yêu cầu trình duyệt gửi lên     | Trình duyệt nằm ngoài ranh giới tin cậy nên mọi thông tin tự khai đều có thể bị chỉnh sửa tự do.                            |
| Phân quyền ngang / IDOR  | Đổi mã định danh tuần tự sang UUID ngẫu nhiên rồi bỏ bước kiểm tra chủ sở hữu             | UUID chỉ làm khó việc đoán mã; khi mã bị lộ qua đường dẫn chia sẻ, lịch sử trình duyệt hoặc log, lỗ hổng vẫn y nguyên.      |
| Phân quyền ngang / IDOR  | Trả `403` cho bản ghi của người khác và trả `404` cho bản ghi không tồn tại               | Sự khác biệt mã phản hồi giúp kẻ dò phân biệt chính xác mã định danh nào đang tồn tại trong cơ sở dữ liệu.                  |
| Gán thuộc tính hàng loạt | Dùng danh sách đen để xoá thủ công vài trường nhạy cảm (như `delete body.role`)           | Khi bảng dữ liệu thêm cột nhạy cảm mới như trạng thái xác minh hay hạn mức, danh sách đen cũ lập tức để lọt cột mới.        |
| Gán thuộc tính hàng loạt | Gắn thuộc tính `disabled` hoặc `readonly` trên ô nhập liệu HTML để khoá trường nhạy cảm   | Thuộc tính HTML chỉ tác động lên cách hiển thị trên trình duyệt; yêu cầu HTTP gửi thẳng vẫn đính kèm trường đó bình thường. |
| Luồng nghiệp vụ          | Tin vào trường `step` hoặc cờ xác nhận bước trước do trình duyệt tự gửi kèm trong yêu cầu | Máy chủ không kiểm chứng trạng thái lưu trong cơ sở dữ liệu nên yêu cầu nhảy thẳng bước cuối vẫn lọt qua.                   |
| Luồng nghiệp vụ          | Đọc trạng thái bằng `SELECT` rồi gọi `UPDATE` không có `WHERE status = expectedStatus`    | Hai yêu cầu gửi song song có thể cùng đọc thấy trạng thái cũ hợp lệ rồi cùng cập nhật, gây cấp trùng hoặc bỏ qua ràng buộc. |

---

## 6. Bảng kiểm rà soát nhanh khi review PR

Khi tự kiểm tra mã nguồn của mình hoặc review PR của đồng đội có chạm vào endpoint, phân quyền hay quy trình nhiều bước, bạn có thể rà nhanh theo bốn nhóm dưới đây.

### Kiểm soát truy cập và mặc định từ chối

- [ ] Mọi tuyến đường mới đều đi qua lớp guard xác thực và phân quyền tập trung theo nguyên tắc mặc định từ chối.
- [ ] Danh tính, vai trò và `tenantId` đều lấy từ phiên đã kiểm chứng phía máy chủ, không lấy từ header, query hay body của yêu cầu.
- [ ] Mỗi handler giữ đúng thứ tự: xác thực, phân quyền, kiểm tra lược đồ đầu vào, giới hạn tần suất, kiểm tra nghiệp vụ, thực thi và ghi log an toàn.
- [ ] Endpoint không còn dùng đã được gỡ bỏ hoặc vô hiệu hoá hoàn toàn thay vì chỉ ẩn trên giao diện.

### Phân quyền dọc, phân quyền ngang và IDOR

- [ ] Chức năng đặc quyền kiểm tra vai trò ở máy chủ bằng danh sách trắng, không dựa vào đường dẫn ẩn.
- [ ] Mọi truy vấn đọc, sửa và xoá tài nguyên riêng tư đều gắn bắt buộc `ownerId` hoặc `tenantId` từ phiên ngay trong điều kiện truy vấn ở repository.
- [ ] Lớp repository không mở sẵn hàm tìm theo mỗi `id` trần cho những bảng chứa dữ liệu phân tách theo người dùng hoặc theo tổ chức.
- [ ] Khi không tìm thấy bản ghi hoặc không có quyền xem, phản hồi trả mã `404` thống nhất với cùng cấu trúc thông báo.

### Gán thuộc tính hàng loạt (Mass Assignment)

- [ ] Mọi yêu cầu tạo hoặc cập nhật đều đi qua lược đồ danh sách trắng (như `zod` với `.strict()`) dành riêng cho đúng chức năng đó.
- [ ] Handler trích xuất tường minh từng trường hợp lệ sang DTO thay vì truyền trực tiếp `req.body` hoặc dùng `Partial<Model>`.
- [ ] Lớp repository chỉ cập nhật đúng danh sách cột thuộc DTO, tuyệt đối không ánh xạ động mọi thuộc tính nhận được.
- [ ] Không dùng danh sách đen (`delete body.xxx` hay `omit`) làm hàng rào bảo vệ chính.

### Luồng nghiệp vụ và chuyển trạng thái

- [ ] Quy trình nhiều bước có bảng chuyển trạng thái hợp lệ khai báo rõ ở máy chủ, bao gồm cả các trạng thái kết thúc không thể quay ngược.
- [ ] Trước khi chuyển trạng thái, máy chủ đọc trạng thái hiện tại từ cơ sở dữ liệu và kiểm tra đủ điều kiện tiên quyết.
- [ ] Câu lệnh cập nhật chạy trong giao dịch kèm điều kiện `WHERE status = expectedStatus` và xác minh số dòng thay đổi đúng bằng một.
- [ ] Có kiểm thử tự động cho cả đường đi hợp lệ lẫn các trường hợp bị cấm như bỏ bước, chuyển ngược và gọi lặp lại.

---

## 7. Tóm tắt

Bốn nhóm biện pháp phòng tránh trong Chương 1 cùng quy về một nguyên tắc chung: mọi quyết định về quyền hạn, phạm vi dữ liệu, trường được phép ghi và thứ tự trạng thái đều phải đặt tại máy chủ trên nguồn dữ liệu đáng tin cậy. Bạn không bao giờ phó mặc các ràng buộc đó cho mã giao diện, tham số tự khai hay danh sách đen chắp vá.

Khi bước vào phần thực hành lab, làm bài thi cuối chương hoặc review mã nguồn trong công việc hằng ngày, bạn có thể dùng trực tiếp bốn đoạn mã mẫu cùng bảng kiểm ở mục 6 như khung tham chiếu để vá lỗi từ gốc.
