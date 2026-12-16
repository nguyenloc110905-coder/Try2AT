# Cách phòng tránh từng loại lỗ hổng trong Chương 2

> Tài liệu nguyên lý mức `L0` thuộc Chương 2 dành cho người học.
>
> Bài này tổng hợp biện pháp phòng tránh cụ thể kèm mã TypeScript an toàn cho năm nhóm chủ đề trong Chương 2: quản lý phiên, token có chữ ký, uỷ quyền bên thứ ba OAuth/OIDC, xác thực đa yếu tố MFA/2FA và điều kiện tranh chấp.

---

## 1. Nguyên tắc chung cho xác thực và xử lý đồng thời

Mọi lớp bảo vệ trong Chương 2 đều xoay quanh ba nguyên tắc nền tảng. Thứ nhất, mọi trạng thái xác thực và quyết định tin cậy phải nằm ở phía máy chủ, không dựa vào dữ liệu trình duyệt tự khai báo. Thứ hai, bạn không tự thiết kế thuật toán mật mã mà dùng hàm chuẩn của nền tảng hoặc thư viện đã được kiểm định với cấu hình ghim cứng.

Thứ ba, mọi điểm vào liên quan tới đăng nhập, đổi token và xác minh mã đều cần giới hạn tần suất (rate limit) và đi theo đúng thứ tự bảy bước kiểm tra trong handler. Bạn kiểm tra xác thực và phân quyền trước, sau đó mới kiểm tra lược đồ đầu vào, giới hạn tần suất, điều kiện nghiệp vụ, thực thi và ghi log an toàn không chứa bí mật hay token.

Năm đoạn mã TypeScript dưới đây đều tự chứa và chỉ dùng mô-đun `node:crypto` tiêu chuẩn để bạn nhìn rõ từng điểm kiểm tra cần thiết. Trong hệ thống thực tế, bạn nên kết hợp các nguyên tắc này với thư viện JWT và OAuth đã được kiểm định thay vì tự cài đặt lại toàn bộ đặc tả giao thức.

---

## 2. Phòng tránh lỗi quản lý phiên

Một cơ chế quản lý phiên an toàn bảo vệ trọn vẹn cả vòng đời từ lúc cấp mã cho tới khi thu hồi. Bạn cần áp dụng đồng thời năm biện pháp sau ở phía máy chủ:

1. **Sinh mã phiên đủ entropy:** tạo mã phiên bằng `crypto.randomBytes(32)` (256 bit ngẫu nhiên an toàn mật mã) và chỉ lưu giá trị băm SHA-256 của mã phiên trong kho dữ liệu. Nếu kho phiên bị lộ bản sao, kẻ đọc trộm vẫn không lấy lại được mã phiên gốc để giả mạo trình duyệt.
2. **Xoay mã phiên khi đăng nhập hoặc đổi quyền:** ngay khi đăng nhập thành công hoặc nâng cấp quyền, máy chủ xoá bản ghi gắn với mã phiên cũ (nếu có) và cấp mã phiên hoàn toàn mới. Cách này chặn lỗ hổng cố định phiên (session fixation).
3. **Đặt đủ thuộc tính bảo vệ cookie:** luôn gắn `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` và `Max-Age` rõ ràng để hạn chế đọc cookie từ JavaScript và giảm rủi ro gửi kèm chéo trang.
4. **Áp dụng hai mốc hết hạn độc lập:** lưu cả thời hạn rảnh (`idleExpiresAt`) lẫn thời hạn tuyệt đối (`absoluteExpiresAt`) trong bản ghi phiên. Mỗi yêu cầu hợp lệ có thể đẩy lùi thời hạn rảnh nhưng không bao giờ vượt quá thời hạn tuyệt đối.
5. **Thu hồi phía máy chủ khi đăng xuất và đổi mật khẩu:** đăng xuất phải xoá bản ghi phiên trong kho dữ liệu đồng thời gửi cookie `Max-Age=0` về trình duyệt. Khi người dùng đổi mật khẩu, máy chủ thu hồi toàn bộ phiên đang hoạt động của tài khoản đó.

Đoạn mã TypeScript dưới đây minh hoạ trọn vẹn vòng đời phiên an toàn trên ngữ cảnh ứng dụng quản lý lịch học trực tuyến:

