import { describe, expect, it } from 'vitest';
import { assertPublicHost, extractFromUrl, isPrivateAddress } from './index.js';

describe('private network guard', () => {
  it('classifies addresses', () => {
    for (const ip of [
      '127.0.0.1',
      '10.1.2.3',
      '172.20.0.1',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '224.0.0.1',
      '::1',
      '::',
      'fe80::1',
      'fd00::1',
      '::ffff:127.0.0.1',
      'nonsense',
    ]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of [
      '93.184.215.14',
      '8.8.8.8',
      '172.32.0.1',
      '2606:4700::1111',
      '::ffff:8.8.8.8',
    ]) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });

  it('refuses local hosts before any browser starts', async () => {
    await expect(assertPublicHost('127.0.0.1')).rejects.toThrow(/private or local/);
    await expect(assertPublicHost('[::1]')).rejects.toThrow(/private or local/);
    await expect(assertPublicHost('localhost')).rejects.toThrow(/private or local/);
    await expect(
      extractFromUrl('http://169.254.169.254/latest/meta-data/', { blockPrivateNetwork: true }),
    ).rejects.toThrow(/private or local/);
  });
});
