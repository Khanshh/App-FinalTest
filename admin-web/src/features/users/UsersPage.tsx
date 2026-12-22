import { useQuery } from '@tanstack/react-query';
import { Alert, Spin, Typography } from 'antd';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { getErrorMessage } from '../../lib/format';
import { useSession } from '../auth/SessionProvider';
import { listUsers } from './api';
import './users.css';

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

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M6.863 1.344q-.047 .015-.269 .031-.656 .082-1.328 .332-.672 .246-1.25 .629-.45 .305-.856 .699-.406 .391-.711 .805-.738 1.055-.992 2.32-.066 .32-.09 .527-.023 .208-.023 .657 0 .496 .031 .777 .031 .277 .145 .68 .222 .863 .687 1.64 .465 .774 1.106 1.352 .464 .414 .933 .687 .473 .274 1.051 .497 1.215 .449 2.535 .336 1.32-.114 2.457-.754 .145-.079 .383-.239 .238-.16 .336-.242l.062-.062 1.266 1.265q1.281 1.262 1.375 1.321 .098 .054 .273 .054 .176 0 .27-.039 .098-.043 .207-.152 .113-.113 .152-.207 .043-.098 .043-.274 0-.175-.058-.269-.055-.098-1.317-1.379l-1.265-1.266 .062-.078q.067-.062 .227-.289 .941-1.406 1.019-3.094 .082-1.687-.73-3.16-.61-1.105-1.625-1.879-1.016-.777-2.235-1.066-.336-.078-.617-.109-.277-.036-.691-.051-.496 0-.563 0zM7.711 2.687q.434 .016 .906 .161 .473 .144 .903 .367 .847 .449 1.472 1.234 .625 .781 .864 1.711 .082 .32 .105 .57 .023 .247 .023 .582 0 .801-.222 1.489-.449 1.328-1.531 2.183-1.079 .856-2.469 1-.227 .016-.563 .008-.336-.008-.558-.039-.61-.098-1.188-.351-.574-.258-1.07-.641-.16-.145-.403-.391-.238-.25-.378-.425-.657-.879-.848-1.938-.098-.496-.074-1.039 .023-.543 .136-1.023 .336-1.313 1.36-2.239 1.023-.929 2.351-1.172 .207-.031 .481-.047 .273-.015 .398-.015z"
        fill="currentColor"
      />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg className="users-chevron" width="16" height="16" viewBox="0 0 15 15" aria-hidden="true">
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
  return (last[0] ?? 'U').toUpperCase();
}

export function UsersPage() {
  const navigate = useNavigate();
  const { getAccessToken } = useSession();
  const [queryText, setQueryText] = useState('');

  const query = useQuery({
    queryKey: ['admin', 'users', queryText.trim()],
    queryFn: async ({ signal }) => listUsers(await getAccessToken(), queryText, signal),
  });

  const users = query.data?.items ?? [];
  const total = query.data?.total ?? 0;

  return (
    <section className="users-page" aria-labelledby="users-title">
      <div className="users-header">
        <div>
          <Typography.Title id="users-title" level={1} className="users-title">
            Người dùng
          </Typography.Title>
          <p className="users-subtitle">{total} tài khoản</p>
        </div>
        <div className="users-admin-chip">
          <ShieldCheckIcon />
          <span>Admin</span>
        </div>
      </div>

      <div className="users-toolbar">
        <label className="users-search">
          <SearchIcon />
          <input
            type="search"
            className="users-search-input"
            placeholder="Tìm theo tên, email, SĐT"
            aria-label="Tìm theo tên, email, SĐT"
            value={queryText}
            onChange={e => setQueryText(e.target.value)}
          />
        </label>
      </div>

      {query.isError && <Alert type="error" showIcon title={getErrorMessage(query.error)} />}

      {query.isPending ? (
        <Spin />
      ) : (
        <div className="users-grid">
          {users.length > 0 && (
            <div className="directory-head" aria-hidden="true">
              <span>Người dùng</span><span>Lịch đặt</span><span>Vai trò</span>
            </div>
          )}
          {users.length === 0 ? (
            <div className="users-empty">Không tìm thấy người dùng phù hợp.</div>
          ) : (
            users.map(user => (
              <button
                key={user.id}
                type="button"
                className="users-card-row"
                onClick={() => navigate(`/admin/users/${user.id}`)}
              >
                <span className="users-avatar" aria-hidden="true">
                  {getInitial(user.name)}
                </span>
                <span className="users-name">{user.name}</span>
                <span className="users-meta">{user.bookingCount} lượt đặt</span>
                <span
                  className={
                    user.isOwner
                      ? 'users-badge users-badge-owner'
                      : 'users-badge users-badge-customer'
                  }
                >
                  {user.roles.includes('ADMIN') ? 'Admin' : user.isOwner ? 'Chủ sân' : 'Khách'}
                </span>
                <ChevronRightIcon />
              </button>
            ))
          )}
        </div>
      )}

      <div className="users-note" role="note">
        Admin chỉ tra cứu tài khoản và lịch sử đặt. MVP chưa có khóa tài khoản hay đổi vai trò.
      </div>
    </section>
  );
}