```ts
import { createHash, randomBytes } from 'node:crypto';

type ScheduleRole = 'student' | 'coordinator';

type SessionRecord = {
  readonly sessionHash: string;
  readonly userId: string;
  readonly role: ScheduleRole;
  readonly createdAt: number;
  readonly idleExpiresAt: number;
  readonly absoluteExpiresAt: number;
};

type SessionStore = {
  save(record: SessionRecord): Promise<void>;
  findByHash(sessionHash: string): Promise<SessionRecord | null>;
  updateIdleExpiry(sessionHash: string, nextIdleExpiresAt: number): Promise<void>;
  deleteByHash(sessionHash: string): Promise<void>;
  deleteAllByUserId(userId: string): Promise<void>;
};

const SESSION_COOKIE_NAME = '__Host-schedule_sid';
const SESSION_BYTES = 32;
const IDLE_TTL_MS = 30 * 60 * 1000;
const ABSOLUTE_TTL_MS = 8 * 60 * 60 * 1000;

function generateRawSessionId(): string {
  // Dùng bộ sinh ngẫu nhiên an toàn mật mã, tuyệt đối không dùng Math.random hay timestamp
  return randomBytes(SESSION_BYTES).toString('base64url');
}

function hashSessionId(rawSessionId: string): string {
  return createHash('sha256').update(rawSessionId).digest('hex');
}

function formatSessionCookie(rawSessionId: string, maxAgeSeconds: number): string {
  return [
    `${SESSION_COOKIE_NAME}=${rawSessionId}`,
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
  ].join('; ');
}

function formatExpiredSessionCookie(): string {
  return formatSessionCookie('', 0);
}

async function rotateSessionOnLogin(
  store: SessionStore,
  userId: string,
  role: ScheduleRole,
  previousRawSessionId: string | undefined,
  nowMs: number,
): Promise<{ readonly setCookieHeader: string; readonly record: SessionRecord }> {
  // Xoay mã phiên: huỷ ngay mã phiên cũ trước đăng nhập để chặn cố định phiên
  if (previousRawSessionId && previousRawSessionId.length > 0) {
    await store.deleteByHash(hashSessionId(previousRawSessionId));
  }

  const nextRawSessionId = generateRawSessionId();
  const record: SessionRecord = {
    sessionHash: hashSessionId(nextRawSessionId),
    userId,
    role,
    createdAt: nowMs,
    idleExpiresAt: nowMs + IDLE_TTL_MS,
    absoluteExpiresAt: nowMs + ABSOLUTE_TTL_MS,
  };

  await store.save(record);

  const maxAgeSeconds = Math.floor(ABSOLUTE_TTL_MS / 1000);
  return {
    setCookieHeader: formatSessionCookie(nextRawSessionId, maxAgeSeconds),
    record,
  };
}

async function verifyAndRefreshSession(
  store: SessionStore,
  rawSessionId: string | undefined,
  nowMs: number,
): Promise<SessionRecord | null> {
  if (!rawSessionId || rawSessionId.length < 32) {
    return null;
  }

  const sessionHash = hashSessionId(rawSessionId);
  const record = await store.findByHash(sessionHash);
  if (!record) {
    return null;
  }

  // Từ chối và dọn bản ghi nếu quá hạn rảnh hoặc quá hạn tuyệt đối
  if (nowMs >= record.idleExpiresAt || nowMs >= record.absoluteExpiresAt) {
    await store.deleteByHash(sessionHash);
    return null;
  }

  const nextIdleExpiresAt = Math.min(nowMs + IDLE_TTL_MS, record.absoluteExpiresAt);
  await store.updateIdleExpiry(sessionHash, nextIdleExpiresAt);

  return {
    ...record,
    idleExpiresAt: nextIdleExpiresAt,
  };
}

async function logoutSession(
  store: SessionStore,
  rawSessionId: string | undefined,
): Promise<string> {
  if (rawSessionId && rawSessionId.length > 0) {
    await store.deleteByHash(hashSessionId(rawSessionId));
  }
  return formatExpiredSessionCookie();
}

async function revokeAllSessionsAfterPasswordChange(
  store: SessionStore,
  userId: string,
): Promise<void> {
  await store.deleteAllByUserId(userId);
}
```

Tiền tố `__Host-` trên tên cookie buộc trình duyệt chỉ chấp nhận cookie khi đi kèm `Secure`, `Path=/` và không có thuộc tính `Domain`. Kết hợp cùng xoay mã phiên khi đăng nhập và thu hồi ở kho lưu trữ phía máy chủ, bạn khoá chặt cả đầu cấp phát lẫn đầu kết thúc của phiên.

---

## 3. Phòng tránh lỗi cấu hình token có chữ ký

Khi ứng dụng dùng JWT để truyền danh tính giữa các dịch vụ, phần lớn lỗ hổng không nằm ở toán học mật mã mà ở cách máy chủ cấu hình bước xác minh. Bạn cần siết chặt năm điểm kiểm tra sau:

1. **Ghim cứng danh sách thuật toán phía máy chủ:** chỉ chấp nhận đúng thuật toán đã chọn trước (ví dụ `HS256` với khoá đối xứng hoặc `ES256`/`RS256` với khoá bất đối xứng). Máy chủ tuyệt đối từ chối thuật toán `none` và không dựa vào trường `alg` trong header để đổi loại khoá.
2. **Dùng khoá đủ mạnh và quản lý tách biệt:** khoá ký đối xứng cần ít nhất 32 byte (256 bit) ngẫu nhiên nạp từ biến môi trường, không dùng chuỗi ngắn dễ đoán và không lưu trong mã nguồn.
3. **Xác minh chữ ký trước khi đọc payload:** tính chữ ký kỳ vọng trên chuỗi gốc `header.payload` và so sánh bằng `crypto.timingSafeEqual` để tránh rò thông tin qua thời gian phản hồi.
4. **Kiểm tra đầy đủ `iss`, `aud` và `exp`:** sau khi chữ ký hợp lệ, bắt buộc đối chiếu nguồn phát hành (`iss`), đối tượng nhận (`aud`), hạn sử dụng (`exp`) cùng độ lệch đồng hồ nhỏ và chủ thể (`sub`).
5. **Giữ payload tối giản, không chứa dữ liệu nhạy cảm:** Base64URL chỉ là mã hoá hiển thị chứ không che giấu nội dung. Payload chỉ nên chứa định danh tối thiểu cần cho định tuyến và phân quyền, không chứa mật khẩu, khoá bí mật hay dữ liệu riêng tư không cần thiết.

Đoạn mã TypeScript dưới đây minh hoạ hàm xác minh JWT chặt chẽ cho dịch vụ đặt phòng họp nội bộ:

