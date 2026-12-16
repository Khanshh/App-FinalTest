import { useQuery } from '@tanstack/react-query';
import { Typography } from 'antd';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import { formatShortDateTime } from '../../lib/format';
import { useSession } from '../auth/SessionProvider';
import { getApplicationDetail, type ApproveApplicationResponse } from './api';
import './applications.css';

function CheckLargeIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <path
        d="M22.962 5.906q-.144 .028-.26 .116-.109 .082-6.152 6.132l-6.05 6.016-2.577-2.577q-2.577-2.571-2.762-2.653-.178-.088-.444-.088-.267 0-.465 .075-.191 .068-.376 .225-.178 .151-.267 .342-.054 .144-.068 .226-.014 .082-.014 .28v.082q-.027 .226 .082 .397 .144 .218 .732 .806 .389 .424 1.934 1.962l2.995 2.967q.56 .533 .779 .677 .143 .109 .369 .082l.191 .027q.144 0 .281-.055 .171-.143 .642-.574 .479-.437 1.6-1.524l4.566-4.567q4.17-4.197 5.401-5.427 1.23-1.238 1.292-1.375 .082-.17 .082-.478 0-.198-.014-.28-.014-.082-.068-.226-.089-.164-.274-.328-.177-.171-.362-.239-.178-.075-.417-.075-.239 0-.376 .054z"
        fill="currentColor"
      />
    </svg>
  );
}

function CheckSmallIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 13 13" aria-hidden="true" className="app-approved-row-icon">
      <path
        d="M10.661 2.742q-.067 .013-.121 .054-.05 .038-2.856 2.847l-2.809 2.793-1.197-1.196q-1.196-1.194-1.282-1.232-.082-.041-.206-.041-.124 0-.216 .035-.089 .031-.174 .104-.083 .07-.124 .159-.026 .067-.032 .105-.006 .038-.006 .13v.038q-.013 .105 .038 .184 .066 .102 .339 .375 .181 .196 .899 .911l1.39 1.377q.26 .248 .362 .314 .066 .051 .171 .038l.089 .013q.066 0 .13-.025 .079-.067 .298-.267 .222-.203 .743-.708l2.12-2.12q1.936-1.949 2.507-2.52 .572-.574 .6-.638 .038-.079 .038-.222 0-.092-.006-.13-.006-.038-.032-.105-.041-.076-.127-.152-.082-.08-.168-.111-.082-.035-.194-.035-.111 0-.174 .025z"
        fill="currentColor"
      />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 17 17" aria-hidden="true">
      <path
        d="M8.38 2.855q-.22 .034-.39 .204-.137 .137-.179 .34-.041 .204 .025 .39 .033 .104 .315 .395 .283 .286 1.656 1.664 1.922 1.922 1.922 1.938 0 .017-4.196 .017h-4.184l-.103 .05q-.27 .136-.366 .41-.091 .27 .009 .528 .07 .116 .17 .219 .104 .1 .203 .146 .104 .041 .648 .041h3.656q4.163 0 4.163 .017 0 .016-1.922 1.938-1.373 1.378-1.656 1.669-.282 .286-.315 .39-.066 .186-.025 .39 .042 .203 .179 .34 .22 .22 .51 .22h.05q.137 0 .241-.066 .17-.121 .626-.565l2.042-2.038q2.565-2.552 2.615-2.652 .087-.153 .087-.34 0-.187-.087-.34-.05-.1-2.611-2.648-2.556-2.553-2.643-2.594-.083-.046-.287-.079-.05 0-.153 .016z"
        fill="currentColor"
      />
    </svg>
  );
}

export function ApplicationApprovedPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { getAccessToken } = useSession();

  const stateResult = location.state as ApproveApplicationResponse | null;
  const detailQuery = useQuery({
    queryKey: ['admin', 'applications', id],
    enabled: Boolean(id) && !stateResult,
    queryFn: async ({ signal }) => getApplicationDetail(await getAccessToken(), id, signal),
  });

  const applicantName = stateResult?.applicantName ?? detailQuery.data?.applicantName ?? 'Chủ sân';
  const facilityName = stateResult?.facilityName ?? detailQuery.data?.facilityName ?? 'Cơ sở mới';
  const reviewerEmail = stateResult?.reviewerEmail ?? detailQuery.data?.reviewerEmail ?? 'Admin';
  const reviewedAt = stateResult?.reviewedAt ?? detailQuery.data?.reviewedAt ?? null;
  const ownerId = stateResult?.applicantUserId ?? detailQuery.data?.applicantUserId;

  const results = [
    `Cấp quyền chủ sân cho ${applicantName}`,
    `Tạo cơ sở ${facilityName} · gán đúng chủ`,
    `Ghi nhận người duyệt: ${reviewerEmail} · ${formatShortDateTime(reviewedAt)}`,
  ];

  return (
    <section className="app-approved-page" aria-labelledby="app-approved-title">
      <div className="app-approved-shell">
        <div className="app-approved-mark" aria-hidden="true">
          <CheckLargeIcon />
        </div>

        <div className="app-approved-header">
          <Typography.Title id="app-approved-title" level={1} className="applications-title">
            Đã duyệt hồ sơ
          </Typography.Title>
          <p className="app-approved-subtitle">
            {applicantName} giờ là chủ sân. Cơ sở {facilityName} đã được tạo và gán cho tài khoản này.
          </p>
        </div>

        <div className="app-detail-card">
          <div className="app-detail-card-label">KẾT QUẢ</div>
          {results.map(item => (
            <div key={item} className="app-approved-row">
              <CheckSmallIcon />
              <span className="app-approved-row-text">{item}</span>
            </div>
          ))}
        </div>

        <div className="app-detail-card">
          <div className="app-detail-card-head">
            <span className="app-approved-vis-title">Hiển thị cho khách</span>
            <span className="applications-badge applications-badge-pending">Chưa hiển thị</span>
          </div>
          <p className="app-detail-facility-text">
            Cơ sở chỉ xuất hiện cho khách khi đủ thông tin bắt buộc, có giờ hoạt động và ít nhất một sân đang nhận đặt với giá hợp lệ.
          </p>
        </div>

        <div className="app-approved-actions">
          <button
            type="button"
            className="app-detail-btn-reject"
            onClick={() => navigate(ownerId ? `/admin/owners/${ownerId}` : '/admin/owners')}
          >
            Xem hồ sơ chủ sân
          </button>
          <button
            type="button"
            className="app-detail-btn-approve"
            onClick={() => navigate('/admin/applications')}
          >
            <span>Về danh sách hồ sơ</span>
            <ArrowRightIcon />
          </button>
        </div>
      </div>
    </section>
  );
}
