import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';

import { Sidebar } from './Sidebar';

afterEach(cleanup);

it('renders exactly the four admin navigation links', () => {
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
    ['Tài khoản', '/admin'],
  ]);
});