```ts
import { createHmac, timingSafeEqual } from 'node:crypto';

type AllowedJwtAlg = 'HS256';

type RoomBookingClaims = {
  readonly sub: string;
  readonly iss: string;
  readonly aud: string;
  readonly iat: number;
  readonly exp: number;
  readonly department: string;
};

type JwtVerifyConfig = {
  readonly hmacSecret: Buffer;
  readonly expectedIssuer: string;
  readonly expectedAudience: string;
  readonly clockSkewSeconds?: number;
};

type VerifyTokenResult =
  | { readonly ok: true; readonly claims: RoomBookingClaims }
  | {
      readonly ok: false;
      readonly error:
        | 'MISCONFIGURED_SECRET'
        | 'MALFORMED_TOKEN'
        | 'UNSUPPORTED_ALGORITHM'
        | 'INVALID_SIGNATURE'
        | 'INVALID_CLAIMS'
        | 'TOKEN_EXPIRED';
    };

const ALLOWED_ALGORITHMS: ReadonlySet<string> = new Set<AllowedJwtAlg>(['HS256']);
const MIN_HMAC_SECRET_BYTES = 32;
const DEFAULT_CLOCK_SKEW_SECONDS = 30;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function decodeBase64UrlObject(segment: string): Record<string, unknown> | null {
  try {
    const raw = Buffer.from(segment, 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function matchesAudience(audClaim: unknown, expectedAudience: string): boolean {
  if (typeof audClaim === 'string') {
    return audClaim === expectedAudience;
  }
  if (Array.isArray(audClaim)) {
    return audClaim.some((item) => typeof item === 'string' && item === expectedAudience);
  }
  return false;
}

function verifyRoomBookingToken(
  token: string,
  config: JwtVerifyConfig,
  nowSeconds: number,
): VerifyTokenResult {
  // Khoá HMAC bắt buộc đủ độ dài tối thiểu trước khi xác minh bất kỳ token nào
  if (config.hmacSecret.length < MIN_HMAC_SECRET_BYTES) {
    return { ok: false, error: 'MISCONFIGURED_SECRET' };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, error: 'MALFORMED_TOKEN' };
  }

  const encodedHeader = parts[0];
  const encodedPayload = parts[1];
  const encodedSignature = parts[2];
  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    return { ok: false, error: 'MALFORMED_TOKEN' };
  }

  const header = decodeBase64UrlObject(encodedHeader);
  if (!header || typeof header.alg !== 'string' || !ALLOWED_ALGORITHMS.has(header.alg)) {
    return { ok: false, error: 'UNSUPPORTED_ALGORITHM' };
  }

  if (header.typ !== undefined && header.typ !== 'JWT') {
    return { ok: false, error: 'MALFORMED_TOKEN' };
  }

  // Xác minh chữ ký bằng thuật toán đã ghim cứng trước khi tin nội dung payload
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const expectedSignature = createHmac('sha256', config.hmacSecret).update(signingInput).digest();
  const providedSignature = Buffer.from(encodedSignature, 'base64url');

  if (
    providedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(providedSignature, expectedSignature)
  ) {
    return { ok: false, error: 'INVALID_SIGNATURE' };
  }

  const payload = decodeBase64UrlObject(encodedPayload);
  if (!payload) {
    return { ok: false, error: 'INVALID_CLAIMS' };
  }

  const skew = config.clockSkewSeconds ?? DEFAULT_CLOCK_SKEW_SECONDS;
  const { sub, iss, aud, iat, exp, department } = payload;

  if (
    !isNonEmptyString(sub) ||
    iss !== config.expectedIssuer ||
    !matchesAudience(aud, config.expectedAudience) ||
    typeof iat !== 'number' ||
    !Number.isFinite(iat) ||
    typeof exp !== 'number' ||
    !Number.isFinite(exp) ||
    !isNonEmptyString(department)
  ) {
    return { ok: false, error: 'INVALID_CLAIMS' };
  }

  if (nowSeconds >= exp + skew || iat > nowSeconds + skew) {
    return { ok: false, error: 'TOKEN_EXPIRED' };
  }

  return {
    ok: true,
    claims: {
      sub,
      iss,
      aud: config.expectedAudience,
      iat,
      exp,
      department,
    },
  };
}
```

Khi dùng chữ ký bất đối xứng như `ES256` hoặc `RS256`, nguyên tắc ghim cứng vẫn giữ nguyên. Máy chủ chỉ giữ danh sách cho phép chứa đúng thuật toán bất đối xứng đó và chỉ truyền khoá công khai vào hàm xác minh, ngăn hoàn toàn lỗi dùng khoá công khai làm bí mật HMAC.

---

## 4. Phòng tránh lỗi uỷ quyền bên thứ ba (OAuth 2.0 / OIDC)

Luồng OAuth 2.0 kết hợp OpenID Connect đi qua nhiều bước chuyển hướng giữa trình duyệt, ứng dụng khách và máy chủ uỷ quyền. Chỉ cần bỏ lỏng một điểm đối chiếu ở callback là toàn bộ liên kết tài khoản có thể bị chiếm đoạt. Bạn cần bảo vệ năm điểm sau:

1. **Khớp chính xác `redirect_uri` theo danh sách trắng:** so sánh đầy đủ toàn bộ chuỗi URL đăng ký sẵn gồm giao thức, tên miền, cổng và đường dẫn. Không dùng `startsWith`, biểu thức chính quy lỏng hoặc ký tự đại diện mở.
2. **Bắt buộc `state` chống giả mạo phiên liên kết:** sinh chuỗi ngẫu nhiên an toàn mật mã, lưu gắn với phiên hiện tại ở máy chủ, so sánh bằng `crypto.timingSafeEqual` khi callback trả về và xoá ngay sau một lần đối chiếu.
3. **Bắt buộc PKCE với `S256`:** sinh `code_verifier` ngẫu nhiên lưu trong phiên máy chủ, gửi `code_challenge` dạng băm SHA-256 ở bước chuyển hướng và chỉ gửi `code_verifier` qua kênh máy chủ với máy chủ lúc đổi mã.
4. **Chỉ dùng mã uỷ quyền (`code`) một lần:** mã uỷ quyền cần thời hạn ngắn và bị tiêu thụ nguyên tử ngay ở lần đổi đầu tiên. Nếu mã bị gửi lại lần hai, máy chủ uỷ quyền từ chối và thu hồi các token đã cấp từ mã đó.
5. **Kiểm tra `email_verified` và danh tính chuẩn trước khi liên kết tài khoản:** xác minh đầy đủ chữ ký, `iss`, `aud`, `exp` và `nonce` của ID Token. Ưu tiên ánh xạ người dùng theo cặp bất biến `(iss, sub)` và chỉ cho phép liên kết theo địa chỉ email khi `email_verified === true`.

Đoạn mã TypeScript dưới đây minh hoạ hai bước khởi tạo và xử lý callback an toàn cho ứng dụng in ảnh trực tuyến:

