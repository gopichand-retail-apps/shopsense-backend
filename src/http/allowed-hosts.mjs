import { isIP } from 'node:net';

const loopback = ['127.0.0.1', 'localhost', '[::1]'];
const dnsLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const hostAndPort = /^(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::([0-9]{1,5}))?$/i;

function validHostname(host) {
  if (host.startsWith('[') && host.endsWith(']')) {
    const ip = host.slice(1, -1);
    return !ip.includes('%') && isIP(ip) === 6;
  }
  return (
    host.length <= 253 && host.split('.').every((label) => dnsLabel.test(label))
  );
}

export function readAllowedHosts(value = process.env.SHOPSENSE_ALLOWED_HOSTS) {
  const additional = value?.trim()
    ? value.split(',').map((entry) => entry.trim().toLowerCase())
    : [];
  if (!additional.every(validHostname))
    throw new Error('Invalid hostname in SHOPSENSE_ALLOWED_HOSTS');
  return new Set([...loopback, ...additional]);
}

export function isAllowedHost(request, allowedHosts) {
  // Node's ordinary header view discards duplicate Host values.
  const hosts = request.headersDistinct.host;
  if (hosts?.length !== 1) return false;
  const match = hostAndPort.exec(hosts[0]);
  return Boolean(
    match &&
    Number(match[2] ?? 0) <= 65535 &&
    allowedHosts.has(match[1].toLowerCase()),
  );
}
