import { fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { FeedbackState } from './FeedbackState';

it('lets the user retry after an error', async () => {
  const onRetry = jest.fn();
  await render(<PaperProvider><FeedbackState kind="error" message="Mất kết nối" onRetry={onRetry} /></PaperProvider>);
  expect(screen.getByText('Mất kết nối')).toBeTruthy();
  await fireEvent.press(screen.getByText('Thử lại'));
  expect(onRetry).toHaveBeenCalledTimes(1);
});
