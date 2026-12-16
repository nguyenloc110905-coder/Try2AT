/** PAG-061 / PAG-062: Nội dung giải thích cơ chế gợi ý và lý do không có đáp án sẵn trên màn hình chào. */

export interface WelcomeHintStep {
  level: 'L0' | 'L1' | 'L2' | 'L3' | 'L4';
  title: string;
  unlock: string;
  summary: string;
}

export const WELCOME_HINT_INTRO =
  'Mỗi lab chuyên đề có thang gợi ý mở dần theo nỗ lực thật của bạn. Mở gợi ý là việc bình thường khi bế tắc; lượt mở được ghi lại để giảng viên biết chỗ nào lớp hay vướng.';

export const WELCOME_HINT_STEPS: ReadonlyArray<WelcomeHintStep> = [
  {
    level: 'L0',
    title: 'Nguyên lý chung',
    unlock: 'Luôn mở',
    summary: 'Giải thích khái niệm lớp lỗ hổng, không nhắc tới riêng lab hiện tại.',
  },
  {
    level: 'L1',
    title: 'Vùng cần quan sát',
    unlock: 'Luôn mở',
    summary: 'Chỉ ra khu vực chức năng đáng chú ý mà chưa nêu tên lỗ hổng.',
  },
  {
    level: 'L2',
    title: 'Câu hỏi dẫn',
    unlock: '30 phút hoạt động hoặc năm lần nộp sai',
    summary: 'Đặt một câu hỏi giúp bạn tự kiểm chứng giả thuyết ở máy chủ.',
  },
  {
    level: 'L3',
    title: 'Tên kỹ thuật và tài liệu ngoài',
    unlock: 'Sau L2 và viết ghi chú ít nhất ba dòng về những gì đã thử',
    summary: 'Nêu tên kỹ thuật cùng đường dẫn tài liệu tham khảo, không chứa payload.',
  },
  {
    level: 'L4',
    title: 'Writeup đầy đủ',
    unlock: 'Sau khi giải xong hoặc sau bảy ngày',
    summary: 'Phân tích đầy đủ đường đi suy luận, khai thác và cách vá đúng.',
  },
];
