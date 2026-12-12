import { Button, Space, Typography } from 'antd';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { LoginPage } from '../features/auth/LoginPage';
import { useSession } from '../features/auth/SessionProvider';
import { ProtectedRoute } from './ProtectedRoute';

function VerifiedSession() {
  const { signOut } = useSession();
  return (
    <main>
      <Space vertical>
        <Typography.Text role="status">Đã xác minh quyền quản trị.</Typography.Text>
        <Button onClick={() => void signOut()}>Đăng xuất</Button>
      </Space>
    </main>
  );
}

export function AppRouter() {
  const { status } = useSession();
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={
          status === 'authenticated' ? <Navigate to="/admin" replace /> : <LoginPage />
        } />
        <Route path="/admin" element={<ProtectedRoute />}>
          <Route index element={<VerifiedSession />} />
        </Route>
        <Route path="*" element={<Navigate to={status === 'authenticated' ? '/admin' : '/login'} replace />} />
      </Routes>
    </BrowserRouter>
  );
}