```ts
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

type OAuthPendingTransaction = {
  readonly sessionId: string;
  readonly state: string;
  readonly nonce: string;
  readonly codeVerifier: string;
  readonly redirectUri: string;
  readonly expiresAtMs: number;
};

type OAuthTransactionStore = {
  save(tx: OAuthPendingTransaction): Promise<void>;
  // Lấy và xoá nguyên tử bản ghi giao dịch gắn với phiên để mỗi state chỉ dùng đúng một lần
  consumeBySessionId(sessionId: string): Promise<OAuthPendingTransaction | null>;
};

type VerifiedIdTokenClaims = {
  readonly iss: string;
  readonly aud: string;
  readonly sub: string;
  readonly nonce: string;
  readonly expSeconds: number;
  readonly email: string | undefined;
  readonly emailVerified: boolean;
};

type TokenExchangeClient = {
  // Đổi code + codeVerifier qua kênh máy chủ với máy chủ; phía IdP tiêu thụ code đúng một lần
  exchangeAuthorizationCodeOnce(input: {
    readonly code: string;
    readonly codeVerifier: string;
    readonly redirectUri: string;
  }): Promise<{ readonly idTokenClaims: VerifiedIdTokenClaims } | null>;
};

type PhotoPrintAccount = {
  readonly accountId: string;
  readonly email: string;
};

type AccountDirectory = {
  findByFederatedIdentity(issuer: string, subject: string): Promise<PhotoPrintAccount | null>;
  findByVerifiedEmail(email: string): Promise<PhotoPrintAccount | null>;
  linkFederatedIdentity(accountId: string, issuer: string, subject: string): Promise<void>;
};

type StartOAuthResult =
  | { readonly ok: true; readonly authorizationUrl: string }
  | { readonly ok: false; readonly error: 'INVALID_REDIRECT_URI' };

type OAuthCallbackResult =
  | { readonly ok: true; readonly account: PhotoPrintAccount }
  | {
      readonly ok: false;
      readonly error:
        | 'INVALID_REDIRECT_URI'
        | 'MISSING_OR_EXPIRED_STATE'
        | 'STATE_MISMATCH'
        | 'CODE_EXCHANGE_FAILED'
        | 'INVALID_ID_TOKEN'
        | 'UNVERIFIED_EMAIL_CANNOT_LINK'
        | 'ACCOUNT_NOT_FOUND';
    };

const AUTHORIZE_ENDPOINT = 'https://id.cloud-photos.example/oauth/authorize';
const EXPECTED_ISSUER = 'https://id.cloud-photos.example';
const EXPECTED_CLIENT_ID = 'photo-print-web';
const ALLOWED_REDIRECT_URIS: ReadonlySet<string> = new Set<string>([
  'https://in-anh.example/auth/callback',
]);
const OAUTH_TX_TTL_MS = 5 * 60 * 1000;

function safeStringEqual(left: string, right: string): boolean {
  const leftBuf = Buffer.from(left, 'utf8');
  const rightBuf = Buffer.from(right, 'utf8');
  if (leftBuf.length !== rightBuf.length) {
    return false;
  }
  return timingSafeEqual(leftBuf, rightBuf);
}

function computePkceChallenge(codeVerifier: string): string {
  return createHash('sha256').update(codeVerifier).digest('base64url');
}

async function startOAuthLogin(
  sessionId: string,
  redirectUri: string,
  txStore: OAuthTransactionStore,
  nowMs: number,
): Promise<StartOAuthResult> {
  // Khớp chính xác danh sách trắng redirect_uri, tuyệt đối không dùng startsWith
  if (!ALLOWED_REDIRECT_URIS.has(redirectUri)) {
    return { ok: false, error: 'INVALID_REDIRECT_URI' };
  }

  const state = randomBytes(32).toString('base64url');
  const nonce = randomBytes(32).toString('base64url');
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = computePkceChallenge(codeVerifier);

  await txStore.save({
    sessionId,
    state,
    nonce,
    codeVerifier,
    redirectUri,
    expiresAtMs: nowMs + OAUTH_TX_TTL_MS,
  });

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: EXPECTED_CLIENT_ID,
    redirect_uri: redirectUri,
    scope: 'openid email photos.album.read',
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });

  return {
    ok: true,
    authorizationUrl: `${AUTHORIZE_ENDPOINT}?${params.toString()}`,
  };
}

async function handleOAuthCallback(
  sessionId: string,
  returnedCode: string | undefined,
  returnedState: string | undefined,
  redirectUri: string,
  txStore: OAuthTransactionStore,
  tokenClient: TokenExchangeClient,
  accounts: AccountDirectory,
  nowMs: number,
): Promise<OAuthCallbackResult> {
  if (!ALLOWED_REDIRECT_URIS.has(redirectUri)) {
    return { ok: false, error: 'INVALID_REDIRECT_URI' };
  }

  if (!returnedCode || !returnedState) {
    return { ok: false, error: 'MISSING_OR_EXPIRED_STATE' };
  }

  // Tiêu thụ giao dịch gắn với phiên hiện tại ngay lập tức để chặn dùng lại state
  const pendingTx = await txStore.consumeBySessionId(sessionId);
  if (!pendingTx || nowMs >= pendingTx.expiresAtMs || pendingTx.redirectUri !== redirectUri) {
    return { ok: false, error: 'MISSING_OR_EXPIRED_STATE' };
  }

  if (!safeStringEqual(pendingTx.state, returnedState)) {
    return { ok: false, error: 'STATE_MISMATCH' };
  }

  const exchange = await tokenClient.exchangeAuthorizationCodeOnce({
    code: returnedCode,
    codeVerifier: pendingTx.codeVerifier,
    redirectUri: pendingTx.redirectUri,
  });
  if (!exchange) {
    return { ok: false, error: 'CODE_EXCHANGE_FAILED' };
  }

  const claims = exchange.idTokenClaims;
  const nowSeconds = Math.floor(nowMs / 1000);
  if (
    claims.iss !== EXPECTED_ISSUER ||
    claims.aud !== EXPECTED_CLIENT_ID ||
    claims.expSeconds <= nowSeconds ||
    !safeStringEqual(claims.nonce, pendingTx.nonce)
  ) {
    return { ok: false, error: 'INVALID_ID_TOKEN' };
  }

  // Ưu tiên tìm theo cặp danh tính bất biến (iss, sub) trước khi cân nhắc liên kết theo email
  const linkedAccount = await accounts.findByFederatedIdentity(claims.iss, claims.sub);
  if (linkedAccount) {
    return { ok: true, account: linkedAccount };
  }

  // Không bao giờ tự động liên kết tài khoản khi nhà cung cấp chưa xác nhận email_verified === true
  if (!claims.email || claims.emailVerified !== true) {
    return { ok: false, error: 'UNVERIFIED_EMAIL_CANNOT_LINK' };
  }

  const existingByEmail = await accounts.findByVerifiedEmail(claims.email);
  if (!existingByEmail) {
    return { ok: false, error: 'ACCOUNT_NOT_FOUND' };
  }

  await accounts.linkFederatedIdentity(existingByEmail.accountId, claims.iss, claims.sub);
  return { ok: true, account: existingByEmail };
}
```

