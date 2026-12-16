/** Quy ước chữ hiển thị và kiểm tra chất lượng UX theo CONVENTIONS.md §7 (UXP-050). */

export type UserRole = 'student' | 'staff';

export const ROLE_LABELS: Readonly<Record<UserRole, string>> = {
  student: 'Người học',
  staff: 'Giảng viên',
};

export function formatRoleLabel(role: UserRole): string {
  return ROLE_LABELS[role];
}

/** Ghép thông báo lỗi theo quy ước ba phần (§7.3): chuyện gì xảy ra, vì sao, làm gì tiếp. */
export function formatThreePartError(what: string, why?: string, nextStep?: string): string {
  return [what, why, nextStep]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(' ');
}

export const UI_LABELS = {
  skipToContent: 'Bỏ qua điều hướng',
  primaryNav: 'Điều hướng chính',
  breadcrumbNav: 'Đường dẫn vị trí',
  homeStats: 'Thống kê tiến độ cá nhân',
  labStats: 'Chỉ số thực hiện lab',
  logout: 'Đăng xuất',
  profileFallback: 'Hồ sơ',
  profileAriaFallback: 'Hồ sơ cá nhân',
  resumeLab: 'Làm tiếp lab này',
  openLabCta: 'Mở lab này',
  viewLabsList: 'Xem danh sách lab',
  backToHome: 'Về trang chủ',
  openLab: 'Mở lab',
  openingLab: 'Đang mở lab…',
  openLabNewTab: 'Mở lab trong tab mới',
  submitFlag: 'Nộp flag',
  checkingFlag: 'Đang kiểm tra flag…',
  saveNote: 'Lưu ghi chú',
  savingNote: 'Đang lưu ghi chú…',
  saveDisplayName: 'Lưu tên hiển thị',
  savingDisplayName: 'Đang lưu tên hiển thị…',
  deleteAccount: 'Xoá tài khoản',
  confirmDeleteAccount: 'Xoá tài khoản vĩnh viễn',
  deletingAccount: 'Đang xoá tài khoản…',
  keepAccount: 'Không xoá',
  signInGoogle: 'Đăng nhập bằng Google',
  signInFacebook: 'Đăng nhập bằng Facebook',
  openingAuth: 'Đang mở cửa sổ đăng nhập…',
  activateInvite: 'Gắn mã mời và vào học',
  signInWithInvite: 'Đăng nhập bằng mã mời',
  checkingInvite: 'Đang kiểm tra mã mời…',
  chooseAnotherSignIn: 'Chọn cách đăng nhập khác',
  reloadOverview: 'Tải lại tổng quan',
  reloadLabs: 'Tải lại danh sách lab',
  reloadHints: 'Tải lại gợi ý',
  reloadStaffData: 'Tải lại dữ liệu',
  capstoneLabel: 'Bài thi cuối chương',
} as const;

