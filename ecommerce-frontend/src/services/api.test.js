import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from './api';

const originalAdapter = api.defaults.adapter;
let adapter;

describe('API request protection', () => {
  beforeEach(() => {
    adapter = vi.fn(async config => ({
      config,
      status: 200,
      headers: {},
      data: config.url === '/auth/csrf' ? { token: 'masked' } : {},
    }));
    api.defaults.adapter = adapter;
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    localStorage.clear();
  });

  it('does not fetch CSRF tokens on reads', async () => {
    const { config } = await api.get('/products');
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(config.headers.get('X-XSRF-TOKEN')).toBeUndefined();
  });

  it('protects login before any JWT is available', async () => {
    const { config } = await api.post('/auth/login', {});
    expect(adapter.mock.calls.map(([c]) => c.url)).toEqual(['/auth/csrf', '/auth/login']);
    expect(config.headers.get('X-XSRF-TOKEN')).toBe('masked');
    expect(config.headers.get('Authorization')).toBeUndefined();
    expect(config.withCredentials).toBe(true);
  });

  it('shares a concurrent CSRF fetch and refreshes on the next write', async () => {
    localStorage.setItem('token', 'test-jwt');
    const results = await Promise.all([api.put('/users/me', {}), api.delete('/wishlist/1')]);
    for (const { config } of results) {
      expect(config.headers.get('X-XSRF-TOKEN')).toBe('masked');
      expect(config.headers.get('Authorization')).toBe('Bearer test-jwt');
    }
    expect(adapter).toHaveBeenCalledTimes(3);
    await api.post('/orders', {});
    expect(adapter).toHaveBeenCalledTimes(5);
  });

  it('blocks the write on an invalid CSRF response and allows a subsequent attempt', async () => {
    adapter.mockResolvedValueOnce({ status: 200, headers: {}, data: {} });
    await expect(api.post('/orders', {})).rejects.toThrow('Missing CSRF token');
    expect(adapter).toHaveBeenCalledTimes(1);
    await api.post('/orders', {});
    expect(adapter).toHaveBeenCalledTimes(3);
  });
});
