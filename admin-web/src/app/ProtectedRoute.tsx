import { Navigate, Outlet } from 'react-router-dom';

import { useSession } from '../features/auth/SessionProvider';

export function ProtectedRoute() {
  const { status } = useSession();
  if (status === 'authenticated') return <Outlet />;
  if (status === 'signingIn' || status === 'verifying') {
    return <p role="status">Đang xác minh quyền quản trị…</p>;
  }
  return <Navigate to="/login" replace />;
}
