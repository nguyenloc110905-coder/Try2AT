/**
 * lab-contract: kiểu và hợp đồng dùng chung cho `lab.yaml`.
 *
 * Đây là nguồn sự thật về hình dạng một lab, dùng chung giữa portal và công cụ
 * (core/cli). Chỉ chứa kiểu thuần, không phụ thuộc Node, để mọi phía import được.
 */

/**
 * Lớp cách ly của lab:
 * - A = shared multi-tenant (SQLite per-tenant)
 * - B = isolated per-session sandbox / container
 * - C = client/browser sandbox
 * - D = stateless/serverless
 */
export type LabClass = 'A' | 'B' | 'C' | 'D';

/** Template ứng dụng mục tiêu. */
export type LabTemplate = 'shop' | 'blog' | 'hr';

/** Độ khó chuẩn Academy. */
export type LabDifficulty = 'apprentice' | 'practitioner' | 'expert';

/** Chế độ lab. */
export type LabMode = 'guided' | 'capstone';

/** Cách cấp flag cho lab. */
export type LabFlag = 'hmac' | 'container-env';

/** Hai file verify bắt buộc của mỗi lab. */
export interface LabVerify {
  intended: string;
  negative: string;
}

/** Phiên bản định dạng `lab.yaml` hiện hành. */
export const LAB_SPEC_VERSION = 1;

/**
 * Hình dạng một lab sau khi nạp từ `lab.yaml`.
 *
 * Các trường tới `dir` là từ chính `lab.yaml`; `dir` do bộ nạp thêm vào lúc chạy
 * (đường dẫn thư mục lab), không có trong file nguồn.
 */
export interface LabSpec {
  version: number;
  id: string;
  chapter: number;
  class: LabClass;
  template: LabTemplate;
  theme: string;
  mode: LabMode;
  title: string;
  difficulty?: LabDifficulty;
  topic?: string;
  tags: string[];
  seed: string;
  flag: LabFlag;
  hints: string;
  verify: LabVerify;
  modules: string[];
  resources?: Record<string, unknown>;
  brief?: string;
  dir: string;
}
