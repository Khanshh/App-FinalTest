import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Spin, Typography } from 'antd';
import { Fragment, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { http } from '../../lib/http';
import { getErrorMessage } from '../../lib/format';
import { useSession } from '../auth/SessionProvider';
import { approveApplication, getApplicationDetail, markDocumentViewed } from './api';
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

function ImageIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 15 15" aria-hidden="true">
      <path
        d="M2.791 1.289q-.542 .092-.942 .469-.395 .373-.545 .926-.03 .092-.03 .766l-.014 4.05 .014 4.05q0 .674 .03 .766 .15 .523 .501 .879 .356 .351 .879 .501 .092 .03 .766 .03l4.05 .014 4.05-.014q.674 0 .766-.03 .523-.15 .875-.501 .355-.356 .505-.879 .03-.092 .03-.766l.014-4.05-.014-4.05q0-.674-.03-.766-.135-.523-.49-.875-.352-.355-.861-.505l-.15-.044h-4.636q-4.648 0-4.768 .029zM12.122 2.549q.223 .106 .329 .329l.044 .107 .015 4.874-.495-.48q-.494-.494-.659-.6-.285-.195-.571-.268-.179-.047-.45-.047-.271 0-.466 .047-.358 .073-.688 .33-.121 .088-2.911 2.878l-2.791 2.791h-.179q-.238 0-.367-.044-.128-.048-.249-.15-.073-.077-.135-.194l-.044-.107v-9.03l.044-.107q.077-.15 .201-.245 .128-.099 .279-.128 .091 0 4.53 0h4.456zM5.325 3.779q-.388 .063-.744 .304-.351 .238-.56 .568-.286 .494-.264 1.044 .022 .545 .337 1.003 .315 .458 .843 .667 .465 .179 .959 .113 .494-.07 .883-.377 .391-.308 .586-.769 .135-.348 .135-.707 0-.359-.135-.688-.195-.466-.579-.773-.381-.308-.875-.385-.301-.044-.586 0zM5.896 5.068q.194 .092 .286 .286 .029 .062 .044 .106 .014 .044 .014 .165 0 .121-.014 .165-.015 .044-.044 .106-.107 .194-.286 .3-.092 .044-.271 .044-.179 0-.271-.044-.179-.106-.286-.3-.029-.062-.044-.106-.014-.044-.014-.165 0-.121 .014-.165 .015-.044 .044-.106 .121-.238 .392-.33 .044-.014 .194-.007 .15 .007 .242 .051zM10.576 7.756q.088 .044 1.004 .974l.93 .916-.015 2.369-.044 .107q-.15 .296-.465 .358-.106 .03-3.42 .03h-3.3l2.326-2.34q2.34-2.34 2.398-2.37 .121-.077 .286-.084 .165-.007 .3 .04z"
        fill="currentColor"
      />
    </svg>
  );
}

function FileTextIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 15 15" aria-hidden="true">
      <path
        d="M3.571 .645q-.63 .043-1.095 .479-.465 .436-.572 1.066-.029 .179-.029 5.31 0 5.131 .029 5.31 .107 .571 .502 .993 .399 .417 .97 .538 .118 .014 .718 .029h3.406 3.406q.6-.015 .718-.029 .571-.121 .966-.538 .4-.422 .506-.993 .029-.179 .029-4.072 0-3.893-.029-4.072-.092-.557-.436-.989-.121-.15-1.337-1.366-.959-.945-1.186-1.146-.224-.206-.447-.312-.33-.165-.721-.208-.151-.03-2.67-.03-2.52 0-2.728 .03zM8.13 3.241v1.362l.044 .15q.091 .242 .264 .436 .172 .194 .38 .3 .151 .077 .242 .092 .136 .029 .436 .044h2.369v6.555q0 .465-.04 .557-.037 .088-.128 .187-.088 .095-.176 .142l-.106 .044h-7.83l-.106-.044q-.088-.047-.179-.142-.088-.099-.129-.187-.036-.092-.036-.751v-4.486-4.486q0-.659 .029-.733 .062-.135 .18-.249 .12-.113 .256-.142 .091-.015 2.296-.015h2.219zM10.499 3.256l1.11 1.109h-2.234v-1.109q0-1.11 0-1.125zM4.801 5.039q-.198 .062-.311 .227-.11 .165-.11 .359 0 .256 .194 .45 .092 .088 .165 .121 .077 .03 .271 .044 .135 0 .615 0 .48 0 .615 0 .194-.014 .268-.044 .077-.033 .168-.121 .194-.194 .194-.45 0-.256-.179-.436-.077-.073-.18-.135l-.091-.044h-.78q-.78 0-.839 .029zM4.845 7.515q-.15 .044-.286 .179-.179 .165-.186 .399-.008 .231 .135 .414 .143 .18 .381 .223 .106 .03 2.611 .03 2.505 0 2.611-.03 .253-.043 .396-.252 .142-.213 .099-.469-.015-.103-.055-.176-.037-.077-.121-.15-.081-.077-.169-.124l-.106-.044-2.611-.015q-2.626 0-2.699 .015zM4.904 10.005q-.315 .058-.458 .344-.139 .286-.008 .571 .048 .074 .129 .151 .084 .073 .172 .12l.106 .044h5.31l.106-.044q.088-.047 .169-.12 .084-.077 .121-.151 .04-.076 .055-.194 .043-.212-.055-.392-.096-.179-.304-.285l-.107-.044h-2.581q-2.564 0-2.655 0z"
        fill="#6d7a75"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path
        d="M9.841 2.531q-.062 .012-.111 .05-.047 .035-2.637 2.628l-2.593 2.578-1.104-1.104q-1.105-1.102-1.184-1.137-.076-.038-.191-.038-.114 0-.199 .032-.082 .029-.161 .097-.076 .064-.114 .146-.024 .062-.029 .097-.006 .035-.006 .12v.035q-.012 .097 .035 .17 .061 .094 .313 .346 .167 .181 .829 .841l1.284 1.271q.24 .229 .334 .29 .061 .047 .158 .035l.082 .012q.061 0 .12-.023 .073-.062 .275-.247 .205-.187 .686-.653l1.957-1.957q1.787-1.799 2.314-2.326 .528-.53 .554-.589 .035-.073 .035-.205 0-.085-.006-.12-.005-.035-.029-.097-.038-.07-.117-.14-.076-.074-.155-.103-.076-.032-.179-.032-.103 0-.161 .023z"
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

