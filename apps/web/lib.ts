export const BRAND = 'Try2AT';
export const TAGLINE = 'Thử tấn công. Hiểu để phòng thủ.';
export const DESCRIPTION = 'Phòng lab bảo mật web tự host cho nhóm nhỏ: ứng dụng có lỗ hổng thật, flag riêng cho từng người, thang gợi ý theo tiến độ. Chỉ nhận lời mời.';

export const DIFFICULTY: Record<'easy' | 'medium' | 'hard', string> = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' };
export const REPORT_STATUS: Record<'new' | 'accepted' | 'fixed' | 'rejected', string> = { new: 'Mới gửi', accepted: 'Đã ghi nhận', fixed: 'Đã sửa', rejected: 'Không áp dụng' };
export const fmtDate = (ts: number) => new Date(ts).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
export const fmtDateTime = (ts: number) => new Date(ts).toLocaleString('vi-VN');
