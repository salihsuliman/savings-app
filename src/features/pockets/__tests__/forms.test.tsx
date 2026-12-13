/**
 * The create and edit screens, compiled by the React Compiler as they are on the phone. A
 * handler that assumed there was already a pocket once crashed every "new pocket".
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';

import BucketForm from '@/app/bucket-form';
import PocketForm from '@/app/pocket-form';

const mockSave = jest.fn();
const mockPocket = {
  id: 'p1',
  name: 'Food',
  emoji: '🛒',
  color: 'green',
  description: null,
  monthly_budget: 400,
  is_system: false,
  in_total: true,
  sort_order: 1,
  archived_at: null,
};
const mockBucket = {
  id: 'b1',
  name: 'Holiday',
  emoji: '🏝️',
  color: 'teal',
  target_amount: 2000,
  linked_account_id: null,
  sort_order: 1,
  archived_at: null,
  account: null,
};

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: jest.fn(),
}));
jest.mock('@/features/pockets/queries', () => ({
  usePockets: () => ({ isPending: false, isError: false, data: [mockPocket] }),
  useSavePocket: () => ({ isPending: false, isError: false, mutate: mockSave }),
  useArchivePocket: () => ({ isPending: false, isError: false, mutate: jest.fn() }),
  usePocketRules: () => ({ data: [{ id: 'r1', match_key: 'tesco', kind: 'spend' }] }),
  useDeleteRule: () => ({ isPending: false, isError: false, mutate: jest.fn() }),
}));
jest.mock('@/features/savings/queries', () => ({
  useBuckets: () => ({ isPending: false, isError: false, data: [mockBucket] }),
  useLinkableAccounts: () => ({ isPending: false, isError: false, data: [] }),
  useSaveBucket: () => ({ isPending: false, isError: false, mutate: mockSave }),
}));
jest.mock('@/lib/haptics', () => ({ hapticSuccess: jest.fn(), hapticTick: jest.fn() }));

const open = (params: object) => (useLocalSearchParams as jest.Mock).mockReturnValue(params);
beforeEach(() => mockSave.mockClear());

it('runs compiled by the React Compiler', () => {
  expect(PocketForm.toString()).toMatch(/_c\(|memo_cache|\$\[0\]/);
});

it('opens a new pocket, and saves it', async () => {
  open({});
  await render(<PocketForm />);
  expect(screen.queryByTestId('pocket-archive')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('pocket-name'), 'Rent');
  await fireEvent.press(screen.getByTestId('pocket-save'));
  expect(mockSave.mock.calls[0][0]).toMatchObject({ id: null, values: { name: 'Rent' } });
});

it('opens an existing pocket, with archive', async () => {
  open({ id: 'p1' });
  await render(<PocketForm />);
  // What goes here every time lives in the pocket's settings now.
  expect(screen.getByText('Tesco')).toBeTruthy();
  expect(screen.getByTestId('pocket-name').props.value).toBe('Food');
  expect(screen.getByTestId('pocket-archive')).toBeTruthy();
});

it('opens a new savings bucket, and saves it', async () => {
  open({});
  await render(<BucketForm />);
  expect(screen.queryByTestId('bucket-archive')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('bucket-name'), 'Bike');
  await fireEvent.changeText(screen.getByTestId('bucket-target'), '600');
  await fireEvent.press(screen.getByTestId('bucket-save'));
  expect(mockSave.mock.calls[0][0]).toMatchObject({
    id: null,
    values: { name: 'Bike', target_amount: 600, linked_account_id: null },
  });
});

it('opens an existing bucket, with archive', async () => {
  open({ id: 'b1' });
  await render(<BucketForm />);
  expect(screen.getByTestId('bucket-archive')).toBeTruthy();
});
