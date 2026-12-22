import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Spin, Typography } from 'antd';
import { useNavigate, useParams } from 'react-router-dom';

import { formatShortDateTime, getErrorMessage } from '../../lib/format';
import { useSession } from '../auth/SessionProvider';
import { approveApplication, getApplicationDetail } from './api';
import './applications.css';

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

function ImagePlaceholderIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 15 15" aria-hidden="true">
      <path
        d="M2.791 1.289q-.542 .092-.942 .469-.395 .373-.545 .926-.03 .092-.03 .766l-.014 4.05 .014 4.05q0 .674 .03 .766 .15 .523 .501 .879 .356 .351 .879 .501 .092 .03 .766 .03l4.05 .014 4.05-.014q.674 0 .766-.03 .523-.15 .875-.501 .355-.356 .505-.879 .03-.092 .03-.766l.014-4.05-.014-4.05q0-.674-.03-.766-.135-.523-.49-.875-.352-.355-.861-.505l-.15-.044h-4.636q-4.648 0-4.768 .029zM12.122 2.549q.223 .106 .329 .329l.044 .107 .015 4.874-.495-.48q-.494-.494-.659-.6-.285-.195-.571-.268-.179-.047-.45-.047-.271 0-.466 .047-.358 .073-.688 .33-.121 .088-2.911 2.878l-2.791 2.791h-.179q-.238 0-.367-.044-.128-.048-.249-.15-.073-.077-.135-.194l-.044-.107v-9.03l.044-.107q.077-.15 .201-.245 .128-.099 .279-.128 .091 0 4.53 0h4.456zM5.325 3.779q-.388 .063-.744 .304-.351 .238-.56 .568-.286 .494-.264 1.044 .022 .545 .337 1.003 .315 .458 .843 .667 .465 .179 .959 .113 .494-.07 .883-.377 .391-.308 .586-.769 .135-.348 .135-.707 0-.359-.135-.688-.195-.466-.579-.773-.381-.308-.875-.385-.301-.044-.586 0zM5.896 5.068q.194 .092 .286 .286 .029 .062 .044 .106 .014 .044 .014 .165 0 .121-.014 .165-.015 .044-.044 .106-.107 .194-.286 .3-.092 .044-.271 .044-.179 0-.271-.044-.179-.106-.286-.3-.029-.062-.044-.106-.014-.044-.014-.165 0-.121 .014-.165 .015-.044 .044-.106 .121-.238 .392-.33 .044-.014 .194-.007 .15 .007 .242 .051zM10.576 7.756q.088 .044 1.004 .974l.93 .916-.015 2.369-.044 .107q-.15 .296-.465 .358-.106 .03-3.42 .03h-3.3l2.326-2.34q2.34-2.34 2.398-2.37 .121-.077 .286-.084 .165-.007 .3 .04z"
        fill="#9da9a4"
      />
    </svg>
  );
}

function ChevronRightSmallIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M5.096 2.939q-.253 .086-.379 .308-.041 .086-.041 .253 0 .167 .041 .253 .044 .082 1.623 1.664l1.583 1.583-1.583 1.583q-1.579 1.582-1.623 1.668-.041 .082-.041 .235 0 .154 .034 .24 .038 .082 .133 .181 .099 .095 .181 .133 .086 .034 .24 .034 .154 0 .242-.048 .093-.051 1.904-1.862 1.815-1.815 1.863-1.904 .051-.093 .051-.26 0-.167-.044-.25-.041-.085-1.86-1.907l-1.442-1.428q-.335-.335-.461-.417-.099-.072-.199-.072h-.041q-.14 0-.181 .013z"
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

const statusLabels: Record<string, { label: string; className: string }> = {
  PENDING: { label: 'Chờ duyệt', className: 'applications-badge applications-badge-pending' },
  APPROVED: { label: 'Đã duyệt', className: 'applications-badge applications-badge-approved' },
  REJECTED: { label: 'Từ chối', className: 'applications-badge applications-badge-rejected' },
};

