import { useQuery } from '@tanstack/react-query';
import { Button } from 'antd';
import { useState, type FormEvent } from 'react';

import { getErrorMessage } from '../../lib/format';
import { useSession } from '../auth/SessionProvider';
import { getRevenue, type RevenueFilters, type RevenuePageData } from './api';
import './revenue.css';

const initial: RevenueFilters = { page: 0, size: 20 };
const money = (vnd: string) => BigInt(vnd).toLocaleString('vi-VN') + ' ₫';
const time = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short',
});

function DailyChart({ daily }: Pick<RevenuePageData, 'daily'>) {
  const max = daily.reduce((peak, item) => Math.max(peak, Number(item.amountVnd)), 1);
  return (
    <section className="revenue-panel" aria-labelledby="daily-title">
      <h2 id="daily-title">Thu theo ngày</h2>
      <p>Chỉ hiển thị ngày có giao dịch thành công</p>
      <div className="revenue-scroll" tabIndex={0} role="region" aria-labelledby="daily-title">
        <ol className="revenue-chart">
          {daily.map(({ day, amountVnd }) => (
            <li key={day}>
              <strong>{money(amountVnd)}</strong>
              <div className="revenue-bar" style={{ height: `${Math.max(2, Math.round(Number(amountVnd) / max * 116))}px` }} />
              <time dateTime={day}>{day.split('-').reverse().join('/')}</time>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function RevenuePage() {
  const { admin, getAccessToken } = useSession();
  const [filters, setFilters] = useState(initial);
  const [form, setForm] = useState({ venueId: '', fromDate: '', toDate: '' });
  const invalid = Boolean(form.toDate && form.fromDate > form.toDate);
  const query = useQuery({
    queryKey: ['admin', 'revenue', admin?.userId, filters],
    enabled: Boolean(admin),
    queryFn: async ({ signal }) => getRevenue(await getAccessToken(), filters, signal),
    refetchInterval: 30_000,
  });
  const { data } = query;

  function apply(event: FormEvent) {
    event.preventDefault();
    if (invalid) return;
    setFilters({
      ...initial, venueId: form.venueId || undefined,
      fromDate: form.fromDate || undefined, toDate: form.toDate || undefined,
    });
  }

  if (!admin) return null;
  const period = [filters.fromDate, filters.toDate].map(value => value?.split('-').reverse().join('/'));
  const venue = data?.venues.find(item => item.id === filters.venueId);
  return (
    <section className="revenue" aria-labelledby="revenue-title">
      <header>
        <div>
          <h1 id="revenue-title">Doanh thu</h1>
          <p>Tiền đặt sân SHUTTLE đã thu qua SePay · Giờ Việt Nam</p>
        </div>
        <Button loading={query.isFetching} onClick={() => void query.refetch()}>Làm mới</Button>
      </header>
      <form onSubmit={apply} className="revenue-filters">
        <label>Cơ sở
          <select value={form.venueId} onChange={e => setForm({ ...form, venueId: e.target.value })}>
            <option value="">Tất cả cơ sở</option>
            {data?.venues.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label>Từ ngày
          <input type="date" value={form.fromDate} onChange={e => setForm({ ...form, fromDate: e.target.value })} />
        </label>
        <label>Đến ngày
          <input type="date" value={form.toDate} onChange={e => setForm({ ...form, toDate: e.target.value })} />
        </label>
        <Button type="primary" htmlType="submit" disabled={invalid}>Áp dụng</Button>
        <Button onClick={() => {
          setForm({ venueId: '', fromDate: '', toDate: '' });
          setFilters(initial);
        }}>Đặt lại</Button>
      </form>
      {invalid && <p role="alert">Ngày kết thúc phải từ ngày bắt đầu trở đi.</p>}
      {query.isPending && <p role="status">Đang tải doanh thu…</p>}
      {query.isError && <p role="alert">{getErrorMessage(query.error)} <Button onClick={() => void query.refetch()}>Thử lại</Button></p>}
      {data && <>
        <p className="revenue-period">
          {venue?.name ?? 'Tất cả cơ sở'} · {period[0] || period[1]
            ? [period[0] && 'Từ ' + period[0], period[1] && 'đến ' + period[1]].filter(Boolean).join(' ')
            : 'Toàn thời gian'}
        </p>
        <dl className="revenue-metrics">
          <div><dt>Tổng tiền đã thu</dt><dd>{money(data.totalVnd)}</dd></div>
          <div><dt>Đơn đã thanh toán</dt><dd>{data.totalElements.toLocaleString('vi-VN')}</dd></div>
          <div><dt>Thu hôm nay</dt><dd>{money(data.todayVnd)}</dd></div>
          <div><dt>Thu tháng này</dt><dd>{money(data.monthVnd)}</dd></div>
        </dl>
        <p>Hôm nay và tháng này tính theo cơ sở đã chọn, độc lập với bộ lọc ngày.</p>
        {data.daily.length > 0 && <DailyChart daily={data.daily} />}
        <section className="revenue-panel" aria-labelledby="receipts-title">
          <h2 id="receipts-title">Giao dịch thành công</h2>
          {data.totalElements === 0 ? <p role="status">Chưa có giao dịch trong khoảng đã chọn.</p> : <>
            <div className="revenue-scroll" tabIndex={0} role="region" aria-labelledby="receipts-title">
              <table aria-labelledby="receipts-title">
                <thead><tr>
                  <th scope="col">Thời điểm thu</th><th scope="col">Mã đơn</th><th scope="col">Cơ sở / Sân</th><th scope="col">Mã thanh toán</th><th scope="col">Số tiền</th>
                </tr></thead>
                <tbody>
                  {data.items.map(item => <tr key={item.reference}>
                    <td><time dateTime={item.paidAt}>{time.format(new Date(item.paidAt))}</time></td>
                    <td>{item.bookingCode}</td>
                    <td>{item.venueName}<small>{item.courtName}</small></td>
                    <td>{item.reference}</td>
                    <td>{money(item.amountVnd)}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>
            <footer>
              <Button disabled={data.page === 0} onClick={() => setFilters({ ...filters, page: data.page - 1 })}>Trang trước</Button>
              <span>Trang {data.page + 1} / {Math.ceil(data.totalElements / data.size)}</span>
              <Button disabled={(data.page + 1) * data.size >= data.totalElements}
                onClick={() => setFilters({ ...filters, page: data.page + 1 })}>Trang sau</Button>
            </footer>
          </>}
        </section>
      </>}
    </section>
  );
}