Sau khi `handleOAuthCallback` trả về tài khoản hợp lệ, bạn gọi thêm bước xoay mã phiên ở mục 2 để phát phiên đăng nhập mới. Cách phối hợp này bảo đảm toàn bộ luồng OAuth/OIDC không để hở bất kỳ khe hở cố định phiên hay liên kết nhầm tài khoản nào.

---

## 5. Phòng tránh bỏ qua xác thực đa yếu tố (MFA/2FA)

Yếu tố xác thực thứ hai chỉ phát huy tác dụng khi máy chủ coi nó là một rào chắn bắt buộc trước mọi tài nguyên chính. Bạn cần cài đặt đủ năm lớp kiểm soát sau:

1. **Tách bạch trạng thái phiên `pending_mfa` và `authenticated`:** sau bước mật khẩu đúng, máy chủ chỉ tạo phiên ở trạng thái `pending_mfa`. Phiên này chỉ được phép truy cập đúng tuyến xác minh yếu tố thứ hai và đăng xuất.
2. **Bắt buộc guard xác thực đầy đủ trên mọi tuyến đường chính:** lớp trung gian dùng chung từ chối mọi yêu cầu không mang phiên ở trạng thái `authenticated`, bao gồm cả các tuyến API phụ như xuất dữ liệu hay đổi thông tin cá nhân.
3. **Gắn OTP chặt với phiên và danh tính ở máy chủ:** thử thách OTP được tra cứu theo đúng cặp `(sessionId, userId)` lấy từ phiên `pending_mfa` hiện tại. Máy chủ không bao giờ nhận `userId` hoặc trạng thái hoàn tất từ yêu cầu trình duyệt gửi lên.
4. **Giới hạn số lần thử sai cho mỗi thử thách:** đếm số lần nhập sai ở máy chủ và vô hiệu hoá thử thách ngay khi chạm ngưỡng (ví dụ tối đa năm lần) để chặn dò mã sáu chữ số.
5. **Đánh dấu mã đã dùng ngay lập tức và xoay mã phiên:** tiêu thụ mã nguyên tử để không thể nộp lại cùng một mã trong cửa sổ thời gian hiệu lực, sau đó cấp mã phiên mới ở trạng thái `authenticated` và xoá phiên `pending_mfa` cũ.

Đoạn mã TypeScript dưới đây minh hoạ lớp guard và luồng xác minh OTP an toàn cho ứng dụng nhật ký cá nhân:

