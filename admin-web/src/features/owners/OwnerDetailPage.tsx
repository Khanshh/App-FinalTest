import { useQuery } from '@tanstack/react-query';
import { Alert, Spin, Typography } from 'antd';
import { useNavigate, useParams } from 'react-router-dom';

import { formatShortDate, formatShortDateTime, getErrorMessage } from '../../lib/format';
import { useSession } from '../auth/SessionProvider';
import { getOwnerDetail } from './api';
import './owners.css';

function ArrowLeftIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 17 17" aria-hidden="true">
      <path
        d="M8.38 2.855q-.117 .017-.204 .063-.083 .041-2.644 2.594-2.556 2.548-2.606 2.631-.137 .22-.087 .494 .033 .116 .083 .212 .054 .091 2.619 2.643l2.042 2.038q.456 .444 .627 .565 .103 .066 .24 .066h.05q.291 0 .511-.22 .137-.137 .178-.34 .042-.204-.025-.39-.033-.104-.315-.39-.283-.291-1.656-1.669-1.922-1.922-1.922-1.938 0-.017 4.163-.017h3.656q.544 0 .644-.041 .103-.046 .203-.146 .104-.103 .162-.228 .062-.128 .062-.282 0-.154-.05-.291-.12-.236-.357-.356l-.103-.05h-4.184q-4.196 0-4.196-.017 0-.016 1.922-1.938 1.373-1.378 1.656-1.664 .282-.291 .315-.395 .083-.253-.004-.489-.083-.241-.295-.366-.211-.128-.485-.079z"
        fill="currentColor"
      />
    </svg>
  );
}

function ShieldCheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true">
      <path
        d="M5.868 .516q-.299 .023-.589 .263-.442 .361-.858 .601-.413 .24-.87 .407-.264 .097-.504 .147-.24 .046-.574 .07-.205 .012-.314 .061-.167 .059-.325 .191-.155 .132-.226 .299l-.011 .026q-.062 .108-.074 .19-.011 .132-.023 .516v1.526q0 1.931 .012 2.11 .12 1.418 .949 2.473 .12 .143 .372 .395 .252 .252 .419 .384 .791 .636 1.957 1.093 .396 .155 .563 .205 .205 .047 .372 .011 .143-.023 .457-.131 1.163-.446 1.954-1.032 .325-.228 .612-.518 1.178-1.175 1.321-2.892 .012-.202 .012-2.109 0-1.91-.023-2.019-.062-.275-.273-.483-.208-.211-.472-.273-.084-.023-.325-.035-.419-.023-.826-.155-.697-.229-1.333-.662-.228-.155-.551-.419-.36-.287-.829-.24zM6.24 1.667q.551 .445 1.14 .744 1.043 .53 1.931 .589h.181l-.011 3.697q0 .287-.024 .431-.193 1.151-.978 1.951-.786 .797-2.286 1.348l-.181 .073-.156-.047q-1.992-.732-2.771-1.91-.41-.612-.542-1.403-.023-.156-.023-.431l-.012-3.709h.167q.744-.047 1.585-.413 .841-.366 1.573-.967 .144-.12 .167-.12 .023 0 .24 .167zM7.38 4.512q-.059 .023-.108 .044-.047 .017-.912 .879l-.852 .852-.349-.346q-.228-.228-.31-.29-.109-.096-.17-.12-.059-.023-.167-.023-.109 0-.144 .012-.035 .011-.085 .035-.155 .085-.24 .228-.035 .073-.035 .217v.012q0 .12 .029 .181 .032 .059 .152 .191 .083 .096 .419 .433l.036 .036q.36 .36 .474 .468 .114 .106 .173 .132 .12 .059 .252 .047 .132-.012 .24-.085 .062-.047 1.105-1.09 .744-.744 .899-.911 .158-.17 .182-.231 .082-.238-.05-.449-.132-.211-.384-.222-.108-.012-.155 0z"
        fill="currentColor"
      />
    </svg>
  );
}

