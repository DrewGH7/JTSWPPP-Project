import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  queryOne,
  txQuery,
  withDbTransaction,
  issueAuthSession,
  getRequestSessionMetadata,
  createAccessCookie,
  createRefreshCookie,
  hash,
} = vi.hoisted(() => ({
  queryOne: vi.fn(),
  txQuery: vi.fn(),
  withDbTransaction: vi.fn(),
  issueAuthSession: vi.fn(),
  getRequestSessionMetadata: vi.fn(),
  createAccessCookie: vi.fn(),
  createRefreshCookie: vi.fn(),
  hash: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  queryOne,
  withDbTransaction,
}));

vi.mock('@/lib/auth', () => ({
  createAccessCookie,
  createRefreshCookie,
}));

vi.mock('@/lib/auth/session-lifecycle', () => ({
  getRequestSessionMetadata,
  issueAuthSession,
}));

vi.mock('bcryptjs', () => ({
  default: {
    hash,
  },
}));

import { POST } from '@/app/api/auth/signup/route';

describe('POST /api/auth/signup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    withDbTransaction.mockImplementation(async (callback: (client: { query: typeof txQuery }) => Promise<void>) =>
      callback({ query: txQuery }),
    );
    hash.mockResolvedValue('hashed-password');
    getRequestSessionMetadata.mockReturnValue({
      userAgent: 'Vitest',
      ipAddress: '127.0.0.1',
    });
    issueAuthSession.mockResolvedValue({
      sessionId: 'session-1',
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      refreshExpiresAt: new Date('2026-04-11T00:00:00.000Z'),
      rememberSession: true,
    });
    createAccessCookie.mockReturnValue({
      name: 'auth_token',
      value: 'access-token',
      path: '/',
      httpOnly: true,
      maxAge: 900,
    });
    createRefreshCookie.mockReturnValue({
      name: 'refresh_token',
      value: 'refresh-token',
      path: '/',
      httpOnly: true,
      maxAge: 2_592_000,
    });
  });

  it('does not require a caller-supplied privilege and creates a contractor session', async () => {
    queryOne.mockResolvedValueOnce(null);
    txQuery
      .mockResolvedValueOnce({
        rows: [{ id: 'company-1' }],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            uuid: 'user-1',
            first_name: 'Taylor',
            last_name: 'Builder',
            privilege: 'general_contractor',
            created_at: '2026-03-01T00:00:00.000Z',
            company_id: 'company-1',
            account_status: 'pending',
            sites_assigned: null,
            email: 'taylor@example.com',
          },
        ],
      });

    const request = new NextRequest('http://localhost/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        first_name: 'Taylor',
        last_name: 'Builder',
        email: 'taylor@example.com',
        company_name: 'Taylor Construction',
        pass: 'Password123!',
        remember: true,
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.data.user.privilege).toBe('general_contractor');
    expect(body.data.user.account_status).toBe('pending');
    expect(issueAuthSession).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        privilege: 'general_contractor',
        rememberSession: true,
      }),
    );

    const companyInsertValues = txQuery.mock.calls[0]?.[1];
    const userInsertValues = txQuery.mock.calls[1]?.[1];
    expect(companyInsertValues?.[0]).toBe('Taylor Construction');
    expect(userInsertValues?.[0]).toEqual(expect.any(String));
    expect(userInsertValues?.[3]).toBe('general_contractor');
    expect(userInsertValues?.[4]).toEqual(expect.any(String));
    expect(userInsertValues?.[7]).toBe('company-1');
    expect(userInsertValues?.[8]).toBe('pending');
    expect(userInsertValues?.[9]).toBeNull();
  });

  it('ignores attempted privilege escalation and caller-supplied site assignments', async () => {
    queryOne.mockResolvedValueOnce(null);
    txQuery
      .mockResolvedValueOnce({
        rows: [{ id: 'company-2' }],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            uuid: 'user-2',
            first_name: 'Morgan',
            last_name: 'Contractor',
            privilege: 'general_contractor',
            created_at: '2026-03-01T00:00:00.000Z',
            company_id: 'company-2',
            account_status: 'pending',
            sites_assigned: null,
            email: 'morgan@example.com',
          },
        ],
      });

    const request = new NextRequest('http://localhost/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        first_name: 'Morgan',
        last_name: 'Contractor',
        email: 'morgan@example.com',
        company_name: 'Morgan Contracting',
        pass: 'Password123!',
        privilege: 'admin',
        sites_assigned: ['site-1'],
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.data.user.privilege).toBe('general_contractor');

    const userInsertValues = txQuery.mock.calls[1]?.[1];
    expect(userInsertValues?.[3]).toBe('general_contractor');
    expect(userInsertValues?.[8]).toBe('pending');
    expect(userInsertValues?.[9]).toBeNull();
  });
});
