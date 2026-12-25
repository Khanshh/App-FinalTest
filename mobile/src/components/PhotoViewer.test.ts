import { movePhoto } from './PhotoViewer';

it('zooms at the pinch midpoint, bounds drags and resets when pinched back', () => {
  const frame = { width: 300, height: 600 };
  const photo = { width: 1800, height: 1200 };
  const start = { x: 180, y: 300, span: 50 };
  const end = { ...start, span: 100 };
  const base = { x: 0, y: 0, scale: 1 };
  const zoomed = movePhoto(base, start, end, frame, photo);
  expect(zoomed).toEqual({ scale: 2, x: -30, y: 0 });
  const finger = { ...end, span: 0 };
  const dragged = movePhoto(zoomed, finger, { ...finger, x: 620, y: 450 }, frame, photo);
  expect(dragged).toEqual({ scale: 2, x: 150, y: 0 });
  expect(movePhoto(dragged, end, start, frame, photo)).toEqual(base);
});
