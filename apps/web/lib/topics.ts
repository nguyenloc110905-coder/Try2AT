import type { LabSummary } from './types';

export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  beginner: 'Cơ bản',
  intermediate: 'Trung cấp',
  advanced: 'Nâng cao',
};

export interface RoadmapLabItem {
  id: string;
  title: string;
  difficulty: Difficulty;
  summary: string;
}

export interface SecurityTopic {
  slug: string;
  titleVi: string;
  titleEn: string;
  summary: string;
  roadmapLabs: RoadmapLabItem[];
}

export interface TopicLabEntry {
  id: string;
  title: string;
  difficulty: Difficulty;
  summary: string;
  live: boolean;
  solved: boolean;
  started: boolean;
  tags: string[];
}

export interface TopicSection {
  slug: string;
  titleVi: string;
  titleEn: string;
  summary: string;
  labs: TopicLabEntry[];
  liveCount: number;
  solvedCount: number;
}

const LAB_TOPIC_MAP: Record<string, { topic: string; difficulty: Difficulty; summary?: string }> = {
  'ch01-orders-idor': {
    topic: 'access-control',
    difficulty: 'beginner',
    summary: 'Ứng dụng cho phép đọc đơn hàng qua mã số trực tiếp mà không kiểm tra chủ sở hữu.',
  },
  'ch01-profile-mass-assign': {
    topic: 'access-control',
    difficulty: 'beginner',
    summary: 'Cập nhật hồ sơ cho phép ghi đè trường nhạy cảm khi không lọc danh sách trắng.',
  },
  'ch01-admin-access': {
    topic: 'access-control',
    difficulty: 'intermediate',
    summary: 'Chức năng quản trị chỉ ẩn trên giao diện nhưng thiếu kiểm tra quyền ở máy chủ.',
  },
  'ch01-checkout-workflow': {
    topic: 'business-logic',
    difficulty: 'intermediate',
    summary: 'Luồng thanh toán nhiều bước không xác minh trạng thái hợp lệ trước khi hoàn tất.',
  },
};

