export type OnboardingHintLevelCode = 'L0' | 'L1' | 'L2' | 'L3' | 'L4';

export interface OnboardingHintLevelCopy {
  readonly level: OnboardingHintLevelCode;
  readonly title: string;
  readonly summary: string;
  readonly unlockCondition: string;
}

export interface OnboardingCapstoneNoteCopy {
  readonly title: string;
  readonly body: string;
}

export interface OnboardingHintsCopy {
  readonly title: string;
  readonly intro: string;
  readonly neutralTrackingNote: string;
  readonly activityNote: string;
  readonly levels: readonly [
    OnboardingHintLevelCopy,
    OnboardingHintLevelCopy,
    OnboardingHintLevelCopy,
    OnboardingHintLevelCopy,
    OnboardingHintLevelCopy,
  ];
  readonly capstoneNote: OnboardingCapstoneNoteCopy;
}

/**
 * UXP-007: Nội dung giải thích cơ chế gợi ý trước khi người học mở gợi ý lần đầu.
 * Khớp điều kiện mở khoá thực tế trong docs/HINTS-SYSTEM.md và quy ước ngôn ngữ trung tính §7.7.
 */
export const ONBOARDING_HINTS_COPY: OnboardingHintsCopy = {
  title: 'Cơ chế gợi ý năm mức',
  intro:
    'Mỗi lab chuyên đề có năm mức gợi ý từ L0 đến L4, mở dần theo tiến độ thực tế và hiển thị rõ điều kiện còn thiếu.',
  neutralTrackingNote:
    'Mở gợi ý khi bế tắc là việc bình thường. Lượt mở được ghi lại để giảng viên biết phần nào người học hay vướng.',
  activityNote:
    'Thời gian hoạt động chỉ tính khi bạn thao tác; khoảng nghỉ quá năm phút không cộng dồn.',
  levels: [
    {
      level: 'L0',
      title: 'Nguyên lý',
      unlockCondition: 'Luôn mở',
      summary: 'Giải thích lớp lỗ hổng nói chung, không nhắc tới lab hiện tại.',
    },
    {
      level: 'L1',
      title: 'Vùng cần nhìn',
      unlockCondition: 'Luôn mở',
      summary: 'Chỉ ra khu vực chức năng đáng quan sát, chưa gọi tên lỗ hổng.',
    },
    {
      level: 'L2',
      title: 'Câu hỏi dẫn',
      unlockCondition: '30 phút hoạt động hoặc năm lần nộp sai',
      summary: 'Đặt một câu hỏi giúp bạn tự kiểm chứng giả thuyết ở máy chủ.',
    },
    {
      level: 'L3',
      title: 'Kỹ thuật và tài liệu',
      unlockCondition: 'Sau L2 và ghi chú ít nhất ba dòng về những gì đã thử',
      summary: 'Nêu tên kỹ thuật và tài liệu tham khảo, không kèm chuỗi khai thác.',
    },
    {
      level: 'L4',
      title: 'Lời giải',
      unlockCondition: 'Sau khi giải xong hoặc sau bảy ngày từ lần mở đầu',
      summary: 'Trình bày đầy đủ suy luận, cách khai thác và cách vá đúng.',
    },
  ],
  capstoneNote: {
    title: 'Bài thi cuối chương',
    body: 'Bài thi cuối chương không có gợi ý nội dung, chỉ hiển thị số bước bạn đã đạt để tự đối chiếu hướng đi.',
  },
};

export function formatOnboardingHintsText(
  copy: OnboardingHintsCopy = ONBOARDING_HINTS_COPY,
): string {
  return [
    copy.title,
    copy.intro,
    copy.neutralTrackingNote,
    copy.activityNote,
    ...copy.levels.flatMap((item) => [item.level, item.title, item.unlockCondition, item.summary]),
    copy.capstoneNote.title,
    copy.capstoneNote.body,
  ].join('\n');
}