export function OwnerDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getAccessToken } = useSession();

  const query = useQuery({
    queryKey: ['admin', 'owners', id],
    enabled: Boolean(id),
    queryFn: async ({ signal }) => getOwnerDetail(await getAccessToken(), id, signal),
  });

  if (query.isPending) {
    return (
      <section className="owner-detail-page">
        <Spin />
      </section>
    );
  }

  if (query.isError || !query.data) {
    return (
      <section className="owner-detail-page">
        <button
          type="button"
          className="owner-detail-back"
          onClick={() => navigate('/admin/owners')}
        >
          <ArrowLeftIcon />
          <span>Quay lại</span>
        </button>
        <Alert type="error" showIcon title={getErrorMessage(query.error)} />
      </section>
    );
  }

  const owner = query.data;
  const visibleCount = owner.facilities.filter(facility => facility.visible).length;

  return (
    <section className="owner-detail-page" aria-labelledby="owner-detail-title">
      <div className="owner-detail-topbar">
        <button
          type="button"
          className="owner-detail-back"
          onClick={() => navigate('/admin/owners')}
        >
          <ArrowLeftIcon />
          <span>Quay lại</span>
        </button>
        <div className="owners-admin-chip">
          <ShieldCheckIcon />
          <span>Admin</span>
        </div>
      </div>

      <div>
        <Typography.Title id="owner-detail-title" level={1} className="owners-title">
          {owner.name}
        </Typography.Title>
        <p className="owners-subtitle">
          {owner.approvedAt ? `Chủ sân từ ${formatShortDate(owner.approvedAt)} · ` : ''}
          {owner.facilities.length} cơ sở
        </p>
      </div>

      <div className="owner-detail-grid">
        <div className="owner-detail-col">
          <div className="owner-detail-card">
            <div className="owner-detail-card-label">LIÊN HỆ</div>
            <div className="owner-detail-kv">
              <span className="owner-detail-key">Số điện thoại</span>
              <span className="owner-detail-val">{owner.phone ?? 'Chưa cập nhật'}</span>
            </div>
            <div className="owner-detail-kv">
              <span className="owner-detail-key">Email</span>
              <span className="owner-detail-val">{owner.email}</span>
            </div>
            <div className="owner-detail-kv">
              <span className="owner-detail-key">Duyệt bởi</span>
              <span className="owner-detail-val">
                {owner.approvedByEmail
                  ? `${owner.approvedByEmail} · ${formatShortDateTime(owner.approvedAt)}`
                  : 'Cấp quyền trực tiếp'}
              </span>
            </div>
          </div>

          <div className="owner-detail-note" role="note">
            Admin chỉ xem và duyệt. Việc xử lý đơn đặt, giá và lịch bảo trì thuộc chủ sân.
          </div>
        </div>

        <div className="owner-detail-col">
          <div className="owner-detail-sec-head">
            <h2 className="owner-detail-sec-title">Cơ sở ({owner.facilities.length})</h2>
            <span className="owner-detail-sec-count">{visibleCount} đang hiển thị</span>
          </div>

          {owner.facilities.length === 0 ? (
            <div className="owner-facility-card">Chủ sân chưa có cơ sở nào.</div>
          ) : (
            owner.facilities.map(facility => (
              <div key={facility.id} className="owner-facility-card">
                <div className="owner-facility-name">{facility.name}</div>
                <p className="owner-facility-address">{facility.address}</p>
                <div className="owner-facility-badges">
                  <span className="owner-badge owner-badge-primary">
                    {facility.isInitial ? 'Ban đầu' : 'Tự thêm'}
                  </span>
                  <span
                    className={
                      facility.visible
                        ? 'owner-badge owner-badge-primary'
                        : 'owner-badge owner-badge-muted'
                    }
                  >
                    {facility.visible ? 'Đang hiển thị' : 'Chưa đủ điều kiện'}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
