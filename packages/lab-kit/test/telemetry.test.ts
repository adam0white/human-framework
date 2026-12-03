import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setTelemetryOff, TELEMETRY_NOTICE, telemetryNotice, telemetryToggle } from '../src/telemetry.ts';

const { claim } = vi.hoisted(() => ({ claim: vi.fn() }));
vi.mock('@adam0white/lab-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@adam0white/lab-client')>()),
  claimLabNotice: claim,
}));
beforeEach(() => {
  claim.mockReset().mockResolvedValue(true);
});
afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  vi.unstubAllGlobals();
});
function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}
it('shows one compact disclosure without another control and retains Recording off', async () => {
  const storage = memoryStorage();
  const notice = telemetryNotice(storage);
  expect(notice?.textContent).toBe(
    'We record and link play across games on this device; switch Recording off in the menu.',
  );
  expect(notice?.textContent).toBe(TELEMETRY_NOTICE);
  expect(notice?.querySelector('button,input,a')).toBeNull();
  expect(telemetryNotice(storage)).toBeNull();
  await vi.waitFor(() => expect(notice?.style.visibility).toBe('visible'));
  let on = true;
  const label = telemetryToggle({
    get telemetryOn() {
      return on;
    },
    setTelemetryOff: (off) => {
      on = !off;
    },
  });
  const input = label.querySelector('input');
  expect(input?.checked).toBe(true);
  if (input) {
    input.checked = false;
    input.dispatchEvent(new Event('change'));
  }
  expect(on).toBe(false);
  expect(input?.checked).toBe(false);
});
it('removes the same mounted node when the asynchronous shared claim is already taken', async () => {
  let reply: ((show: boolean) => void) | undefined;
  claim.mockImplementation(
    () =>
      new Promise<boolean>((resolve) => {
        reply = resolve;
      }),
  );
  const notice = telemetryNotice(memoryStorage());
  if (!notice) throw Error('Missing first disclosure');
  document.body.append(notice);
  expect(notice.style.visibility).toBe('hidden');
  await vi.waitFor(() => expect(reply).toBeDefined());
  reply?.(false);
  await vi.waitFor(() => expect(notice.isConnected).toBe(false));
  expect(document.querySelector('.lk-telemetry-notice')).toBeNull();
});
it('keeps the same readable node and once-origin fallback if the central claim fails', async () => {
  claim.mockRejectedValue(new Error('Blocked frame'));
  const storage = memoryStorage();
  const notice = telemetryNotice(storage);
  if (!notice) throw Error('Missing fallback disclosure');
  document.body.append(notice);
  await vi.waitFor(() => expect(notice.style.visibility).toBe('visible'));
  expect(document.querySelector('.lk-telemetry-notice')).toBe(notice);
  expect(telemetryNotice(storage)).toBeNull();
});
it('shows an informational preserving notice without claiming local or central notice state', async () => {
  const setItem = vi.fn();
  const storage = { getItem: () => '1', setItem };
  const notice = telemetryNotice(storage, { preservation: 'preserve' });
  expect(notice?.textContent).toBe(TELEMETRY_NOTICE);
  expect(notice?.style.visibility).toBe('visible');
  await Promise.resolve();
  expect(setItem).not.toHaveBeenCalled();
  expect(claim).not.toHaveBeenCalled();
});
it('lets clicks reach controls first and leaves on a click after it has been seen, with Recording unchanged', async () => {
  const notice = telemetryNotice(memoryStorage());
  if (!notice) throw Error('Missing disclosure');
  const control = document.createElement('button');
  let pressed = 0;
  control.addEventListener('click', () => pressed++);
  document.body.append(control, notice);
  expect(notice.style.pointerEvents).toBe('none');
  await vi.waitFor(() => expect(notice.style.visibility).toBe('visible'));
  control.click();
  await new Promise(requestAnimationFrame);
  expect(notice.isConnected).toBe(true);
  const now = performance.now();
  vi.spyOn(performance, 'now').mockReturnValue(now + 4000);
  control.click();
  expect(notice.isConnected).toBe(true);
  await new Promise(requestAnimationFrame);
  expect(pressed).toBe(2);
  expect(notice.isConnected).toBe(false);
  vi.restoreAllMocks();
});
it.each([
  ['Global Privacy Control', () => vi.stubGlobal('navigator', { ...navigator, globalPrivacyControl: true })],
  ['Do Not Track', () => vi.stubGlobal('navigator', { ...navigator, doNotTrack: '1' })],
  ['the stored Recording switch', () => localStorage.setItem('hf-lab-recording-off', '1')],
])(
  'shows no recording claim when %s has recording off, and keeps the once flag for later',
  async (_, off) => {
    off();
    const setItem = vi.fn();
    const storage = { getItem: () => null, setItem };
    expect(telemetryNotice(storage)).toBeNull();
    expect(telemetryNotice(storage, { preservation: 'preserve' })).toBeNull();
    await Promise.resolve();
    expect(setItem).not.toHaveBeenCalled();
    expect(claim).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    localStorage.clear();
    const later = telemetryNotice(memoryStorage());
    expect(later?.textContent).toBe(TELEMETRY_NOTICE);
  },
);
it('reads the same off flag the lab client writes when its Recording switch turns off', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise(() => {})),
  );
  const { createLab } = await import('@adam0white/lab-client');
  const lab = createLab({ game: 'notice-test' });
  setTelemetryOff(lab, true);
  expect(telemetryNotice(memoryStorage())).toBeNull();
  setTelemetryOff(lab, false);
  expect(telemetryNotice(memoryStorage())?.textContent).toBe(TELEMETRY_NOTICE);
  lab.dispose();
});
