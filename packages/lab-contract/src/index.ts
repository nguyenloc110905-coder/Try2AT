/**
 * lab-contract: kiểu và hợp đồng dùng chung cho `lab.yaml`.
 *
 * Đây là nguồn sự thật về hình dạng một lab, dùng chung giữa portal và công cụ
 * (core/cli). Chỉ chứa kiểu thuần, không phụ thuộc Node, để mọi phía import được.
 */

/** Lớp cách ly của lab: A = trong SQLite tenant; B = có thực thi code. */
export type LabClass = 'A' | 'B';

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
  template: string;
  theme: string;
  mode: LabMode;
  title: string;
  tags: string[];
  seed: string;
  flag: LabFlag;
  hints: string;
  verify: LabVerify;
  modules: string[];
  brief?: string;
  dir: string;
}
