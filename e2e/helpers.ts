import fs from 'fs';
import path from 'path';
import { expect, Page, APIRequestContext } from '@playwright/test';
import type { GameMode, InternalRoom, PlayerSession } from '../src/types/game';

export const E2E_API_URL = '/.netlify/functions/game';
export const E2E_STORE_FILE = path.resolve(process.cwd(), '.netlify/e2e-rooms.json');

interface StoreShape {
  rooms: Record<string, { data: InternalRoom; version: number; updatedAt: string }>;
}

export function readIsolatedStore(): StoreShape {
  if (!fs.existsSync(E2E_STORE_FILE)) return { rooms: {} };
  try {
    return JSON.parse(fs.readFileSync(E2E_STORE_FILE, 'utf-8')) as StoreShape;
  } catch {
    return { rooms: {} };
  }
}

export function getServerRoom(roomCode: string): InternalRoom | null {
  const store = readIsolatedStore();
  return store.rooms[`room_${roomCode.toUpperCase()}`]?.data || null;
}

export function mutateIsolatedRoom(roomCode: string, updater: (room: InternalRoom) => void): void {
  const store = readIsolatedStore();
  const key = `room_${roomCode.toUpperCase()}`;
  const entry = store.rooms[key];
  if (!entry) throw new Error(`Isolated E2E room ${roomCode} not found`);
  updater(entry.data);
  entry.data.version += 1;
  entry.version = entry.data.version;
  entry.updatedAt = new Date().toISOString();
  entry.data.updatedAt = entry.updatedAt;
  fs.writeFileSync(E2E_STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

export function deleteIsolatedRoom(roomCode: string): void {
  if (!fs.existsSync(E2E_STORE_FILE)) return;
  const store = readIsolatedStore();
  const key = `room_${roomCode.toUpperCase()}`;
  if (store.rooms[key]) {
    delete store.rooms[key];
    fs.writeFileSync(E2E_STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
  }
}

export function clearIsolatedStore(): void {
  if (fs.existsSync(E2E_STORE_FILE)) {
    fs.rmSync(E2E_STORE_FILE, { force: true });
  }
}

export interface ErrorCollector {
  consoleErrors: string[];
  pageErrors: string[];
  server5xx: string[];
}

export function attachErrorCollector(page: Page): ErrorCollector {
  const collector: ErrorCollector = {
    consoleErrors: [],
    pageErrors: [],
    server5xx: [],
  };
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      collector.consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    collector.pageErrors.push(err.message);
  });
  page.on('response', (res) => {
    if (res.status() >= 500 && res.url().includes('/.netlify/functions/game')) {
      collector.server5xx.push(`${res.status()} ${res.url()}`);
    }
  });
  return collector;
}

export async function getPageSession(page: Page): Promise<PlayerSession | null> {
  return await page.evaluate(() => {
    const raw = localStorage.getItem('secret_agent_session');
    return raw ? (JSON.parse(raw) as PlayerSession) : null;
  });
}

export async function createRoomViaUI(
  page: Page,
  displayName: string,
  gameMode: GameMode
): Promise<string> {
  await page.goto('/');
  await page.getByRole('button', { name: /DEPLOY \/ PLAY NOW/i }).click();
  await page.getByRole('button', { name: /CREATE ROOM/i }).click();
  await page.getByPlaceholder('e.g. AGENT_CIPHER').fill(displayName);
  if (gameMode === 'duel') {
    await page.getByRole('button', { name: /DUEL/i }).click();
  } else {
    await page.getByRole('button', { name: /CLASSIC/i }).click();
  }
  await page.getByRole('button', { name: /GENERATE ROOM & ENTER TERMINAL/i }).click();
  await page.waitForURL(/\/room\/[A-Z0-9]{6}$/);
  const match = page.url().match(/\/room\/([A-Z0-9]{6})$/);
  expect(match).not.toBeNull();
  return match![1];
}

export async function joinRoomViaUI(
  page: Page,
  roomCode: string,
  displayName: string
): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: /DEPLOY \/ PLAY NOW/i }).click();
  await page.getByPlaceholder('e.g. SHADOW_RECON').fill(displayName);
  await page.getByPlaceholder('XK79PQ').fill(roomCode);
  await page.getByRole('button', { name: /VALIDATE & ENTER ROOM/i }).click();
  await page.waitForURL(new RegExp(`/room/${roomCode}$`));
}

export async function apiPost<T = unknown>(
  request: APIRequestContext,
  body: unknown,
  headers?: Record<string, string>
): Promise<{ status: number; headers: Record<string, string>; json: { success: boolean; data?: T; error?: string; code?: string } }> {
  const res = await request.post(E2E_API_URL, {
    data: body,
    headers: {
      'Content-Type': 'application/json',
      ...(headers || {}),
    },
  });
  const json = await res.json();
  return { status: res.status(), headers: res.headers(), json };
}