```ts
import { randomBytes, timingSafeEqual } from 'node:crypto';

type AuthStage = 'pending_mfa' | 'authenticated';

type JournalSession = {
  readonly sessionId: string;
  readonly userId: string;
  readonly stage: AuthStage;
  readonly expiresAtMs: number;
};

type MfaChallenge = {
  readonly challengeId: string;
  readonly sessionId: string;
  readonly userId: string;
  readonly expectedCode: string;
  readonly failedAttempts: number;
  readonly used: boolean;
  readonly expiresAtMs: number;
};

type MfaAuthStore = {
  findActiveChallenge(sessionId: string, userId: string): Promise<MfaChallenge | null>;
  incrementFailedAttempts(challengeId: string): Promise<number>;
  invalidateChallenge(challengeId: string): Promise<void>;
  // Đánh dấu mã đã dùng nguyên tử (WHERE id = ? AND used = 0); trả về false nếu mã đã bị dùng
  markChallengeUsedOnce(challengeId: string): Promise<boolean>;
  promoteSessionWithRotation(
    oldSessionId: string,
    newSessionId: string,
    userId: string,
    expiresAtMs: number,
  ): Promise<JournalSession>;
};

type GuardResult =
  | { readonly ok: true; readonly session: JournalSession }
  | {
      readonly ok: false;
      readonly status: 401 | 403;
      readonly error: 'UNAUTHORIZED' | 'MFA_REQUIRED';
    };

type VerifyMfaResult =
  | { readonly ok: true; readonly session: JournalSession }
  | {
      readonly ok: false;
      readonly status: 400 | 401 | 403 | 429;
      readonly error:
        | 'INVALID_STAGE'
        | 'INVALID_OTP_FORMAT'
        | 'CHALLENGE_EXPIRED'
        | 'TOO_MANY_ATTEMPTS'
        | 'INVALID_OTP'
        | 'OTP_ALREADY_USED';
    };

const MAX_MFA_ATTEMPTS = 5;
const FULL_SESSION_TTL_MS = 4 * 60 * 60 * 1000;

function safeOtpEqual(expected: string, submitted: string): boolean {
  const expectedBuf = Buffer.from(expected, 'utf8');
  const submittedBuf = Buffer.from(submitted, 'utf8');
  if (expectedBuf.length !== submittedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, submittedBuf);
}

function requireAuthenticatedSession(session: JournalSession | null, nowMs: number): GuardResult {
  if (!session || nowMs >= session.expiresAtMs) {
    return { ok: false, status: 401, error: 'UNAUTHORIZED' };
  }

  // Phiên mới qua mật khẩu (pending_mfa) tuyệt đối không được vào tài nguyên nhật ký chính
  if (session.stage !== 'authenticated') {
    return { ok: false, status: 403, error: 'MFA_REQUIRED' };
  }

  return { ok: true, session };
}

async function verifyMfaChallenge(
  session: JournalSession,
  submittedCode: string,
  store: MfaAuthStore,
  nowMs: number,
): Promise<VerifyMfaResult> {
  if (session.stage !== 'pending_mfa' || nowMs >= session.expiresAtMs) {
    return { ok: false, status: 403, error: 'INVALID_STAGE' };
  }

  if (!/^\d{6}$/.test(submittedCode)) {
    return { ok: false, status: 400, error: 'INVALID_OTP_FORMAT' };
  }

  // Luôn tra cứu thử thách gắn đúng với sessionId và userId của phiên hiện tại ở máy chủ
  const challenge = await store.findActiveChallenge(session.sessionId, session.userId);
  if (!challenge || nowMs >= challenge.expiresAtMs) {
    return { ok: false, status: 401, error: 'CHALLENGE_EXPIRED' };
  }

  if (challenge.used) {
    return { ok: false, status: 401, error: 'OTP_ALREADY_USED' };
  }

  if (challenge.failedAttempts >= MAX_MFA_ATTEMPTS) {
    await store.invalidateChallenge(challenge.challengeId);
    return { ok: false, status: 429, error: 'TOO_MANY_ATTEMPTS' };
  }

  if (!safeOtpEqual(challenge.expectedCode, submittedCode)) {
    const nextAttempts = await store.incrementFailedAttempts(challenge.challengeId);
    if (nextAttempts >= MAX_MFA_ATTEMPTS) {
      await store.invalidateChallenge(challenge.challengeId);
      return { ok: false, status: 429, error: 'TOO_MANY_ATTEMPTS' };
    }
    return { ok: false, status: 401, error: 'INVALID_OTP' };
  }

  // Đánh dấu mã đã dùng nguyên tử để chặn gửi song song cùng một mã OTP
  const consumed = await store.markChallengeUsedOnce(challenge.challengeId);
  if (!consumed) {
    return { ok: false, status: 401, error: 'OTP_ALREADY_USED' };
  }

  // Xoay mã phiên mới khi nâng cấp từ pending_mfa lên authenticated
  const rotatedSessionId = randomBytes(32).toString('base64url');
  const fullSession = await store.promoteSessionWithRotation(
    session.sessionId,
    rotatedSessionId,
    session.userId,
    nowMs + FULL_SESSION_TTL_MS,
  );

  return { ok: true, session: fullSession };
}
```

Với phương thức TOTP theo cửa sổ 30 giây, bạn áp dụng đúng nguyên tắc tương tự bằng cách lưu mốc thời gian bước TOTP gần nhất đã xác minh của tài khoản và từ chối mọi mã thuộc bước nhỏ hơn hoặc bằng mốc đó. Kết hợp cùng kiểm tra nguyên tử `markChallengeUsedOnce`, hai yêu cầu nộp cùng mã vào cùng thời điểm cũng không thể vượt qua hai lần.

---

## 6. Phòng tránh điều kiện tranh chấp (Race Condition)

Để loại bỏ khoảng cửa sổ TOCTOU giữa bước đọc và bước ghi, bạn phải chuyển toàn bộ điều kiện kiểm tra xuống tầng cơ sở dữ liệu nơi tính nguyên tử được bảo đảm. Bốn biện pháp cốt lõi gồm:

1. **Gói thao tác trong giao dịch nguyên tử:** mọi bước kiểm tra và cập nhật liên quan cùng một tài nguyên dùng chung phải chạy trong một giao dịch cơ sở dữ liệu duy nhất. Nếu bất kỳ bước nào thất bại, toàn bộ thay đổi được hoàn tác (rollback) nhất quán.
2. **Cập nhật có điều kiện `WHERE` nguyên tử:** gộp điều kiện nghiệp vụ ngay trong câu lệnh ghi (ví dụ `UPDATE gym_passes SET remaining_uses = remaining_uses - 1 WHERE account_id = ? AND remaining_uses >= 1`). Sau khi chạy, máy chủ kiểm tra số dòng bị tác động phải đúng bằng một.
3. **Dùng khoá chống trùng lặp (`Idempotency-Key`) kết hợp ràng buộc `UNIQUE`:** yêu cầu tạo giao dịch hoặc trừ lượt phải gửi kèm khoá chống trùng lặp và cơ sở dữ liệu đặt ràng buộc `UNIQUE(account_id, idempotency_key)`. Hai yêu cầu giống nhau đến cùng mili giây sẽ bị ràng buộc duy nhất chặn ngay ở tầng dữ liệu.
4. **Đảm bảo tính bất biến khi gọi lại:** nếu khoá chống trùng lặp đã hoàn tất trước đó, máy chủ trả lại đúng biên lai đã lưu thay vì trừ lượt thêm lần nữa.

Đoạn mã TypeScript dưới đây minh hoạ thao tác trừ lượt thẻ tập thể dục an toàn trước các yêu cầu song song:

```ts
type CheckInReceipt = {
  readonly receiptId: string;
  readonly accountId: string;
  readonly idempotencyKey: string;
  readonly remainingUsesAfter: number;
};

type GymPassTransaction = {
  // Thực thi INSERT INTO checkin_idempotency (account_id, idempotency_key) VALUES (?, ?)
  // Bảng có ràng buộc UNIQUE(account_id, idempotency_key); trả false nếu khoá đã tồn tại
  reserveIdempotencyKey(accountId: string, idempotencyKey: string): Promise<boolean>;

  findReceiptByIdempotencyKey(
    accountId: string,
    idempotencyKey: string,
  ): Promise<CheckInReceipt | null>;

  // Thực thi câu lệnh nguyên tử:
  // UPDATE gym_passes SET remaining_uses = remaining_uses - 1
  // WHERE account_id = ? AND remaining_uses >= 1
  // Trả về số lượt còn lại sau cập nhật nếu đúng 1 dòng thay đổi, ngược lại trả null
  decrementPassAtomically(accountId: string): Promise<number | null>;

  saveReceipt(receipt: CheckInReceipt): Promise<void>;
};

type GymPassStore = {
  // Chạy toàn bộ callback trong một giao dịch DB; ném lỗi sẽ tự động rollback giao dịch
  runInTransaction<T>(work: (tx: GymPassTransaction) => Promise<T>): Promise<T>;
};

type CheckInResponse =
  | { readonly status: 200; readonly body: CheckInReceipt }
  | {
      readonly status: 400 | 409;
      readonly body: {
        readonly error: 'INVALID_IDEMPOTENCY_KEY' | 'INSUFFICIENT_PASSES' | 'REQUEST_IN_PROGRESS';
      };
    };

class InsufficientPassesError extends Error {
  constructor() {
    super('INSUFFICIENT_PASSES');
  }
}

async function redeemGymPassHandler(
  accountId: string,
  idempotencyKey: string | undefined,
  store: GymPassStore,
  generateReceiptId: () => string,
): Promise<CheckInResponse> {
  if (!idempotencyKey || !/^[a-zA-Z0-9_-]{16,64}$/.test(idempotencyKey)) {
    return { status: 400, body: { error: 'INVALID_IDEMPOTENCY_KEY' } };
  }

  try {
    const result = await store.runInTransaction(async (tx): Promise<CheckInResponse> => {
      // Bước 1: giữ chỗ khoá chống trùng lặp bằng ràng buộc UNIQUE ngay ở tầng cơ sở dữ liệu
      const reserved = await tx.reserveIdempotencyKey(accountId, idempotencyKey);
      if (!reserved) {
        const existingReceipt = await tx.findReceiptByIdempotencyKey(accountId, idempotencyKey);
        if (existingReceipt) {
          // Gọi lại cùng khoá: trả đúng biên lai cũ, không trừ thêm lượt
          return { status: 200, body: existingReceipt };
        }
        return { status: 409, body: { error: 'REQUEST_IN_PROGRESS' } };
      }

      // Bước 2: kiểm tra và trừ lượt nguyên tử trong một câu UPDATE có điều kiện WHERE
      const remainingUsesAfter = await tx.decrementPassAtomically(accountId);
      if (remainingUsesAfter === null) {
        // Ném lỗi nội bộ để hoàn tác cả bản ghi idempotency vừa giữ chỗ trong giao dịch
        throw new InsufficientPassesError();
      }

      const receipt: CheckInReceipt = {
        receiptId: generateReceiptId(),
        accountId,
        idempotencyKey,
        remainingUsesAfter,
      };
      await tx.saveReceipt(receipt);

      return { status: 200, body: receipt };
    });

    return result;
  } catch (error: unknown) {
    if (error instanceof InsufficientPassesError) {
      return { status: 409, body: { error: 'INSUFFICIENT_PASSES' } };
    }
    throw error;
  }
}
```

Cách thiết kế trên chặn cả hai kịch bản tranh chấp cùng lúc. Nếu hai yêu cầu mang cùng `idempotencyKey` đến đồng thời, ràng buộc `UNIQUE` chỉ cho phép một giao dịch giữ chỗ thành công. Nếu hai yêu cầu mang hai khoá khác nhau cùng trừ lượt cuối cùng, câu lệnh `UPDATE ... WHERE remaining_uses >= 1` bảo đảm chỉ duy nhất một giao dịch cập nhật được bản ghi.

---

## 7. Các cách vá sai hay gặp và lý do cần tránh

Nhiều lỗ hổng xác thực và tranh chấp tái xuất hiện sau khi đã vá vì biện pháp được chọn chỉ che giấu triệu chứng bề mặt. Bảng dưới đây tổng hợp mười cách vá sai thường gặp và lý do bạn cần tránh:

| Nhóm chủ đề     | Cách vá sai phổ biến                                                                      | Vì sao thất bại                                                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Quản lý phiên   | Chỉ xoá cookie ở trình duyệt khi đăng xuất mà không xoá bản ghi phiên trong kho máy chủ   | Bất kỳ ai đã sao chép mã phiên trước đó vẫn tiếp tục gửi yêu cầu hợp lệ tới máy chủ cho đến khi phiên tự hết hạn.                       |
| Quản lý phiên   | Giữ nguyên mã phiên tạo trước lúc đăng nhập để tiết kiệm một thao tác ghi                 | Giữ nguyên mã phiên cũ làm mở cửa cho lỗ hổng cố định phiên (session fixation) khi trình duyệt từng bị gán sẵn mã phiên.                |
| Token có chữ ký | Đọc trực tiếp `header.alg` từ token gửi lên rồi dùng chính giá trị đó chọn hàm xác minh   | Máy chủ có thể chấp nhận thuật toán `none` hoặc nhầm lẫn dùng khoá công khai làm bí mật HMAC.                                           |
| Token có chữ ký | Đặt thông tin nhạy cảm vào payload JWT vì nghĩ chuỗi Base64URL đã được bảo mật            | Base64URL chỉ là mã hoá hiển thị; ai giữ token đều giải mã đọc được nguyên văn toàn bộ payload mà không cần khoá.                       |
| OAuth / OIDC    | Kiểm tra `redirect_uri` bằng `startsWith` hoặc biểu thức chính quy lỏng                   | Đường dẫn ghép thêm tên miền phụ giả mạo hoặc tham số chuyển hướng mở vẫn khớp điều kiện và làm rò mã uỷ quyền.                         |
| OAuth / OIDC    | Tự động liên kết tài khoản theo email từ nhà cung cấp mà bỏ qua kiểm tra `email_verified` | Tài khoản mang email chưa xác minh ở nhà cung cấp bên thứ ba có thể liên kết nhầm vào tài khoản nội bộ đang tồn tại.                    |
| MFA / 2FA       | Cấp phiên đầy đủ ngay sau mật khẩu rồi chỉ chuyển hướng giao diện sang màn hình nhập OTP  | Chuyển hướng trên trình duyệt không chặn được yêu cầu HTTP gọi thẳng vào các tuyến đường tài nguyên chính.                              |
| MFA / 2FA       | So sánh mã OTP hay `state` bằng toán tử `===` và không đánh dấu mã đã dùng                | So sánh chuỗi thường có thể làm lộ sai khác theo thời gian phản hồi, còn không đánh dấu đã dùng cho phép nộp lại cùng một mã nhiều lần. |
| Tranh chấp      | Chèn `setTimeout` hoặc độ trễ giả tạo giữa các bước xử lý để giảm khả năng đụng độ        | Độ trễ không tạo khoá bảo vệ tài nguyên; hai yêu cầu vẫn có thể cùng rơi vào cửa sổ TOCTOU đồng thời làm chậm hệ thống.                 |
| Tranh chấp      | Dùng `Set` hoặc biến khoá trong bộ nhớ RAM của tiến trình ứng dụng khi chạy nhiều bản sao | Mỗi tiến trình giữ một vùng nhớ riêng nên khoá trong RAM không đồng bộ được giữa hai máy chủ cùng truy cập một cơ sở dữ liệu.           |

