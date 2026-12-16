export interface OnboardingStep {
  readonly order: 1 | 2 | 3 | 4;
  readonly id: 'select-lab' | 'open-environment' | 'find-flag' | 'submit-and-review';
  readonly title: string;
  readonly summary: string;
}

export interface PlatformBoundary {
  readonly title: string;
  readonly portalRole: string;
  readonly labRole: string;
  readonly outOfScope: readonly string[];
}

export interface PlatformHowItWorksCopy {
  readonly title: string;
  readonly readingTime: string;
  readonly lead: string;
  readonly flowSummary: string;
  readonly steps: readonly [OnboardingStep, OnboardingStep, OnboardingStep, OnboardingStep];
  readonly boundary: PlatformBoundary;
}

/** UXP-006: Nội dung giải thích cách nền tảng hoạt động, đọc gọn trong một phút trên một màn hình. */
export const PLATFORM_HOW_IT_WORKS: PlatformHowItWorksCopy = {
  title: 'Nền tảng hoạt động thế nào',
  readingTime: '1 phút',
  lead: 'Try2AT giúp bạn rèn bảo mật web trên ứng dụng thật có lỗ hổng gài sẵn qua bốn bước.',
  flowSummary: 'Chọn lab → Mở môi trường riêng → Tìm flag của riêng bạn → Nộp flag và đọc lời giải',
  steps: [
    {
      order: 1,
      id: 'select-lab',
      title: 'Chọn lab',
      summary: 'Đọc bối cảnh và mục tiêu của lab theo chương tại portal.',
    },
    {
      order: 2,
      id: 'open-environment',
      title: 'Mở môi trường riêng',
      summary: 'Mở ứng dụng đích ở tab riêng cùng dữ liệu tách biệt cho bạn.',
    },
    {
      order: 3,
      id: 'find-flag',
      title: 'Tìm flag của riêng bạn',
      summary:
        'Quan sát và khai thác lỗ hổng để lấy flag gắn với tài khoản của bạn. Khi bế tắc, dùng thang gợi ý bốn mức; bài thi cuối chương không mở gợi ý nội dung.',
    },
    {
      order: 4,
      id: 'submit-and-review',
      title: 'Nộp flag và đọc lời giải',
      summary: 'Dán flag vào portal để ghi nhận tiến độ và mở lời giải sau khi hoàn thành.',
    },
  ],
  boundary: {
    title: 'Ranh giới portal và lab',
    portalRole: 'Portal quản lý tài khoản, tiến độ, gợi ý và nhận flag.',
    labRole: 'Lab chạy trên miền riêng và là phạm vi duy nhất bạn kiểm thử lỗ hổng.',
    outOfScope: [
      'Không tấn công portal, không quét hạ tầng và không can thiệp dữ liệu của người học khác.',
      'Không nộp flag mượn; flag suy riêng theo tài khoản và trường hợp mượn sẽ chuyển tới giảng viên xem xét.',
      'Nếu gặp lỗi ở portal, hãy báo cho giảng viên.',
    ],
  },
};

export function formatPlatformHowItWorksText(
  copy: PlatformHowItWorksCopy = PLATFORM_HOW_IT_WORKS,
): string {
  return [
    copy.title,
    copy.readingTime,
    copy.lead,
    copy.flowSummary,
    ...copy.steps.flatMap((step) => [step.title, step.summary]),
    copy.boundary.title,
    copy.boundary.portalRole,
    copy.boundary.labRole,
    ...copy.boundary.outOfScope,
  ].join('\n');
}
