import { fireEvent, render, screen } from '@testing-library/react-native';
import { env } from '@/config/env';
import { CourtPhoto } from './CourtPhoto';

const id = '86401d95-72e8-46f1-845b-73b122441fa6';
const url = '/api/v1/venues/courts/' + id + '/images/' + id;

it('shows the entire public photo and never substitutes a stock or private photo', async () => {
  const view = await render(<CourtPhoto wide name="A" />);
  expect(screen.getByText('Chưa có ảnh sân')).toBeTruthy();
  expect(screen.queryByLabelText('Ảnh sân A')).toBeNull();
  await view.rerender(<CourtPhoto wide name="A" url={'/api/v1/media/' + id} />);
  expect(screen.queryByLabelText('Ảnh sân A')).toBeNull();
  await view.rerender(<CourtPhoto wide name="A" url={url} />);
  const image = screen.getByLabelText('Ảnh sân A');
  expect(image.props.source).toEqual({ uri: env.apiUrl + url.slice('/api/v1'.length) });
  expect(image.props.resizeMode).toBe('contain');
  await fireEvent(image, 'error');
  expect(screen.getByText('Không tải được ảnh sân')).toBeTruthy();
  expect(screen.queryByLabelText('Ảnh sân A')).toBeNull();
  await view.rerender(<CourtPhoto wide name="A" url={url.replace(/fa6$/, 'fa7')} />);
  expect(screen.getByLabelText('Ảnh sân A')).toBeTruthy();
});
