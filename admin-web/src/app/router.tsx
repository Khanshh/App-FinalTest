import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { AdminLayout } from '../components/layout/AdminLayout';
import { ApplicationApprovedPage } from '../features/applications/ApplicationApprovedPage';
import { ApplicationDetailPage } from '../features/applications/ApplicationDetailPage';
import { ApplicationDocumentsPage } from '../features/applications/ApplicationDocumentsPage';
import { ApplicationRejectPage } from '../features/applications/ApplicationRejectPage';
import { ApplicationsPage } from '../features/applications/ApplicationsPage';
import { LoginPage } from '../features/auth/LoginPage';
import { useSession } from '../features/auth/SessionProvider';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { RevenuePage } from '../features/revenue/RevenuePage';
import { OwnerDetailPage } from '../features/owners/OwnerDetailPage';
import { OwnersPage } from '../features/owners/OwnersPage';
import { UserDetailPage } from '../features/users/UserDetailPage';
import { UsersPage } from '../features/users/UsersPage';
import { SupportPage } from '../features/support/SupportPage';
import { ProtectedRoute } from './ProtectedRoute';

export function AppRouter() {
  const { status } = useSession();
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={
          status === 'authenticated' ? <Navigate to="/admin" replace /> : <LoginPage />
        } />
        <Route path="/admin" element={<ProtectedRoute />}>
          <Route element={<AdminLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="revenue" element={<RevenuePage />} />
            <Route path="support" element={<SupportPage />} />
            <Route path="applications" element={<ApplicationsPage />} />
            <Route path="applications/:id" element={<ApplicationDetailPage />} />
            <Route path="applications/:id/documents" element={<ApplicationDocumentsPage />} />
            <Route path="applications/:id/reject" element={<ApplicationRejectPage />} />
            <Route path="applications/:id/approved" element={<ApplicationApprovedPage />} />
            <Route path="owners" element={<OwnersPage />} />
            <Route path="owners/:id" element={<OwnerDetailPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="users/:id" element={<UserDetailPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to={status === 'authenticated' ? '/admin' : '/login'} replace />} />
      </Routes>
    </BrowserRouter>
  );
}
