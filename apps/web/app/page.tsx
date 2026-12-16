import Logo from '../components/Logo';
import { BRAND, TAGLINE } from '../lib';

const loop = [
  {
    v: 'Thử',
    t: 'Bạn được phép tấn công',
    d: 'Ứng dụng web thật, lỗ hổng được gài sẵn, môi trường cô lập. Cứ thử, cứ làm hỏng, làm lại từ đầu chỉ mất vài giây.',
  },
  {
    v: 'Hiểu',
    t: 'Vì sao nó hỏng',
    d: 'Khai thác xong mới hiểu máy chủ đã tin điều gì không nên tin. Gợi ý mở dần theo tiến độ, không bao giờ là đáp án sẵn.',
  },
  {
    v: 'Vá',
    t: 'Nghĩ như người phòng thủ',
    d: 'Mỗi bài kết thúc bằng cách sửa. Người tấn công giỏi nhất là người biết chính xác dòng code nào cần đổi.',
  },
];

const promises = [
  {
    t: 'Flag riêng cho từng người',
    d: 'Flag được suy ra từ danh tính của bạn. Đưa nhau đáp án cuối không có tác dụng, và hệ thống không lưu flag ở bất kỳ đâu.',
  },
  {
    t: 'Gợi ý theo tiến độ',
    d: 'Năm mức từ nguyên lý đến lời giải, mở theo từng bước. Mở gợi ý là một phần bình thường của quá trình học.',
  },
  {
    t: 'Vùng dữ liệu của riêng bạn',
    d: 'Dữ liệu từng người học nằm trong tệp riêng. Không ai làm hỏng bài của bạn, và bạn cũng không đụng được vào bài của ai.',
  },
  {
    t: 'Bài nào cũng được kiểm tự động',
    d: 'Mỗi lab có hai bài kiểm chạy liên tục: bài còn giải được, và những đường tắt không bị mở. Bài hỏng tự ẩn.',
  },
];

const steps = [
  {
    n: '01',
    t: 'Nhận lời mời',
    d: 'Nền tảng không mở đăng ký công khai. Người phụ trách lớp gửi mã mời cho bạn, rồi bạn đăng nhập bằng Google hoặc Facebook.',
  },
  {
    n: '02',
    t: 'Mở một bài',
    d: 'Bạn vào một ứng dụng thương mại điện tử thật, có nhiều người dùng giả lập và có lỗ hổng được gài sẵn.',
  },
  {
    n: '03',
    t: 'Tìm, khai thác, nộp flag',
    d: 'Dùng trình duyệt và công cụ của bạn. Cần gợi ý thì mở theo thang. Cuối chương là một bài tổng hợp không có đề.',
  },
];

const hintLadder = [
  { l: 'L0', t: 'Tài liệu nguyên lý', c: 'Luôn mở' },
  { l: 'L1', t: 'Vùng cần nhìn', c: 'Luôn mở' },
  { l: 'L2', t: 'Một câu hỏi dẫn', c: '30 phút hoạt động hoặc 5 lần nộp sai' },
  { l: 'L3', t: 'Tên kỹ thuật + tài liệu ngoài', c: 'Sau khi viết ra bạn đã thử gì' },
  { l: 'L4', t: 'Lời giải đầy đủ', c: 'Sau khi giải xong, hoặc sau 7 ngày' },
];

const chapter1 = [
  ['01', 'Xem đơn hàng của người khác', 'IDOR', 'Sẵn sàng'],
  ['02', 'Tự nâng vai trò khi cập nhật hồ sơ', 'Mass assignment', 'Sắp có'],
  ['03', 'Vào khu quản trị không qua điều hướng', 'Kiểm soát truy cập dọc', 'Sắp có'],
  ['04', 'Lấy hàng mà không qua thanh toán', 'Bypass luồng nghiệp vụ', 'Sắp có'],
  ['05', 'Bài tổng hợp cuối chương', 'Không đề bài, chỉ biết đã đạt mấy bước', 'Sắp có'],
] as const;

