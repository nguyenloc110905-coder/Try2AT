import type { ReactNode } from 'react';
import EmptyState from './EmptyState';

export interface DataColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  columns: ReadonlyArray<DataColumn<T>>;
  rows: ReadonlyArray<T>;
  keyOf: (row: T) => string;
  emptyTitle?: string;
  emptyDescription?: string;
}

/** Bảng dữ liệu chuẩn cho khu giảng viên và nhật ký: hỗ trợ trạng thái rỗng. */
export default function DataTable<T>({
  columns,
  rows,
  keyOf,
  emptyTitle = 'Chưa có dữ liệu',
  emptyDescription = 'Hiện chưa có bản ghi nào để hiển thị.',
}: DataTableProps<T>) {
  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div
      className="table-wrap"
      tabIndex={0}
      role="region"
      aria-label="Bảng dữ liệu có thể cuộn ngang"
    >
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col">
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={keyOf(r)}>
              {columns.map((c) => (
                <td key={c.key}>{c.render(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