export const SECURITY_TOPICS: SecurityTopic[] = [
  {
    slug: 'access-control',
    titleVi: 'Kiểm soát truy cập',
    titleEn: 'Access control',
    summary:
      'Phân quyền ngang, phân quyền dọc, tham chiếu đối tượng trực tiếp (IDOR) và gán thuộc tính hàng loạt.',
    roadmapLabs: [
      {
        id: 'ch01-orders-idor',
        title: 'Đơn hàng của người khác (IDOR)',
        difficulty: 'beginner',
        summary: 'Truy cập đơn hàng của tài khoản khác thông qua mã định danh trực tiếp.',
      },
      {
        id: 'ch01-profile-mass-assign',
        title: 'Tự nâng quyền khi cập nhật hồ sơ (Mass Assignment)',
        difficulty: 'beginner',
        summary: 'Gửi thêm trường quyền hạn trong yêu cầu cập nhật hồ sơ cá nhân.',
      },
      {
        id: 'ch01-admin-access',
        title: 'Truy cập khu quản trị không qua điều hướng',
        difficulty: 'intermediate',
        summary: 'Phát hiện và kiểm chứng điểm cuối quản trị thiếu kiểm tra phân quyền dọc.',
      },
    ],
  },
  {
    slug: 'business-logic',
    titleVi: 'Lỗi logic nghiệp vụ',
    titleEn: 'Business logic',
    summary:
      'Bỏ bước trong quy trình nhiều giai đoạn, thao túng giá trị và vi phạm máy trạng thái.',
    roadmapLabs: [
      {
        id: 'ch01-checkout-workflow',
        title: 'Hoàn tất đơn hàng bỏ qua bước thanh toán',
        difficulty: 'intermediate',
        summary: 'Khai thác lỗ hổng thiếu kiểm tra chuyển trạng thái hợp lệ ở máy chủ.',
      },
    ],
  },
  {
    slug: 'sql-injection',
    titleVi: 'Tiêm SQL',
    titleEn: 'SQL injection',
    summary:
      'Chèn đầu vào không tin cậy vào truy vấn quan hệ làm biến đổi điều kiện lọc hoặc trích xuất dữ liệu.',
    roadmapLabs: [
      {
        id: 'ch03-sqli-where',
        title: 'Tiêm SQL trong mệnh đề WHERE lộ dữ liệu ẩn',
        difficulty: 'beginner',
        summary: 'Bộ lọc danh mục nối thẳng chuỗi đầu vào vào câu lệnh SELECT.',
      },
      {
        id: 'ch03-sqli-union',
        title: 'Trích xuất dữ liệu bảng khác qua UNION',
        difficulty: 'intermediate',
        summary: 'Xác định số cột và đọc dữ liệu nhạy cảm từ bảng khác trong cơ sở dữ liệu.',
      },
    ],
  },
  {
    slug: 'xss',
    titleVi: 'Kịch bản chéo trang (XSS)',
    titleEn: 'Cross-site scripting',
    summary: 'Thực thi JavaScript trong ngữ cảnh origin của trang đích: phản xạ, lưu trữ và DOM.',
    roadmapLabs: [
      {
        id: 'ch04-xss-reflected',
        title: 'XSS phản xạ trong kết quả tìm kiếm',
        difficulty: 'beginner',
        summary: 'Từ khoá tìm kiếm được đưa thẳng vào HTML mà không thoát ký tự theo ngữ cảnh.',
      },
      {
        id: 'ch04-xss-stored',
        title: 'XSS lưu trữ trong mục bình luận',
        difficulty: 'intermediate',
        summary: 'Nội dung do người dùng gửi được lưu và hiển thị lại cho các phiên truy cập sau.',
      },
      {
        id: 'ch04-xss-dom',
        title: 'XSS trong DOM từ tham số URL',
        difficulty: 'intermediate',
        summary: 'Mã phía trình duyệt gán dữ liệu không tin cậy vào sink HTML nguy hiểm.',
      },
    ],
  },
  {
    slug: 'csrf',
    titleVi: 'Giả mạo yêu cầu chéo trang',
    titleEn: 'CSRF',
    summary: 'Lợi dụng trình duyệt tự đính kèm cookie phiên để kích hoạt hành động ngoài ý muốn.',
    roadmapLabs: [
      {
        id: 'ch04-csrf-email',
        title: 'Đổi thông tin tài khoản khi thiếu token chống CSRF',
        difficulty: 'beginner',
        summary:
          'Điểm cuối thay đổi trạng thái chỉ dựa vào cookie mà không kiểm tra nguồn yêu cầu.',
      },
    ],
  },
  {
    slug: 'authentication',
    titleVi: 'Xác thực & Quản lý phiên',
    titleEn: 'Authentication',
    summary: 'Vòng đời phiên, cố định phiên, bảo vệ đăng nhập và bỏ qua xác thực đa yếu tố (MFA).',
    roadmapLabs: [
      {
        id: 'ch02-session-fixation',
        title: 'Cố định phiên không xoay mã khi đăng nhập',
        difficulty: 'beginner',
        summary: 'Mã phiên giữ nguyên trước và sau khi xác thực thành công.',
      },
      {
        id: 'ch02-mfa-bypass',
        title: 'Bỏ qua bước xác thực yếu tố thứ hai (2FA)',
        difficulty: 'intermediate',
        summary: 'Phiên đầy đủ được cấp sớm trước khi hoàn tất xác minh mã OTP.',
      },
    ],
  },
  {
    slug: 'jwt',
    titleVi: 'Token có chữ ký (JWT)',
    titleEn: 'JWT',
    summary: 'Cấu trúc Header · Payload · Signature và các lỗi cấu hình xác minh chữ ký phổ biến.',
    roadmapLabs: [
      {
        id: 'ch02-jwt-alg-none',
        title: 'Bỏ qua kiểm tra chữ ký JWT',
        difficulty: 'beginner',
        summary: 'Máy chủ đọc payload mà không ghim thuật toán xác minh chữ ký.',
      },
      {
        id: 'ch02-jwt-weak-secret',
        title: 'JWT dùng khoá bí mật yếu',
        difficulty: 'intermediate',
        summary: 'Ký lại token sau khi tìm ra khoá bí mật ngắn, dễ đoán.',
      },
    ],
  },
  {
    slug: 'oauth',
    titleVi: 'Uỷ quyền OAuth 2.0 / OIDC',
    titleEn: 'OAuth authentication',
    summary:
      'Luồng Authorization Code, kiểm tra redirect_uri, tham số state và liên kết tài khoản.',
    roadmapLabs: [
      {
        id: 'ch02-oauth-state',
        title: 'Thiếu kiểm tra tham số state trong luồng OAuth',
        difficulty: 'intermediate',
        summary: 'Liên kết nhầm tài khoản bên thứ ba vào phiên của nạn nhân.',
      },
    ],
  },
  {
    slug: 'race-conditions',
    titleVi: 'Điều kiện tranh chấp',
    titleEn: 'Race conditions',
    summary: 'Lỗi TOCTOU khi nhiều yêu cầu đến song song vượt qua giới hạn dùng mã hoặc số dư.',
    roadmapLabs: [
      {
        id: 'ch02-race-coupon',
        title: 'Áp dụng nhiều lần một mã giảm giá dùng một lần',
        difficulty: 'intermediate',
        summary: 'Gửi đồng thời các yêu cầu vượt qua bước kiểm tra trạng thái mã.',
      },
    ],
  },
  {
    slug: 'ssrf',
    titleVi: 'Yêu cầu phía máy chủ (SSRF)',
    titleEn: 'SSRF',
    summary: 'Điều khiển máy chủ gửi yêu cầu tới dịch vụ nội bộ trong mạng riêng.',
    roadmapLabs: [
      {
        id: 'ch03-ssrf-internal',
        title: 'Đọc dịch vụ nội bộ qua tính năng kiểm tra tồn kho',
        difficulty: 'intermediate',
        summary:
          'Máy chủ gửi HTTP request tới URL do người dùng truyền vào không có danh sách trắng.',
      },
    ],
  },
  {
    slug: 'ssti',
    titleVi: 'Tiêm template phía máy chủ',
    titleEn: 'SSTI',
    summary: 'Đầu vào người dùng bị biên dịch trực tiếp thành biểu thức trong template engine.',
    roadmapLabs: [
      {
        id: 'ch03-ssti-basic',
        title: 'Thực thi biểu thức trong template thông báo',
        difficulty: 'intermediate',
        summary: 'Ghép chuỗi đầu vào trực tiếp vào chuỗi mẫu trước khi kết xuất.',
      },
    ],
  },
  {
    slug: 'os-command-injection',
    titleVi: 'Tiêm lệnh hệ thống',
    titleEn: 'OS command injection',
    summary: 'Ghép đầu vào vào chuỗi lệnh gọi qua shell cho phép chạy thêm lệnh hệ điều hành.',
    roadmapLabs: [
      {
        id: 'ch03-cmdi-basic',
        title: 'Tiêm lệnh hệ thống trong công cụ kiểm tra kết nối',
        difficulty: 'beginner',
        summary: 'Đầu vào được nối thẳng vào lệnh shell mà không tách mảng đối số.',
      },
    ],
  },
  {
    slug: 'path-traversal',
    titleVi: 'Vượt đường dẫn tệp',
    titleEn: 'Path traversal',
    summary:
      'Đọc tệp ngoài thư mục gốc cho phép khi thiếu chuẩn hoá và kiểm tra ranh giới đường dẫn.',
    roadmapLabs: [
      {
        id: 'ch05-path-traversal',
        title: 'Đọc tệp hệ thống qua tham số tải ảnh sản phẩm',
        difficulty: 'beginner',
        summary: 'Đường dẫn tệp không được chuẩn hoá với realpath và tiền tố thư mục gốc.',
      },
    ],
  },
  {
    slug: 'file-upload',
    titleVi: 'Lỗ hổng tải tệp lên',
    titleEn: 'File upload',
    summary:
      'Kiểm tra lỏng lẻo định dạng, nội dung thực tế hoặc vị trí lưu tệp người dùng tải lên.',
    roadmapLabs: [
      {
        id: 'ch05-upload-polyglot',
        title: 'Vượt qua kiểm tra Content-Type khi tải tệp',
        difficulty: 'intermediate',
        summary: 'Máy chủ chỉ kiểm tra header Content-Type do trình duyệt gửi lên.',
      },
    ],
  },
  {
    slug: 'cors',
    titleVi: 'Chia sẻ tài nguyên khác nguồn',
    titleEn: 'CORS',
    summary: 'Phản xạ mù quáng header Origin kèm Allow-Credentials hoặc tin cậy Origin null.',
    roadmapLabs: [
      {
        id: 'ch04-cors-reflect',
        title: 'Cấu hình CORS phản xạ mọi nguồn gốc kèm cookie',
        difficulty: 'intermediate',
        summary: 'Đọc dữ liệu API nhạy cảm từ một trang web khác origin.',
      },
    ],
  },
  {
    slug: 'prototype-pollution',
    titleVi: 'Ô nhiễm nguyên mẫu',
    titleEn: 'Prototype pollution',
    summary: 'Ghi thuộc tính lên Object.prototype qua các hàm gộp sâu không chặn khoá nguy hiểm.',
    roadmapLabs: [
      {
        id: 'ch04-proto-pollution',
        title: 'Ô nhiễm nguyên mẫu phía trình duyệt qua tham số truy vấn',
        difficulty: 'advanced',
        summary: 'Kết hợp nguồn ô nhiễm URL với gadget có sẵn trên trang.',
      },
    ],
  },
  {
    slug: 'web-cache',
    titleVi: 'Bộ nhớ đệm web',
    titleEn: 'Web cache',
    summary: 'Đầu độc bộ nhớ đệm (Cache Poisoning) và đánh lừa bộ nhớ đệm (Cache Deception).',
    roadmapLabs: [
      {
        id: 'ch04-cache-poison',
        title: 'Đầu độc bộ nhớ đệm qua header không nằm trong cache key',
        difficulty: 'advanced',
        summary: 'Làm thay đổi phản hồi được lưu chung cho người truy cập sau.',
      },
    ],
  },
  {
    slug: 'insecure-deserialization',
    titleVi: 'Giải tuần tự hoá không an toàn',
    titleEn: 'Insecure deserialization',
    summary: 'Tái tạo đối tượng từ dữ liệu tuần tự không tin cậy kích hoạt hành vi ngoài ý muốn.',
    roadmapLabs: [
      {
        id: 'ch03-deser-session',
        title: 'Thay đổi thuộc tính đối tượng phiên được tuần tự hoá',
        difficulty: 'intermediate',
        summary: 'Dữ liệu phiên lưu ở cookie được giải tuần tự trực tiếp mà không ký toàn vẹn.',
      },
    ],
  },
  {
    slug: 'nosql-injection',
    titleVi: 'Tiêm NoSQL',
    titleEn: 'NoSQL injection',
    summary: 'Chèn toán tử truy vấn trong đối tượng JSON khi bỏ qua bước kiểm tra kiểu dữ liệu.',
    roadmapLabs: [
      {
        id: 'ch03-nosql-auth',
        title: 'Vượt qua đăng nhập bằng toán tử truy vấn NoSQL',
        difficulty: 'beginner',
        summary: 'Truyền đối tượng điều kiện thay vì chuỗi vào trường xác thực.',
      },
    ],
  },
  {
    slug: 'graphql-api',
    titleVi: 'GraphQL & Kiểm thử API',
    titleEn: 'GraphQL & API testing',
    summary: 'Phân quyền ở tầng trường/resolver trong GraphQL và lộ dữ liệu thừa trên bề mặt API.',
    roadmapLabs: [
      {
        id: 'ch05-graphql-field-authz',
        title: 'Đọc trường nhạy cảm qua quan hệ lồng nhau trong GraphQL',
        difficulty: 'intermediate',
        summary: 'Resolver con bỏ qua kiểm tra quyền sở hữu khi đi qua đường nối khác.',
      },
    ],
  },
];

