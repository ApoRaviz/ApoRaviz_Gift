import { validateEnvironment } from './environment';

describe('validateEnvironment', () => {
  it('accepts DIRECT_URL and API_BASE_URL from the documented environment contract', () => {
    const result = validateEnvironment({
      DIRECT_URL: 'postgresql://direct:direct@localhost:5432/gift',
      API_BASE_URL: 'https://gift.example/v1',
    });

    expect(result.DIRECT_URL).toContain('postgresql://');
    expect(result.API_BASE_URL).toBe('https://gift.example/v1');
  });

  it('rejects mock payment in production', () => {
    expect(() => validateEnvironment({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://production:production@db.example:5432/gift',
      ALLOW_MOCK_PAYMENT: 'true',
    })).toThrow('ALLOW_MOCK_PAYMENT must be false in production');
  });
});
