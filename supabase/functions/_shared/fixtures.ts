/**
 * Fixture-backed EnduteSource for local development and tests, used while ENDUTE_API_KEY is a
 * placeholder. Data is synthetic (scripts/gen-endute-fixtures.py) and goes through the same
 * schema validation as live responses.
 */
import { z } from 'zod';

import {
  AccountSchema,
  BalanceSchema,
  ConnectionSchema,
  type EnduteSource,
  type EnduteTransaction,
  EnduteApiError,
  TransactionPageSchema,
} from './endute.ts';

export type FixtureLoader = (file: string) => Promise<unknown | null>;

export const defaultFixtureLoader: FixtureLoader = async (file) => {
  try {
    const url = new URL(`../../fixtures/endute/${file}`, import.meta.url);
    return JSON.parse(await Deno.readTextFile(url));
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) return null;
    throw e;
  }
};

export function createFixtureSource(load: FixtureLoader = defaultFixtureLoader): EnduteSource {
  async function must(file: string) {
    const body = await load(file);
    if (body === null) throw new EnduteApiError(404, 'not_found', `fixture ${file} not found`);
    return body;
  }
  return {
    async listConnections() {
      return z.array(ConnectionSchema).parse(await must('connections.json'));
    },
    async listAccounts() {
      return z.array(AccountSchema).parse(await must('accounts.json'));
    },
    async getBalance(accountId) {
      return BalanceSchema.parse(await must(`balance-${accountId}.json`));
    },
    async listTransactions(accountId, from) {
      const all: EnduteTransaction[] = [];
      for (let page = 0; ; page++) {
        const body = await load(`transactions-${accountId}-${page}.json`);
        if (body === null) break;
        const parsed = TransactionPageSchema.parse(body);
        all.push(...parsed.results);
        if (!parsed.next) break;
      }
      // Mirror the API: `from` filters booked rows by booking_date; pending rows always come back.
      return from ? all.filter((t) => t.pending || t.booking_date >= from) : all;
    },
  };
}