export function ApplicationDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { getAccessToken } = useSession();

  const query = useQuery({
    queryKey: ['admin', 'applications', id],
    enabled: Boolean(id),
    queryFn: async ({ signal }) => getApplicationDetail(await getAccessToken(), id, signal),
  });

  const approveMutation = useMutation({
    mutationFn: async () => approveApplication(await getAccessToken(), id),
    onSuccess: async result => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'applications'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'owners'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'summary'] });
      navigate(`/admin/applications/${id}/approved`, { state: result });
    },
  });

  if (query.isPending) {
    return (
      <section className="app-detail-page">
        <Spin />
      </section>
    );
  }

  if (query.isError || !query.data) {
    return (
      <section className="app-detail-page">
        <button
          type="button"
          className="app-detail-back"
          onClick={() => navigate('/admin/applications')}
        >
          <ArrowLeftIcon />
          <span>Quay lại</span>
        </button>
        <Alert type="error" showIcon title={getErrorMessage(query.error)} />
      </section>
    );
  }

  const application = query.data;
  const badge = statusLabels[application.status] ?? statusLabels.PENDING;
  const isPending = application.status === 'PENDING';
  const photoSlots = Math.max(application.facilityPhotoCount, 2);

  return (
    <section className="app-detail-page" aria-labelledby="app-detail-title">
      <div className="app-detail-topbar">
        <button
          type="button"
          className="app-detail-back"
          onClick={() => navigate('/admin/applications')}
        >
          <ArrowLeftIcon />
          <span>Quay lại</span>
        </button>
        <span className={badge.className}>{badge.label}</span>
      </div>

      <div className="app-detail-title-block">
        <Typography.Title id="app-detail-title" level={1} className="applications-title">
          {application.applicantName}
        </Typography.Title>
        <p className="applications-subtitle">
          Hồ sơ #{application.id.slice(0, 8).toUpperCase()} · Gửi {formatShortDateTime(application.submittedAt)}
        </p>
      </div>

      {approveMutation.isError && (
        <Alert type="error" showIcon title={getErrorMessage(approveMutation.error)} />
      )}

      <div className="app-detail-grid">
        <div className="app-detail-col">
          <div className="app-detail-card">
            <div className="app-detail-card-label">NGƯỜI ĐĂNG KÝ</div>
            <div className="app-detail-kv">
              <span className="app-detail-key">Số điện thoại</span>
              <span className="app-detail-val">{application.applicantPhone}</span>
            </div>
            <div className="app-detail-kv">
              <span className="app-detail-key">Email</span>
              <span className="app-detail-val">{application.applicantEmail}</span>
            </div>
            <div className="app-detail-kv">
              <span className="app-detail-key">Người xét duyệt</span>
              <span className="app-detail-val">{application.reviewerEmail ?? 'Chưa có'}</span>
            </div>
          </div>

          <div className="app-detail-card">
            <div className="app-detail-card-label">CƠ SỞ BAN ĐẦU</div>
            <div className="app-detail-facility-name">{application.facilityName}</div>
            <p className="app-detail-facility-text">{application.facilityAddress}</p>
            {application.facilityDescription && (
              <p className="app-detail-facility-text">{application.facilityDescription}</p>
            )}
            <div className="app-detail-photos">
              {Array.from({ length: photoSlots }).map((_, idx) => (
                <div key={idx} className="app-detail-photo-box" role="img" aria-label={`Ảnh cơ sở ${idx + 1}`}>
                  <ImagePlaceholderIcon />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="app-detail-col">
          <div className="app-detail-card">
            <div className="app-detail-card-head">
              <span className="app-detail-card-label">GIẤY TỜ XÁC MINH</span>
              <span className="app-detail-count-pill">{application.documents.length} tệp</span>
            </div>
            <div className="app-detail-doc-thumbs">
              {application.documents.map(doc => (
                <div key={doc.id} className="app-detail-doc-box" role="img" aria-label={doc.title}>
                  <ImagePlaceholderIcon />
                </div>
              ))}
            </div>
            <button
              type="button"
              className="app-detail-doc-link"
              onClick={() => navigate(`/admin/applications/${application.id}/documents`)}
            >
              <span>Xem {application.documents.length} tệp đã gửi</span>
              <ChevronRightSmallIcon />
            </button>
          </div>

          <div className="app-detail-card">
            <div className="app-detail-card-label">ĐIỀU KIỆN HIỂN THỊ CHO KHÁCH</div>
            <div className="app-detail-kv">
              <span className="app-detail-cond-key">Thông tin bắt buộc</span>
              <span className="app-detail-cond-met">Đã đủ</span>
            </div>
            <div className="app-detail-kv">
              <span className="app-detail-cond-key">Giờ hoạt động</span>
              <span className="app-detail-cond-unmet">Chưa thiết lập</span>
            </div>
            <div className="app-detail-kv">
              <span className="app-detail-cond-key">Sân nhận đặt kèm giá</span>
              <span className="app-detail-cond-unmet">Chưa có</span>
            </div>
          </div>

          <div className="applications-note" role="note">
            Nếu tạo cơ sở thất bại, hồ sơ giữ nguyên Chờ duyệt — không cấp quyền một phần.
          </div>

          {isPending && (
            <div className="app-detail-actions">
              <button
                type="button"
                className="app-detail-btn-reject"
                disabled={approveMutation.isPending}
                onClick={() => navigate(`/admin/applications/${application.id}/reject`)}
              >
                Từ chối
              </button>
              <button
                type="button"
                className="app-detail-btn-approve"
                disabled={approveMutation.isPending}
                onClick={() => approveMutation.mutate()}
              >
                <span>{approveMutation.isPending ? 'Đang duyệt…' : 'Chấp thuận'}</span>
                <ArrowRightIcon />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