const roadmap = [
  ['Chương 2', 'Xác thực, phiên và token'],
  ['Chương 3', 'Thực thi mã phía server, trong môi trường cách ly'],
  ['Chương 4', 'Tấn công phía client và trình duyệt'],
  ['Chương 5', 'Chuỗi tấn công đầu cuối'],
];

export default function Home() {
  return (
    <>
      <a href="#main" className="skip">
        Bỏ qua điều hướng
      </a>
      <header className="nav">
        <div className="wrap nav-in">
          <Logo href="#" />
          <nav aria-label="Chính">
            <a href="#triet-ly">Triết lý</a>
            <a href="#goi-y">Gợi ý</a>
            <a href="#lo-trinh">Lộ trình</a>
            <a href="#an-toan">An toàn</a>
            <a href="/login" className="btn btn-primary btn-sm">
              Đăng nhập
            </a>
          </nav>
        </div>
      </header>

      <main id="main">
        <section className="hero">
          <div className="wrap hero-in">
            <div>
              <p className="eyebrow">Phòng lab bảo mật web · chỉ nhận lời mời</p>
              <h1>
                Thử tấn công.
                <br />
                <span className="grad">Hiểu để phòng&nbsp;thủ.</span>
              </h1>
              <p className="lead">
                {BRAND} là nơi bạn được phép phá một ứng dụng web có lỗ hổng thật. Mỗi người có dữ
                liệu và flag riêng, có gợi ý khi cần, và có người đứng lớp biết bạn đang ở đâu.
              </p>
              <div className="cta">
                <a href="#lo-trinh" className="btn btn-ghost">
                  Xem lộ trình
                </a>
              </div>
              <ul className="facts" aria-label="Thông tin nhanh">
                <li>
                  <strong>1</strong> bài đã sẵn sàng
                </li>
                <li>
                  <strong>5</strong> mức gợi ý
                </li>
                <li>
                  <strong>0</strong> bảng xếp hạng
                </li>
              </ul>
            </div>
            <figure className="term" aria-label="Minh hoạ một yêu cầu HTTP trong lab">
              <div className="term-bar" aria-hidden>
                <i />
                <i />
                <i />
                <span>request</span>
              </div>
              <pre>
                <code>
                  {`GET /api/invoices/`}
                  <mark>{`8812`}</mark>
                  {` HTTP/1.1
Host: shop.lab.example
Cookie: sess=eyJ0ZW5hbnQi…

`}
                  <span className="dim">{`HTTP/1.1 `}</span>
                  <span className="ok">{`200 OK`}</span>
                  {`
{
  "id": 8812,
  "customer": "`}
                  <mark>{`Người khác`}</mark>
                  {`",
  "note": "FLAG{••••••••••••••••••••}"
}`}
                </code>
              </pre>
              <figcaption>Máy chủ không hỏi bạn là ai. Bạn sẽ hỏi: vì sao?</figcaption>
            </figure>
          </div>
        </section>

        <section id="triet-ly" className="section" aria-labelledby="tl">
          <div className="wrap">
            <p className="eyebrow">Triết lý</p>
            <h2 id="tl" className="statement">
              Lỗ hổng không học được bằng slide. Bạn chỉ hiểu nó khi tự tay khai thác, rồi tự tay
              vá.
            </h2>
            <ol className="loop">
              {loop.map((s, i) => (
                <li key={s.v}>
                  <span className="loop-n" aria-hidden>
                    {i + 1}
                  </span>
                  <h3>
                    <span className="verb">{s.v}.</span> {s.t}
                  </h3>
                  <p>{s.d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="section alt" aria-labelledby="cam-ket">
          <div className="wrap">
            <h2 id="cam-ket">Thiết kế để học được, không phải để chép được</h2>
            <div className="grid4">
              {promises.map((p) => (
                <article key={p.t} className="card">
                  <h3>{p.t}</h3>
                  <p>{p.d}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="cach-hoat-dong" className="section" aria-labelledby="cach">
          <div className="wrap">
            <h2 id="cach">Cách hoạt động</h2>
            <ol className="steps">
              {steps.map((s) => (
                <li key={s.n}>
                  <span className="step-n" aria-hidden>
                    {s.n}
                  </span>
                  <h3>{s.t}</h3>
                  <p>{s.d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="goi-y" className="section alt" aria-labelledby="gy">
          <div className="wrap split">
            <div>
              <h2 id="gy">Thang gợi ý theo từng bước</h2>
              <p className="muted">
                Mở gợi ý là một phần bình thường của quá trình học: phản hồi vừa đủ để bạn kiểm
                chứng hướng đi tiếp theo mà vẫn tự rút ra nguyên nhân gốc rễ. Điểm hữu ích nhất nằm
                ở L3: viết ra những gì bạn đã thử thường giúp bạn tự nhận ra khoảng trống trong suy
                luận của mình.
              </p>
              <p className="muted">
                Bài tổng hợp cuối chương không có gợi ý nội dung nào. Chỉ có một con số cho biết bạn
                đã đi đúng mấy bước.
              </p>
            </div>
            <ol className="ladder" aria-label="Thang gợi ý">
              {hintLadder.map((h) => (
                <li key={h.l}>
                  <span className="lv">{h.l}</span>
                  <div>
                    <strong>{h.t}</strong>
                    <small>{h.c}</small>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="lo-trinh" className="section" aria-labelledby="lt">
          <div className="wrap">
            <h2 id="lt">Lộ trình</h2>
            <p className="muted lead-sm">
              Chỉ chương 1 được cam kết nội dung. Các chương sau giữ làm hướng đi và sẽ viết lại sau
              khi dạy thử, vì độ khó chỉ biết được khi có người ngoài giải.
            </p>
            <div className="split top">
              <div>
                <h3 className="h-sm">Chương 1 · Kiểm soát truy cập và luồng nghiệp vụ</h3>
                <table className="tbl">
                  <caption className="sr-only">Các bài của chương 1</caption>
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Bài</th>
                      <th scope="col">Lớp lỗ hổng</th>
                      <th scope="col">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chapter1.map(([n, t, k, st]) => (
                      <tr key={n}>
                        <td>{n}</td>
                        <td>{t}</td>
                        <td>{k}</td>
                        <td>
                          <span className={st === 'Sẵn sàng' ? 'pill on' : 'pill'}>{st}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <h3 className="h-sm">Hướng đi tiếp theo</h3>
                <ul className="road">
                  {roadmap.map(([c, t]) => (
                    <li key={c}>
                      <strong>{c}</strong>
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
                <p className="muted small">
                  Chương mới chỉ mở khi bài cuối chương trước đã có người ngoài tác giả giải được.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="an-toan" className="section alt" aria-labelledby="at">
          <div className="wrap split">
            <div>
              <h2 id="at">An toàn và đạo đức</h2>
              <p className="muted">
                Bạn đang học những kỹ thuật có thể gây hại nếu dùng sai chỗ. Vì vậy:
              </p>
            </div>
            <ul className="checks">
              <li>Mọi thứ học ở đây chỉ được dùng trên hệ thống bạn có phép kiểm thử.</li>
              <li>Môi trường lab tách biệt khỏi portal và khỏi dữ liệu người khác.</li>
              <li>
                Portal nằm ngoài phạm vi tấn công. Nếu bạn tìm được lỗi ở đó, hãy báo, và bạn sẽ
                được ghi nhận.
              </li>
              <li>
                Chia sẻ đáp án có thể được người đứng lớp xem lại và trao đổi trực tiếp, không tự
                động khoá tài khoản.
              </li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap foot-in">
          <div className="foot-brand">
            <Logo size={24} />
            <p>{TAGLINE}</p>
          </div>
          <nav aria-label="Chân trang" className="foot-nav">
            <a href="#triet-ly">Triết lý</a>
            <a href="#lo-trinh">Lộ trình</a>
            <a href="#an-toan">An toàn</a>
          </nav>
          <p className="foot-note">
            © 2026 {BRAND}. Học để phòng thủ. Chỉ thử trên hệ thống có phép.
          </p>
        </div>
      </footer>
    </>
  );
}