---

## 8. Bảng kiểm rà soát nhanh khi review PR

Khi tự kiểm tra mã nguồn hoặc review PR có thay đổi liên quan tới đăng nhập, phiên, token, OAuth/OIDC, MFA hoặc giao dịch dùng chung, bạn có thể rà nhanh theo năm nhóm sau.

### Quản lý phiên

- [ ] Mã phiên sinh bằng `crypto.randomBytes` tối thiểu 32 byte và lưu dạng băm trong kho phiên phía máy chủ.
- [ ] Máy chủ xoay mã phiên và huỷ mã phiên cũ mỗi khi người dùng đăng nhập hoặc thay đổi mức quyền.
- [ ] Cookie phiên có đủ `HttpOnly`, `Secure`, `SameSite=Lax` (hoặc `Strict`), `Path=/` và `Max-Age`.
- [ ] Phiên kiểm tra cả hạn rảnh lẫn hạn tuyệt đối ở máy chủ; đăng xuất và đổi mật khẩu thu hồi bản ghi phiên ngay lập tức.

### Token có chữ ký (JWT)

- [ ] Máy chủ ghim cứng danh sách thuật toán cho phép, từ chối `none` và không dựa vào `header.alg` để chọn loại khoá.
- [ ] Khoá ký đủ độ dài tối thiểu, nạp từ biến môi trường và không xuất hiện trong mã nguồn hay log.
- [ ] Chữ ký được xác minh bằng so sánh hằng thời gian trước khi tin bất kỳ trường nào trong payload.
- [ ] Kiểm tra đủ `iss`, `aud`, `exp`, `sub` và payload không chứa mật khẩu, bí mật hay dữ liệu nhạy cảm.

### Uỷ quyền bên thứ ba (OAuth 2.0 / OIDC)

- [ ] `redirect_uri` khớp chính xác từng ký tự với danh sách trắng cố định ở máy chủ.
- [ ] Mỗi lượt uỷ quyền sinh `state`, `nonce` và PKCE (`S256`) mới gắn với phiên hiện tại và tiêu thụ đúng một lần.
- [ ] Mã uỷ quyền (`code`) có thời hạn ngắn, chỉ dùng một lần và được đổi qua kênh máy chủ với máy chủ.
- [ ] Xác minh đầy đủ ID Token và bắt buộc `email_verified === true` trước khi liên kết tài khoản theo email; ưu tiên cặp `(iss, sub)`.

### Xác thực đa yếu tố (MFA/2FA)

- [ ] Phiên tách bạch rõ hai trạng thái `pending_mfa` và `authenticated` ở máy chủ.
- [ ] Lớp guard bắt buộc `authenticated` áp dụng thống nhất cho mọi tuyến đường tài nguyên chính và các luồng phụ nhạy cảm.
- [ ] Thử thách OTP gắn chặt với `sessionId` và `userId` từ phiên máy chủ, có giới hạn số lần thử sai.
- [ ] Mã OTP được so sánh hằng thời gian, đánh dấu đã dùng nguyên tử và xoay mã phiên ngay khi nâng cấp trạng thái.

### Điều kiện tranh chấp (Race Condition)

- [ ] Thao tác đọc và cập nhật trạng thái dùng chung không tách rời ngoài giao dịch mà chạy trong giao dịch nguyên tử ở cơ sở dữ liệu.
- [ ] Câu lệnh cập nhật gộp điều kiện nghiệp vụ vào mệnh đề `WHERE` và xác minh số dòng thay đổi đúng bằng một.
- [ ] Thao tác có tác dụng phụ bắt buộc `Idempotency-Key` kết hợp ràng buộc `UNIQUE` tại cơ sở dữ liệu và trả kết quả bất biến khi gọi lại.
- [ ] Không dùng độ trễ nhân tạo hoặc khoá cục bộ trong bộ nhớ RAM làm hàng rào bảo vệ chính cho tài nguyên dùng chung.

---

## 9. Tóm tắt

Năm nhóm biện pháp phòng tránh trong Chương 2 gặp nhau ở một tư duy chung: máy chủ là nơi duy nhất nắm giữ sự thật về phiên, chữ ký token, giao dịch uỷ quyền, trạng thái yếu tố thứ hai và tính nguyên tử của dữ liệu. Khi bạn thiết kế đúng ngay từ ranh giới máy chủ và tầng cơ sở dữ liệu, phần lớn lỗi xác thực và tranh chấp sẽ bị chặn từ gốc.

Khi bước vào phần thực hành lab, làm bài thi cuối chương hoặc review mã nguồn hằng ngày, bạn có thể đối chiếu trực tiếp năm đoạn mã mẫu cùng bảng kiểm ở mục 8 để kiểm chứng từng điểm thiết kế quan trọng.
