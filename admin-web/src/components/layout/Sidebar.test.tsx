import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';

import { Sidebar } from './Sidebar';

afterEach(cleanup);

it('renders the admin navigation links including revenue', () => {
  render(
    <MemoryRouter>
      <Sidebar />
    </MemoryRouter>,
  );

  const links = screen.getAllByRole('link');
  expect(links.map(link => [link.textContent, link.getAttribute('href')])).toEqual([
    ['Duyệt hồ sơ', '/admin/applications'],
    ['Chủ sân', '/admin/owners'],
    ['Người dùng', '/admin/users'],
    ['Doanh thu', '/admin/revenue'],
    ['Hỗ trợ', '/admin/support'],
    ['Tài khoản', '/admin'],
  ]);
});
