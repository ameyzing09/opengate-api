import { expect } from 'vitest';
import {
  USERS,
  type CommunityHarness,
  type UserKey,
} from '../community/community-app.helper.js';

const VOTER_IDENTITY_KEY =
  /"(votedBy\w*|voterId|userId|actorId|createdBy\w*|displayName|name|phone|mobile|email)"\s*:/i;

export async function flatIdOf(
  h: CommunityHarness,
  label: string,
): Promise<string> {
  const [wing, flatNumber] = label.split('-') as [string, string];
  const flat = await h.prisma.flat.findUniqueOrThrow({
    where: { wing_flatNumber: { wing, flatNumber } },
  });
  return flat.id;
}

/**
 * Stamps a distinctive phone + display name on each user so any echo of
 * voter identity in a response body is detectable as a raw substring.
 */
export async function tagUsersWithPii(
  h: CommunityHarness,
  keys: readonly UserKey[],
): Promise<string[]> {
  const sentinels: string[] = [];
  for (const [index, key] of keys.entries()) {
    const phone = `+9170000${String(index).padStart(5, '0')}`;
    const displayName = `Ballot Probe ${key}`;
    const user = await h.prisma.user.update({
      where: { email: USERS[key].email },
      data: { phone, displayName },
    });
    sentinels.push(user.id, user.email, phone, displayName);
  }
  return sentinels;
}

export function expectNoVoterIdentity(
  label: string,
  body: unknown,
  sentinels: readonly string[],
): void {
  const json = JSON.stringify(body);
  for (const sentinel of sentinels) {
    expect(json.includes(sentinel), `${label} leaked "${sentinel}"`).toBe(
      false,
    );
  }
  expect(json, `${label} exposes an identity-bearing key`).not.toMatch(
    VOTER_IDENTITY_KEY,
  );
}
