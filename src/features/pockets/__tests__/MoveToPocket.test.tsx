import { fireEvent, render, screen } from '@testing-library/react-native';

import { MoveToPocket } from '../MoveToPocket';

const pockets = [
  { id: 'food', name: 'Food', emoji: '🛒', color: 'green' },
  { id: 'snacks', name: 'Snacks', emoji: null, color: 'amber' },
];

async function show(p: Partial<React.ComponentProps<typeof MoveToPocket>> = {}) {
  const props = {
    pockets,
    currentId: 'snacks',
    merchant: 'Tesco' as string | null,
    targetId: 'food' as string | null,
    onTarget: jest.fn(),
    pastCount: 0,
    saving: false,
    error: null,
    onMove: jest.fn(),
    onNewPocket: jest.fn(),
    onCancel: jest.fn(),
    ...p,
  };
  await render(<MoveToPocket {...props} />);
  return props;
}
const press = (id: string) => fireEvent.press(screen.getByTestId(id));

describe('MoveToPocket', () => {
  it('lists pockets and marks where it is now', async () => {
    const p = await show({ targetId: null });
    expect(screen.getByText('Here now')).toBeTruthy();
    await press('move-pocket-food');
    expect(p.onTarget).toHaveBeenCalledWith('food');
  });
  it('moves every time by default, leaving past ones alone', async () => {
    const p = await show({ pastCount: 14 });
    await press('move-save');
    expect(p.onMove).toHaveBeenCalledWith({ everyTime: true, includePast: false });
  });
  it('moves past ones when asked', async () => {
    const p = await show({ pastCount: 14 });
    await fireEvent(screen.getByTestId('move-include-past'), 'valueChange', true);
    await press('move-save');
    expect(p.onMove).toHaveBeenCalledWith({ everyTime: true, includePast: true });
  });
  it('just this one drops the past ones too', async () => {
    const p = await show({ pastCount: 14 });
    await fireEvent(screen.getByTestId('move-include-past'), 'valueChange', true);
    await press('move-just-this');
    expect(screen.queryByTestId('move-include-past')).toBeNull();
    await press('move-save');
    expect(p.onMove).toHaveBeenCalledWith({ everyTime: false, includePast: false });
  });
  it('offers no past ones when there are none', async () => {
    await show();
    expect(screen.queryByTestId('move-include-past')).toBeNull();
  });
  it('with no merchant name, moves only this one', async () => {
    const p = await show({ merchant: null, pastCount: 3 });
    expect(screen.queryByTestId('move-every-time')).toBeNull();
    await press('move-save');
    expect(p.onMove).toHaveBeenCalledWith({ everyTime: false, includePast: false });
  });
});
