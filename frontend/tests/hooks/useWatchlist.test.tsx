import { renderHook, act, waitFor } from '@testing-library/react';
import { useWatchlist } from '@/lib/hooks/useWatchlist';
import { AuthProvider } from '@/components/auth/AuthProvider';

const mockGetGuestSet = jest.fn();
const mockApiListWatchlist = jest.fn();
const mockApiMe = jest.fn();

jest.mock('@/lib/guestWatchlist', () => ({
  GUEST_KEY: 'guest_watchlist',
  getGuestSet: () => mockGetGuestSet(),
}));

jest.mock('@/lib/watchlist', () => ({
  apiListWatchlist: (...args: unknown[]) => mockApiListWatchlist(...args),
}));

// useWatchlist now reads who's signed in from AuthProvider (useAuth), which
// calls apiMe() on mount to decide guest vs. authed — see AuthProvider.tsx.
jest.mock('@/lib/auth', () => ({
  apiMe: (...args: unknown[]) => mockApiMe(...args),
}));

function renderUseWatchlist() {
  return renderHook(() => useWatchlist(), { wrapper: AuthProvider });
}

describe('useWatchlist', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetGuestSet.mockReturnValue(new Set<number>());
    mockApiListWatchlist.mockRejectedValue(new Error('Not authed'));
    // Default: guest (AuthProvider's refresh() resolves to no user).
    mockApiMe.mockResolvedValue({ user: null });
  });

  test('initializes from guest storage', async () => {
    mockGetGuestSet.mockReturnValue(new Set([1, 2, 3]));

    const { result } = renderUseWatchlist();

    await waitFor(() => {
      expect(mockGetGuestSet).toHaveBeenCalled();
    });

    expect(result.current.savedIds).toEqual(new Set([1, 2, 3]));
  });

  test('loads authenticated watchlist and replaces guest set', async () => {
    mockApiMe.mockResolvedValue({ user: { uid: 1 } });
    mockGetGuestSet.mockReturnValue(new Set([99]));
    mockApiListWatchlist.mockResolvedValue({
      items: [{ screening_id: 10 }, { screening_id: 20 }],
    });

    const { result } = renderUseWatchlist();

    await waitFor(() => {
      expect(result.current.savedIds.has(10)).toBe(true);
    });

    expect(result.current.savedIds.has(20)).toBe(true);
    expect(result.current.savedIds.has(99)).toBe(false);
  });

  test('keeps current marks (does not crash) when the authed fetch fails', async () => {
    // Signed-in users never read guest storage (see useWatchlist.ts), so a
    // failed fetch here just leaves savedIds empty — it has nothing to fall
    // back to, by design; a toggle surfaces the real error instead.
    mockApiMe.mockResolvedValue({ user: { uid: 1 } });
    mockGetGuestSet.mockReturnValue(new Set([5]));
    mockApiListWatchlist.mockRejectedValue(new Error('401'));

    const { result } = renderUseWatchlist();

    await waitFor(() => {
      expect(mockApiListWatchlist).toHaveBeenCalled();
    });

    expect(result.current.savedIds.has(5)).toBe(false);
  });

  test('handleSavedChange adds an id', async () => {
    const { result } = renderUseWatchlist();

    await waitFor(() => {
      expect(mockGetGuestSet).toHaveBeenCalled();
    });

    act(() => {
      result.current.handleSavedChange(42, true);
    });

    expect(result.current.savedIds.has(42)).toBe(true);
  });

  test('handleSavedChange removes an id', async () => {
    mockGetGuestSet.mockReturnValue(new Set([42]));

    const { result } = renderUseWatchlist();

    await waitFor(() => {
      expect(result.current.savedIds.has(42)).toBe(true);
    });

    act(() => {
      result.current.handleSavedChange(42, false);
    });

    expect(result.current.savedIds.has(42)).toBe(false);
  });
});
