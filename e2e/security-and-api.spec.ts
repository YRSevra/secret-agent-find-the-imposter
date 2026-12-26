import { test, expect } from '@playwright/test';
import { apiPost, deleteIsolatedRoom, getServerRoom, mutateIsolatedRoom } from './helpers';

const createdRooms: string[] = [];

test.afterEach(() => {
  for (const code of createdRooms.splice(0)) {
    deleteIsolatedRoom(code);
  }
});

test('HTTP security checks: privacy, auth, cross-player, CORS, payload size, and per-instance rate limit', async ({ request }) => {
  // Create & start a 3-player classic room on isolated server
  const h = await apiPost<{ room: { roomCode: string }; player: { playerId: string }; sessionToken: string }>(
    request,
    { action: 'CREATE_ROOM', displayName: 'API_HOST', avatarId: 'falcon', gameMode: 'classic' },
    { 'x-nf-client-connection-ip': '198.51.100.1' }
  );
  expect(h.status).toBe(200);
  const code = h.json.data!.room.roomCode;
  createdRooms.push(code);

  const p2 = await apiPost<{ player: { playerId: string }; sessionToken: string }>(
    request,
    { action: 'JOIN_ROOM', roomCode: code, displayName: 'API_TWO', avatarId: 'ghost' },
    { 'x-nf-client-connection-ip': '198.51.100.2' }
  );
  const p3 = await apiPost<{ player: { playerId: string }; sessionToken: string }>(
    request,
    { action: 'JOIN_ROOM', roomCode: code, displayName: 'API_THREE', avatarId: 'viper' },
    { 'x-nf-client-connection-ip': '198.51.100.3' }
  );

  const clients = [
    { id: h.json.data!.player.playerId, token: h.json.data!.sessionToken },
    { id: p2.json.data!.player.playerId, token: p2.json.data!.sessionToken },
    { id: p3.json.data!.player.playerId, token: p3.json.data!.sessionToken },
  ];

  for (const c of clients) {
    await apiPost(request, { action: 'SET_READY', roomCode: code, playerId: c.id, sessionToken: c.token, isReady: true }, { 'x-nf-client-connection-ip': '198.51.100.4' });
  }
  await apiPost(request, { action: 'START_GAME', roomCode: code, playerId: clients[0].id, sessionToken: clients[0].token }, { 'x-nf-client-connection-ip': '198.51.100.4' });

  const srv = getServerRoom(code)!;
  const secretWord = srv.currentRound!.secretWord;
  const impId = srv.currentRound!.imposterPlayerId;
  const imp = clients.find((c) => c.id === impId)!;
  const agent = clients.find((c) => c.id !== impId)!;

  // 1. Public GET_ROOM leaks no private roles or secret word
  const pubRoom = await apiPost(request, { action: 'GET_ROOM', roomCode: code }, { 'x-nf-client-connection-ip': '198.51.100.5' });
  const pubJson = JSON.stringify(pubRoom.json);
  expect(pubRoom.status).toBe(200);
  expect(pubJson).not.toContain('playerRoles');
  expect(pubJson).not.toContain('imposterPlayerId');
  expect(pubJson).not.toContain('sessionToken');
  expect(pubJson.toLowerCase()).not.toContain(secretWord.toLowerCase());

  // 2. Imposter cannot retrieve Agent secret word via GET_MY_ROLE
  const impRole = await apiPost<{ role: string; secretWord: string | null }>(
    request,
    { action: 'GET_MY_ROLE', roomCode: code, playerId: imp.id, sessionToken: imp.token },
    { 'x-nf-client-connection-ip': '198.51.100.6' }
  );
  expect(impRole.json.data!.role).toBe('IMPOSTER');
  expect(impRole.json.data!.secretWord).toBeNull();

  // 3. Invalid session rejected (401)
  const badAuth = await apiPost(
    request,
    { action: 'GET_MATCH', roomCode: code, playerId: agent.id, sessionToken: 'invalid_token' },
    { 'x-nf-client-connection-ip': '198.51.100.7' }
  );
  expect(badAuth.status).toBe(401);

  // 4. Cross-player identity mismatch rejected (401)
  const crossPlayer = await apiPost(
    request,
    { action: 'GET_MY_ROLE', roomCode: code, playerId: agent.id, sessionToken: imp.token },
    { 'x-nf-client-connection-ip': '198.51.100.8' }
  );
  expect(crossPlayer.status).toBe(401);

  // 5. Non-host host-only action rejected (403)
  const nonHostClose = await apiPost(
    request,
    { action: 'CLOSE_ROOM', roomCode: code, playerId: clients[1].id, sessionToken: clients[1].token },
    { 'x-nf-client-connection-ip': '198.51.100.9' }
  );
  expect(nonHostClose.status).toBe(403);

  // 5b. Public GET_ROOM and authenticated GET_VOTING do not leak individual votes
  await apiPost(request, { action: 'START_DISCUSSION', roomCode: code, playerId: clients[0].id, sessionToken: clients[0].token }, { 'x-nf-client-connection-ip': '198.51.100.12' });
  mutateIsolatedRoom(code, (r) => {
    r.currentDiscussion!.status = 'COMPLETED';
    r.currentDiscussion!.currentPhase = 'COMPLETED';
  });
  await apiPost(request, { action: 'START_VOTING', roomCode: code, playerId: clients[0].id, sessionToken: clients[0].token }, { 'x-nf-client-connection-ip': '198.51.100.12' });
  await apiPost(request, { action: 'SUBMIT_VOTE', roomCode: code, playerId: agent.id, sessionToken: agent.token, targetPlayerId: imp.id }, { 'x-nf-client-connection-ip': '198.51.100.12' });
  const pubVotingRoom = await apiPost(request, { action: 'GET_ROOM', roomCode: code }, { 'x-nf-client-connection-ip': '198.51.100.13' });
  expect(JSON.stringify(pubVotingRoom.json)).not.toContain('"votes"');
  const getVotingRes = await apiPost(request, { action: 'GET_VOTING', roomCode: code, playerId: imp.id, sessionToken: imp.token }, { 'x-nf-client-connection-ip': '198.51.100.13' });
  expect(getVotingRes.status).toBe(200);
  expect(JSON.stringify(getVotingRes.json)).not.toContain('"votes"');

  // 6. Oversized payload rejected (413)
  const oversized = await apiPost(
    request,
    { action: 'GET_ROOM', roomCode: 'A'.repeat(20_000) },
    { 'x-nf-client-connection-ip': '198.51.100.10' }
  );
  expect(oversized.status).toBe(413);

  // 7. Disallowed Origin rejected (403)
  const badOrigin = await apiPost(
    request,
    { action: 'GET_ROOM', roomCode: code },
    { 'x-nf-client-connection-ip': '198.51.100.11', origin: 'https://disallowed.example' }
  );
  expect(badOrigin.status).toBe(403);

  // 8. Per-instance rate limit (20 ROOM_ACCESS/min) returns 429 + Retry-After
  let lastStatus = 200;
  let retryAfter = '';
  for (let i = 0; i < 21; i++) {
    const r = await apiPost(
      request,
      { action: 'JOIN_ROOM', roomCode: 'ZZZZZZ', displayName: 'RATE_TEST', avatarId: 'falcon' },
      { 'x-nf-client-connection-ip': '198.51.100.200' }
    );
    lastStatus = r.status;
    retryAfter = r.headers['retry-after'] || '';
  }
  expect(lastStatus).toBe(429);
  expect(Number(retryAfter)).toBeGreaterThanOrEqual(1);
});