export const UI_MESSAGES = {
  offlineNotice: 'Mất kết nối mạng. Dữ liệu bạn đang nhập vẫn được giữ lại.',
  loadingOverview: 'Đang tải tổng quan học tập…',
  loadingLabs: 'Đang tải danh sách lab…',
  loadingLabDetail: 'Đang tải chi tiết lab…',
  loadingHints: 'Đang tải thang gợi ý…',
  loadingAuthMethods: 'Đang kiểm tra phương thức đăng nhập…',
  loadingStaffData: 'Đang tải dữ liệu người đứng lớp…',
  loadingSubmissions: 'Đang tải các lần nộp gần đây…',
  loadingEvents: 'Đang tải hoạt động gần đây…',
  errorOverviewFallback: formatThreePartError(
    'Không tải được tổng quan học tập.',
    'Kết nối tới máy chủ tạm thời gián đoạn.',
    'Hãy tải lại tổng quan sau vài giây.',
  ),
  errorLabsFallback: formatThreePartError(
    'Không tải được danh sách lab.',
    'Kết nối tới máy chủ tạm thời gián đoạn.',
    'Hãy tải lại danh sách sau vài giây.',
  ),
  errorLabNotFound: formatThreePartError(
    'Không tìm thấy lab này hoặc lab đang tạm ẩn để bảo trì.',
    'Nội dung chỉ mở khi bộ kiểm tự động đạt yêu cầu.',
    'Quay lại danh sách để chọn lab khác.',
  ),
  errorNetwork: formatThreePartError(
    'Không kết nối được tới máy chủ.',
    'Đường truyền mạng đang gián đoạn.',
    'Kiểm tra kết nối rồi thử lại.',
  ),
  errorGenericFallback: formatThreePartError(
    'Không hoàn thành được yêu cầu.',
    'Máy chủ chưa xử lý kịp lúc này.',
    'Hãy thử lại sau vài giây.',
  ),
  emptyLabsTitle: 'Chưa có lab nào đang mở',
  emptyLabsDescription:
    'Lớp hiện chưa mở lab thực hành mới hoặc hệ thống đang tạm ẩn để kiểm tra. Hãy hỏi giảng viên hoặc quay lại sau.',
  emptyChaptersDescription:
    'Chưa có chương nào được mở. Tiến độ từng chương sẽ hiện tại đây ngay khi lớp mở lab mới.',
  emptyAuthUnavailable:
    'Đăng nhập tạm thời chưa khả dụng do chưa bật phương thức xác thực. Hãy báo cho giảng viên để kiểm tra cấu hình.',
  flagEmptyError: formatThreePartError(
    'Chưa có flag để kiểm tra.',
    'Ô nhập đang trống.',
    'Hãy dán chuỗi FLAG{…} bạn tìm được trong lab rồi nộp lại.',
  ),
  flagCorrect: 'Flag chính xác. Bạn đã giải xong lab này và mở khoá lời giải (L4).',
  flagIncorrect: formatThreePartError(
    'Flag chưa khớp với lab này.',
    'Chuỗi vừa nộp có thể sai ký tự hoặc thuộc phiên khác.',
    'Kiểm tra lại chuỗi lấy được trong môi trường lab rồi thử lại.',
  ),
  notePurposeHint:
    'Ghi chú không phải thủ tục; viết lại những gì đã thử thường giúp bạn tự thấy chỗ hổng trong suy luận. Bản nháp tự lưu trên trình duyệt.',
} as const;

export interface CopyViolation {
  rule: '§7.3-no-exclamation' | '§7.7-forbidden-term';
  match: string;
  suggestion: string;
}

function unicodeWordRegex(phrase: string): RegExp {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu');
}

const FORBIDDEN_TERM_RULES: ReadonlyArray<{ pattern: RegExp; label: string; suggestion: string }> =
  [
    { pattern: unicodeWordRegex('học viên'), label: 'học viên', suggestion: 'người học' },
    { pattern: unicodeWordRegex('sinh viên'), label: 'sinh viên', suggestion: 'người học' },
    { pattern: unicodeWordRegex('admin'), label: 'admin', suggestion: 'giảng viên' },
    {
      pattern: unicodeWordRegex('quản trị viên'),
      label: 'quản trị viên',
      suggestion: 'giảng viên',
    },
    {
      pattern: unicodeWordRegex('người quản trị'),
      label: 'người quản trị',
      suggestion: 'giảng viên',
    },
    { pattern: unicodeWordRegex('bài lab'), label: 'bài lab', suggestion: 'lab' },
    {
      pattern: unicodeWordRegex('phòng lab'),
      label: 'phòng lab',
      suggestion: 'nền tảng thực hành / lab',
    },
    { pattern: unicodeWordRegex('challenge'), label: 'challenge', suggestion: 'lab' },
    { pattern: unicodeWordRegex('đáp án'), label: 'đáp án', suggestion: 'flag hoặc lời giải' },
  ];

const GENERIC_BUTTON_SET = new Set([
  'ok',
  'gửi',
  'xác nhận',
  'tiếp tục',
  'bấm vào đây',
  'nộp',
  'huỷ',
  'hủy',
]);

/** Kiểm tra chuỗi hiển thị UI có vi phạm dấu chấm than (§7.3) hoặc thuật ngữ cấm (§7.7) không. */
export function findCopyViolations(text: string): CopyViolation[] {
  const violations: CopyViolation[] = [];
  if (text.includes('!')) {
    violations.push({
      rule: '§7.3-no-exclamation',
      match: '!',
      suggestion: 'Dùng dấu chấm để giữ giọng điềm tĩnh, trung tính.',
    });
  }
  for (const rule of FORBIDDEN_TERM_RULES) {
    rule.pattern.lastIndex = 0;
    if (rule.pattern.test(text)) {
      violations.push({
        rule: '§7.7-forbidden-term',
        match: rule.label,
        suggestion: rule.suggestion,
      });
    }
  }
  return violations;
}

/** Kiểm tra nhãn nút có rơi vào nhóm nhãn chung chung bị cấm theo §7.4 hay không. */
export function isGenericButtonLabel(label: string): boolean {
  return GENERIC_BUTTON_SET.has(label.trim().toLowerCase());
}