export function getTopicForLab(lab: { id: string; tags?: string[] }): {
  topic: SecurityTopic;
  difficulty: Difficulty;
  summary?: string;
} {
  const mapped = LAB_TOPIC_MAP[lab.id];
  if (mapped) {
    const found = SECURITY_TOPICS.find((t) => t.slug === mapped.topic) ?? SECURITY_TOPICS[0]!;
    return { topic: found, difficulty: mapped.difficulty, summary: mapped.summary };
  }
  const tagText = (lab.tags ?? []).join(' ').toLowerCase();
  const byTag = SECURITY_TOPICS.find(
    (t) =>
      tagText.includes(t.slug) ||
      tagText.includes(t.titleEn.toLowerCase()) ||
      (t.slug === 'access-control' && (tagText.includes('idor') || tagText.includes('access'))),
  );
  return { topic: byTag ?? SECURITY_TOPICS[0]!, difficulty: 'beginner' };
}

export function mergeTopicsWithLiveLabs(liveLabs: LabSummary[]): TopicSection[] {
  const liveById = new Map<string, LabSummary>(liveLabs.map((l) => [l.id, l]));
  const usedLiveIds = new Set<string>();

  const sections: TopicSection[] = SECURITY_TOPICS.map((topic) => {
    const entries: TopicLabEntry[] = topic.roadmapLabs.map((item) => {
      const live = liveById.get(item.id);
      if (live) {
        usedLiveIds.add(live.id);
        return {
          id: live.id,
          title: live.title,
          difficulty: item.difficulty,
          summary: item.summary,
          live: true,
          solved: live.solved,
          started: live.started,
          tags: live.tags,
        };
      }
      return {
        id: item.id,
        title: item.title,
        difficulty: item.difficulty,
        summary: item.summary,
        live: false,
        solved: false,
        started: false,
        tags: [],
      };
    });

    return {
      slug: topic.slug,
      titleVi: topic.titleVi,
      titleEn: topic.titleEn,
      summary: topic.summary,
      labs: entries,
      liveCount: entries.filter((e) => e.live).length,
      solvedCount: entries.filter((e) => e.solved).length,
    };
  });

  // Đưa mọi lab đang chạy chưa có trong roadmap vào đúng topic tương ứng.
  for (const live of liveLabs) {
    if (usedLiveIds.has(live.id)) continue;
    const { topic, difficulty, summary } = getTopicForLab(live);
    const sec = sections.find((s) => s.slug === topic.slug) ?? sections[0]!;
    sec.labs.unshift({
      id: live.id,
      title: live.title,
      difficulty,
      summary: summary ?? 'Ứng dụng thực hành có lỗ hổng được gài sẵn để phân tích và khai thác.',
      live: true,
      solved: live.solved,
      started: live.started,
      tags: live.tags,
    });
    sec.liveCount += 1;
    if (live.solved) sec.solvedCount += 1;
  }

  return sections;
}
