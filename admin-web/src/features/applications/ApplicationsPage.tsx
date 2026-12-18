import { useQuery } from '@tanstack/react-query';
import { Alert, Spin, Typography } from 'antd';
import { Fragment } from 'react';
import { useNavigate } from 'react-router-dom';

import { formatShortDateTime, getErrorMessage } from '../../lib/format';
import { useSession } from '../auth/SessionProvider';
import { listApplications } from './api';
import './applications.css';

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

function ChevronRightIcon() {
  return (
    <svg className="applications-chevron" width="16" height="16" viewBox="0 0 15 15" aria-hidden="true">
      <path
        d="M5.46 3.149q-.271 .092-.406 .33-.044 .092-.044 .271 0 .179 .044 .271 .047 .088 1.739 1.783l1.696 1.696-1.696 1.696q-1.692 1.695-1.739 1.787-.044 .088-.044 .252 0 .165 .036 .257 .041 .088 .143 .194 .106 .102 .194 .143 .092 .036 .257 .036 .164 0 .26-.051 .099-.055 2.039-1.996 1.945-1.944 1.996-2.04 .055-.099 .055-.278 0-.179-.047-.267-.044-.092-1.993-2.044l-1.545-1.531q-.359-.358-.494-.446-.107-.077-.213-.077h-.044q-.15 0-.194 .014z"
        fill="currentColor"
      />
    </svg>
  );
}

function getInitial(name: string): string {
  const parts = name.trim().split(/\s+/);
  const last = parts[parts.length - 1] ?? '';
  return (last[0] ?? 'H').toUpperCase();
}

export function ApplicationsPage() {
  const navigate = useNavigate();
  const { getAccessToken } = useSession();

  const query = useQuery({
    queryKey: ['admin', 'applications'],
    queryFn: async ({ signal }) => listApplications(await getAccessToken(), signal),
  });

  const pending = query.data?.pending ?? [];
  const processed = query.data?.processed ?? [];

  return (
    <section className="applications-page" aria-labelledby="applications-title">
      <div className="applications-header">
        <div>
          <Typography.Title id="applications-title" level={1} className="applications-title">
            Xét duyệt hồ sơ
          </Typography.Title>
          <p className="applications-subtitle">
            {pending.length} hồ sơ đang chờ duyệt
          </p>
        </div>
        <div className="applications-admin-chip">
          <ShieldCheckIcon />
          <span>Admin</span>
        </div>
      </div>

      <div className="applications-note" role="note">
        Chấp thuận sẽ cấp quyền chủ sân và tạo cơ sở ban đầu trong cùng một thao tác.
      </div>

      {query.isError && (
        <Alert type="error" showIcon title={getErrorMessage(query.error)} />
      )}

      {query.isPending ? (
        <div className="applications-card">
          <Spin />
        </div>
      ) : (
        <div className="applications-grid">
          <div className="applications-card">
            <div className="applications-section-header">
              <h2 className="applications-section-title">Hồ sơ đang chờ duyệt</h2>
            </div>
            {pending.length === 0 ? (
              <p className="applications-time">Không có hồ sơ nào đang chờ duyệt.</p>
            ) : (
              <div className="applications-list">
                {pending.map((item, index) => (
                  <Fragment key={item.id}>
                    {index > 0 && <div className="applications-divider" />}
                    <button
                      type="button"
                      className="applications-row"
                      onClick={() => navigate(`/admin/applications/${item.id}`)}
                    >
                      <span className="applications-avatar" aria-hidden="true">
                        {getInitial(item.applicantName)}
                      </span>
                      <span className="applications-info">
                        <span className="applications-name">{item.applicantName}</span>
                        <span className="applications-facility">{item.facilityName}</span>
                        <span className="applications-time">
                          Gửi {formatShortDateTime(item.submittedAt)}
                        </span>
                      </span>
                      <span className="applications-badge applications-badge-pending">
                        Chờ duyệt
                      </span>
                      <ChevronRightIcon />
                    </button>
                  </Fragment>
                ))}
              </div>
            )}
          </div>

          <div className="applications-card">
            <div className="applications-section-header">
              <h2 className="applications-section-title">Vừa xử lý</h2>
            </div>
            {processed.length === 0 ? (
              <p className="applications-time">Chưa có hồ sơ nào được xử lý.</p>
            ) : (
              <div className="applications-list">
                {processed.map((item, index) => (
                  <Fragment key={item.id}>
                    {index > 0 && <div className="applications-divider" />}
                    <button
                      type="button"
                      className="applications-row"
                      onClick={() => navigate(`/admin/applications/${item.id}`)}
                    >
                      <span className="applications-avatar applications-avatar-sm" aria-hidden="true">
                        {getInitial(item.applicantName)}
                      </span>
                      <span className="applications-info">
                        <span className="applications-name applications-name-sm">
                          {item.applicantName}
                        </span>
                        <span className="applications-time">
                          {item.status === 'APPROVED'
                            ? `Đã duyệt · ${item.reviewerEmail ?? 'Admin'} · ${formatShortDateTime(item.reviewedAt)}`
                            : `Từ chối · ${item.rejectionReason ?? 'Không có lý do'}`}
                        </span>
                      </span>
                      <span
                        className={
                          item.status === 'APPROVED'
                            ? 'applications-badge applications-badge-approved'
                            : 'applications-badge applications-badge-rejected'
                        }
                      >
                        {item.status === 'APPROVED' ? 'Đã duyệt' : 'Từ chối'}
                      </span>
                    </button>
                  </Fragment>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
