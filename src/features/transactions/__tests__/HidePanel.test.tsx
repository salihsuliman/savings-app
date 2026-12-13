import { fireEvent, render, screen } from '@testing-library/react-native';

import { HidePanel, ShowPanel } from '../HidePanel';

const press = (id: string) => fireEvent.press(screen.getByTestId(id));

async function hide(p: Partial<React.ComponentProps<typeof HidePanel>> = {}) {
  const props = {
    merchant: 'American Express' as string | null,
    pastCount: 0,
    pastByDefault: false,
    saving: false,
    error: null,
    onHide: jest.fn(),
    onCancel: jest.fn(),
    ...p,
  };
  await render(<HidePanel {...props} />);
  return props;
}

describe('hiding', () => {
  it('hides every one like it by default', async () => {
    const p = await hide();
    await press('hide-save');
    expect(p.onHide).toHaveBeenCalledWith({ everyTime: true, includePast: false });
  });
  it('can hide just the one', async () => {
    const p = await hide({ pastCount: 11, pastByDefault: true });
    await press('hide-just-this');
    expect(screen.queryByTestId('hide-include-past')).toBeNull();
    await press('hide-save');
    expect(p.onHide).toHaveBeenCalledWith({ everyTime: false, includePast: false });
  });
  it('takes the others already here along, when they start off included', async () => {
    const p = await hide({ pastCount: 11, pastByDefault: true });
    await press('hide-save');
    expect(p.onHide).toHaveBeenCalledWith({ everyTime: true, includePast: true });
  });
  it('with no name to remember, hides only this one', async () => {
    const p = await hide({ merchant: null, pastCount: 3, pastByDefault: true });
    expect(screen.queryByTestId('hide-every-time')).toBeNull();
    await press('hide-save');
    expect(p.onHide).toHaveBeenCalledWith({ everyTime: false, includePast: false });
  });
});

describe('bringing back', () => {
  it('brings back just the one by default, or all of them', async () => {
    const onShow = jest.fn();
    await render(
      <ShowPanel
        merchant="American Express"
        saving={false}
        error={null}
        onShow={onShow}
        onCancel={jest.fn()}
      />,
    );
    await press('show-save');
    expect(onShow).toHaveBeenLastCalledWith(false);
    await press('show-all');
    await press('show-save');
    expect(onShow).toHaveBeenLastCalledWith(true);
  });
});
