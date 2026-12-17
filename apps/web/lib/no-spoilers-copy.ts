export interface NoSpoilersCopy {
  readonly title: string;
  readonly body: string;
}

/**
 * UXP-008: Giải thích ngắn gọn, thực tế, không giảng đạo về việc không mở sẵn lời giải.
 * Dùng thuật ngữ chuẩn §7.7 (lab, flag, gợi ý, lời giải, người học, giảng viên) và xưng "bạn".
 */
export const NO_SPOILERS_COPY: NoSpoilersCopy = {
  title: 'Vì sao không có lời giải sẵn',
  body: 'Try2AT không mở sẵn lời giải trước khi hoàn thành lab vì đọc trước cách làm chỉ cho biết kết quả, không giúp người học rèn cách đọc ứng dụng và kiểm chứng giả thuyết. Khi bế tắc, bạn có bốn mức gợi ý L0–L3 hoặc trao đổi hướng suy luận với giảng viên; lời giải L4 mở ngay khi bạn nộp đúng flag hoặc sau bảy ngày.',
};

export function formatNoSpoilersText(copy: NoSpoilersCopy = NO_SPOILERS_COPY): string {
  return `${copy.title}\n${copy.body}`;
}
