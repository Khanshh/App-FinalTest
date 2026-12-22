import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Typography } from 'antd';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { getErrorMessage } from '../../lib/format';
import { useSession } from '../auth/SessionProvider';
import { getApplicationDetail, rejectApplication } from './api';
import './applications.css';

const QUICK_REASONS = [
  'Thiếu thông tin cơ sở',
  'Địa chỉ không hợp lệ',
  'Cơ sở đã tồn tại',
  'Số điện thoại không đúng',
];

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

export function ApplicationRejectPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { getAccessToken } = useSession();

  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ['admin', 'applications', id],
    enabled: Boolean(id),
    queryFn: async ({ signal }) => getApplicationDetail(await getAccessToken(), id, signal),
  });

  const rejectMutation = useMutation({
    mutationFn: async (cleanedReason: string) =>
      rejectApplication(await getAccessToken(), id, cleanedReason),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'applications'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'summary'] });
      navigate('/admin/applications');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = reason.trim();
    if (!cleaned) {
      setError('Vui lòng nhập lý do từ chối.');
      return;
    }
    setError(null);
    rejectMutation.mutate(cleaned);
  };

  return (
    <section className="app-reject-page" aria-labelledby="app-reject-title">
      <div className="app-detail-topbar">
        <button
          type="button"
          className="app-detail-back"
          onClick={() => navigate(`/admin/applications/${id}`)}
        >
          <ArrowLeftIcon />
          <span>Quay lại</span>
        </button>
        <div className="applications-admin-chip">
          <ShieldCheckIcon />
          <span>Admin</span>
        </div>
      </div>

      <div className="app-detail-title-block">
        <Typography.Title id="app-reject-title" level={1} className="applications-title">
          Từ chối hồ sơ
        </Typography.Title>
        {detailQuery.data && (
          <p className="applications-subtitle">
            {detailQuery.data.applicantName} · {detailQuery.data.facilityName}
          </p>
        )}
      </div>

      {rejectMutation.isError && (
        <Alert type="error" showIcon title={getErrorMessage(rejectMutation.error)} />
      )}

      <form className="app-reject-card" onSubmit={handleSubmit}>
        <div className="app-reject-field">
          <label htmlFor="reject-reason" className="app-reject-label">
            Lý do từ chối *
          </label>
          <div className="app-reject-textarea-wrap">
            <textarea
              id="reject-reason"
              aria-required="true"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'reject-error' : undefined}
              className="app-reject-textarea"
              maxLength={200}
              rows={4}
              placeholder="Nhập lý do để người đăng ký biết cần bổ sung gì…"
              value={reason}
              onChange={e => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
            />
            <div className="app-reject-counter">{reason.length}/200</div>
          </div>
          {error && (
            <p id="reject-error" className="app-reject-error" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="app-reject-quick">
          <div className="app-reject-quick-label">Lý do thường dùng</div>
          <div className="app-reject-chips">
            {QUICK_REASONS.map(item => {
              const active = reason.trim() === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  className={active ? 'app-reject-chip app-reject-chip-active' : 'app-reject-chip'}
                  onClick={() => {
                    setReason(item);
                    if (error) setError(null);
                  }}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        <div className="applications-note" role="note">
          Người đăng ký thấy lý do này, sửa hồ sơ và gửi lại được. Lịch sử xét duyệt vẫn được giữ.
        </div>

        <div className="app-reject-footer">
          <button
            type="button"
            className="app-detail-btn-reject"
            disabled={rejectMutation.isPending}
            onClick={() => navigate(`/admin/applications/${id}`)}
          >
            Hủy
          </button>
          <button
            type="submit"
            className="app-detail-btn-approve"
            disabled={rejectMutation.isPending}
          >
            <span>{rejectMutation.isPending ? 'Đang gửi…' : 'Gửi từ chối'}</span>
            <ArrowRightIcon />
          </button>
        </div>
      </form>
    </section>
  );
}