function DocumentPhoto({ application, document, title }: {
  application: string; document: string; title: string;
}) {
  const { getAccessToken } = useSession();
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    async function load() {
      const token = await getAccessToken();
      const { data } = await http.get<Blob>(
        `/admin/applications/${application}/documents/${document}/image`,
        { headers: { Authorization: 'Bearer ' + token }, responseType: 'blob', signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(data);
      setUrl(objectUrl);
    }
    void load().catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [application, document, getAccessToken]);
  if (failed) return <Alert type="warning" title="Không tải được ảnh hồ sơ." />;
  if (!url) return <Spin />;
  return <a href={url} target="_blank" rel="noreferrer">
    <img alt={title} src={url} style={{ maxWidth: '100%', maxHeight: 255, objectFit: 'contain' }}
      onError={() => setFailed(true)} />
  </a>;
}

export function ApplicationDocumentsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { getAccessToken } = useSession();

  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [verified, setVerified] = useState(true);

  const query = useQuery({
    queryKey: ['admin', 'applications', id],
    enabled: Boolean(id),
    queryFn: async ({ signal }) => getApplicationDetail(await getAccessToken(), id, signal),
  });

  const viewMutation = useMutation({
    mutationFn: async (docId: string) => markDocumentViewed(await getAccessToken(), id, docId),
    onSuccess: updatedDoc => {
      queryClient.setQueryData(['admin', 'applications', id], (old: typeof query.data) =>
        old
          ? {
              ...old,
              documents: old.documents.map(doc => (doc.id === updatedDoc.id ? updatedDoc : doc)),
            }
          : old,
      );
    },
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
          onClick={() => navigate(`/admin/applications/${id}`)}
        >
          <ArrowLeftIcon />
          <span>Quay lại</span>
        </button>
        <Alert type="error" showIcon title={getErrorMessage(query.error)} />
      </section>
    );
  }

  const application = query.data;
  const docs = application.documents;
  const selectedDoc = docs.find(doc => doc.id === selectedDocId) ?? docs[0];
  const isPending = application.status === 'PENDING';

  const handleSelectDoc = (docId: string, alreadyViewed: boolean) => {
    setSelectedDocId(docId);
    if (!alreadyViewed) {
      viewMutation.mutate(docId);
    }
  };

  return (
    <section className="app-detail-page" aria-labelledby="app-docs-title">
      <div className="app-detail-topbar">
        <button
          type="button"
          className="app-detail-back"
          onClick={() => navigate(`/admin/applications/${application.id}`)}
        >
          <ArrowLeftIcon />
          <span>Quay lại</span>
        </button>
        <span className="applications-badge applications-badge-pending">
          {docs.length} tệp
        </span>
      </div>

      <div className="app-detail-title-block">
        <Typography.Title id="app-docs-title" level={1} className="applications-title">
          Giấy tờ xác minh
        </Typography.Title>
        <p className="applications-subtitle">
          {application.applicantName} · Hồ sơ #{application.id.slice(0, 8).toUpperCase()}
        </p>
      </div>

      {approveMutation.isError && (
        <Alert type="error" showIcon title={getErrorMessage(approveMutation.error)} />
      )}

      {selectedDoc ? (
        <div className="app-docs-grid">
          <div className="app-docs-preview-col">
            <div className="app-docs-preview">
              {selectedDoc.fileUrl?.startsWith('/api/v1/media/') ? (
                <DocumentPhoto key={selectedDoc.id} application={id} document={selectedDoc.id} title={selectedDoc.title} />
              ) : <span className="app-docs-preview-icon"><ImageIcon size={34} /></span>}
              <span className="app-docs-preview-caption">{selectedDoc.title}</span>
              <span className="app-docs-preview-meta">{selectedDoc.fileMeta}</span>
            </div>

            <div className="app-docs-thumb-row">
              {docs.map(doc => {
                const active = doc.id === selectedDoc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    aria-label={doc.title}
                    aria-pressed={active}
                    className={active ? 'app-docs-thumb app-docs-thumb-active' : 'app-docs-thumb'}
                    onClick={() => handleSelectDoc(doc.id, doc.viewedByAdmin)}
                  >
                    <ImageIcon size={16} />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="app-detail-col">
            <div className="applications-card">
              <div className="applications-section-header">
                <h2 className="applications-section-title">Danh sách tệp</h2>
              </div>
              <div className="applications-list">
                {docs.map((doc, index) => (
                  <Fragment key={doc.id}>
                    {index > 0 && <div className="applications-divider" />}
                    <button
                      type="button"
                      className="app-docs-file-row"
                      onClick={() => handleSelectDoc(doc.id, doc.viewedByAdmin)}
                    >
                      <span className="app-docs-file-icon">
                        <FileTextIcon />
                      </span>
                      <span className="app-docs-file-info">
                        <span className="app-docs-file-name">{doc.title}</span>
                        <span className="app-docs-file-meta">{doc.fileMeta}</span>
                      </span>
                      <span
                        className={
                          doc.viewedByAdmin
                            ? 'applications-badge applications-badge-pending'
                            : 'applications-badge applications-badge-rejected'
                        }
                      >
                        {doc.viewedByAdmin ? 'Đã xem' : 'Chưa xem'}
                      </span>
                    </button>
                  </Fragment>
                ))}
              </div>
            </div>

            <button
              type="button"
              role="checkbox"
              aria-checked={verified}
              className="app-docs-check-banner"
              onClick={() => setVerified(prev => !prev)}
            >
              <span
                className={
                  verified ? 'app-docs-checkbox app-docs-checkbox-checked' : 'app-docs-checkbox'
                }
                aria-hidden="true"
              >
                {verified && <CheckIcon />}
              </span>
              <span className="app-docs-check-text">
                Đã đối chiếu giấy tờ với thông tin hồ sơ
              </span>
            </button>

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
      ) : (
        <div className="applications-card">Hồ sơ này chưa có tệp đính kèm.</div>
      )}
    </section>
  );
}
