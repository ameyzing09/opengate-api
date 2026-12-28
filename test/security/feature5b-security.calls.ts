import type { HttpCall, Json } from './feature5b-security.helpers.js';
import {
  billBody, expenseBody, payBody, vendorBody,
} from './feature5b-security.helpers.js';

export type GuardIds = {
  a101: string; billId: string; expenseId: string; docId: string; vendorId: string;
};

export function guardCalls(ids: GuardIds): HttpCall[] {
  return [...ledgerGuardCalls(ids), ...handoverGuardCalls(ids.docId), ...vendorGuardCalls(ids.vendorId)];
}

function ledgerGuardCalls(ids: GuardIds): HttpCall[] {
  const L = '/api/v1/ledger';
  return [
    get(`${L}/defaulters`), post(`${L}/bills/generate`, billBody()), get(`${L}/bills`),
    patch(`${L}/bills/${ids.billId}/payment`, payBody()), get(`${L}/my-flat`),
    post(`${L}/flats/${ids.a101}/noc`, { purpose: 'x' }), get(`${L}/nocs`),
    get(`${L}/expenses`), get(`${L}/summary`), post(`${L}/expenses`, expenseBody()),
    post(`${L}/expenses/${ids.expenseId}/receipt`), get(`${L}/expenses/${ids.expenseId}/receipt`),
  ];
}

function handoverGuardCalls(docId: string): HttpCall[] {
  const H = '/api/v1/handover';
  return [
    get(`${H}/documents`), post(`${H}/documents`), get(`${H}/documents/${docId}/file`),
    patch(`${H}/documents/${docId}/archive`), get(`${H}/eligible-users`),
    get(`${H}/transfers`),
    post(`${H}/transfers`, { handoverNote: 'x' }),
  ];
}

function vendorGuardCalls(vendorId: string): HttpCall[] {
  const V = '/api/v1/vendors';
  return [
    get(V), post(V, vendorBody()), get(`${V}/amc/expiring`),
    patch(`${V}/${vendorId}`, { name: 'X' }), get(`${V}/${vendorId}/contracts`),
    post(`${V}/${vendorId}/contracts`, contractBody()),
    get(`${V}/${vendorId}/service-logs`),
    post(`${V}/${vendorId}/service-logs`, { servicedAt: '2026-12-01', summary: 'x' }),
  ];
}

function contractBody(): Json {
  return { contractTitle: 'X', startDate: '2026-01-01', endDate: '2026-12-31',
    annualCostPaise: 1, serviceFrequency: 'MONTHLY' };
}

function get(path: string): HttpCall { return { method: 'get', path }; }
function post(path: string, body?: Json): HttpCall { return { method: 'post', path, body }; }
function patch(path: string, body?: Json): HttpCall { return { method: 'patch', path, body }; }
