/**
 * Reproducible Real-UI Tutorial Screenshot & Hindi Demo Video Generator.
 *
 * 1. Spins up an isolated local Vite server (port 5181) backed by `.netlify/video-rooms.json`
 *    (never touches production Netlify Blobs or secrets).
 * 2. Plays a REAL 3-player Classic Mode match (AARAV, PRIYA, ROHAN) in Chromium
 *    and captures 9 clean 1280x720 JPEG screenshots into `public/tutorial/`.
 * 3. Renders 8 sleek 1920x1080 PNG presentation frames with crisp Devanagari Hindi
 *    captions (since local ffmpeg lacks libfreetype/libass drawtext filters).
 * 4. Generates genuine Hindi voice-over audio using macOS `say -v Lekha`,
 *    builds exact time-synced `video-tutorial/subtitles-hi.srt`, synthesizes
 *    original looping spy background music via Python, mixes at low volume, and
 *    outputs `video-tutorial/secret-agent-hindi-demo.mp4` (1920x1080, H.264/AAC).
 */

import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const PORT = 5181;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const STORE_FILE = path.join(ROOT, '.netlify', 'video-rooms.json');
const TUTORIAL_DIR = path.join(ROOT, 'public', 'tutorial');
const VIDEO_DIR = path.join(ROOT, 'video-tutorial');
const OUTPUT_MP4 = path.join(VIDEO_DIR, 'secret-agent-hindi-demo.mp4');
const OUTPUT_SRT = path.join(VIDEO_DIR, 'subtitles-hi.srt');
const TMP_DIR = path.join(os.tmpdir(), `secret-agent-hindi-demo-${Date.now()}`);

function resolveChromiumPath() {
  const cacheDir = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  if (fs.existsSync(cacheDir)) {
    const entries = fs
      .readdirSync(cacheDir)
      .filter((name) => name.startsWith('chromium-'))
      .sort()
      .reverse();
    for (const entry of entries) {
      const macX64 = path.join(
        cacheDir,
        entry,
        'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
      );
      const macArm = path.join(
        cacheDir,
        entry,
        'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
      );
      if (fs.existsSync(macX64)) return macX64;
      if (fs.existsSync(macArm)) return macArm;
    }
  }
  const sysChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  return fs.existsSync(sysChrome) ? sysChrome : undefined;
}

async function waitForServer(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for isolated Vite server at ${url}`);
}

function readRoom(code) {
  const store = JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8'));
  return store.rooms[`room_${code.toUpperCase()}`]?.data ?? null;
}

function mutateRoom(code, updater) {
  const store = JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8'));
  const entry = store.rooms[`room_${code.toUpperCase()}`];
  if (!entry) throw new Error(`Room ${code} missing in isolated store`);
  updater(entry.data);
  entry.data.version += 1;
  entry.version = entry.data.version;
  entry.updatedAt = new Date().toISOString();
  entry.data.updatedAt = entry.updatedAt;
  fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

function formatSrtTime(sec) {
  const totalMs = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(totalMs / 3_600_000);
  const m = Math.floor((totalMs % 3_600_000) / 60_000);
  const s = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  return (
    String(h).padStart(2, '0') +
    ':' +
    String(m).padStart(2, '0') +
    ':' +
    String(s).padStart(2, '0') +
    ',' +
    String(ms).padStart(3, '0')
  );
}

function probeDuration(filePath) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf-8' }
  ).trim();
  const val = parseFloat(out);
  if (!Number.isFinite(val) || val <= 0) {
    throw new Error(`Invalid audio duration for ${filePath}: "${out}"`);
  }
  return val;
}

async function captureScreenshots(browser) {
  fs.mkdirSync(TUTORIAL_DIR, { recursive: true });
  const shot = async (page, filename) => {
    await page.waitForTimeout(350);
    await page.screenshot({
      path: path.join(TUTORIAL_DIR, filename),
      type: 'jpeg',
      quality: 78,
    });
    console.log(`  Captured public/tutorial/${filename}`);
  };

  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxC = await browser.newContext({ viewport: { width: 1280, height: 720 } });

  try {
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const pageC = await ctxC.newPage();

    // 1. Homepage
    await pageA.goto(BASE_URL, { waitUntil: 'networkidle' });
    await pageA.getByRole('button', { name: /DEPLOY \/ PLAY NOW/i }).waitFor();
    await shot(pageA, '01-home.jpg');

    // 2. Create Room modal
    await pageA.getByRole('button', { name: /DEPLOY \/ PLAY NOW/i }).click();
    await pageA.getByRole('button', { name: /CREATE ROOM/i }).click();
    await pageA.getByPlaceholder('e.g. AGENT_CIPHER').fill('AARAV');
    await pageA.getByRole('button', { name: /CLASSIC/i }).click();
    await shot(pageA, '02-create-room.jpg');

    await pageA.getByRole('button', { name: /GENERATE ROOM & ENTER TERMINAL/i }).click();
    await pageA.waitForURL(/\/room\/[A-Z0-9]{6}$/);
    const code = pageA.url().match(/\/room\/([A-Z0-9]{6})$/)[1];
    console.log(`  Created isolated demo room: ${code}`);

    // 3. Join Room modal
    await pageB.goto(BASE_URL, { waitUntil: 'networkidle' });
    await pageB.getByRole('button', { name: /DEPLOY \/ PLAY NOW/i }).click();
    await pageB.getByPlaceholder('e.g. SHADOW_RECON').fill('PRIYA');
    await pageB.getByPlaceholder('XK79PQ').fill(code);
    await shot(pageB, '03-join-room.jpg');

    await pageB.getByRole('button', { name: /VALIDATE & ENTER ROOM/i }).click();
    await pageB.waitForURL(new RegExp(`/room/${code}$`));

    // Join player 3 (ROHAN)
    await pageC.goto(BASE_URL, { waitUntil: 'networkidle' });
    await pageC.getByRole('button', { name: /DEPLOY \/ PLAY NOW/i }).click();
    await pageC.getByPlaceholder('e.g. SHADOW_RECON').fill('ROHAN');
    await pageC.getByPlaceholder('XK79PQ').fill(code);
    await pageC.getByRole('button', { name: /VALIDATE & ENTER ROOM/i }).click();
    await pageC.waitForURL(new RegExp(`/room/${code}$`));

    // 4. All Ready Lobby
    for (const p of [pageA, pageB, pageC]) {
      await p.getByRole('button', { name: /CONFIRM READY/i }).click();
    }
    await pageA.getByRole('button', { name: /START MISSION/i }).waitFor();
    await pageA.waitForTimeout(600);
    await shot(pageA, '04-lobby.jpg');

    // Start Mission -> Role Reveal
    await pageA.getByRole('button', { name: /START MISSION/i }).click();
    for (const p of [pageA, pageB, pageC]) {
      await p.waitForURL(new RegExp(`/room/${code}/role-reveal$`));
    }

    const pages = [pageA, pageB, pageC];
    const names = ['AARAV', 'PRIYA', 'ROHAN'];
    const sessions = await Promise.all(
      pages.map((p) => p.evaluate(() => JSON.parse(localStorage.getItem('secret_agent_session') || 'null')))
    );
    const room = readRoom(code);
    const imposterId = room.currentRound.imposterPlayerId;
    const impIdx = sessions.findIndex((s) => s?.playerId === imposterId);
    const agentIdxs = [0, 1, 2].filter((i) => i !== impIdx);
    const agentPage = pages[agentIdxs[0]];
    const imposterPage = pages[impIdx];

    // 5. Agent Role Reveal (with real secret word visible)
    await agentPage.getByText(/SECRET WORD/i).first().waitFor();
    await agentPage.waitForTimeout(450);
    await shot(agentPage, '05-role-agent.jpg');

    // 6. Imposter Role Reveal (redacted secret word)
    await imposterPage.getByText(/IMPOSTER/i).first().waitFor();
    await imposterPage.waitForTimeout(450);
    await shot(imposterPage, '06-role-imposter.jpg');

    // 7. Discussion Arena (real chat message!)
    await pageA.getByRole('button', { name: /OPEN INTERROGATION ARENA/i }).click();
    for (const p of pages) {
      await p.waitForURL(new RegExp(`/room/${code}/discussion$`));
    }
    const chatBox = agentPage.locator('input[placeholder*="message" i], input[placeholder*="radio" i], input[placeholder*="broadcast" i]').first();
    if (await chatBox.count()) {
      await chatBox.fill('Doston, dhyan se clue dena! Direct word mat batana.');
      await chatBox.press('Enter');
      await agentPage.waitForTimeout(700);
    }
    await agentPage.evaluate(() => window.scrollTo(0, 0));
    await agentPage.waitForTimeout(250);
    await shot(agentPage, '07-discussion.jpg');

    // Advance discussion to Voting
    mutateRoom(code, (r) => {
      r.currentDiscussion.status = 'COMPLETED';
      r.currentDiscussion.currentPhase = 'COMPLETED';
    });
    await pageA.getByRole('button', { name: /COMMENCE CLASSIFIED VOTING/i }).click();
    for (const p of pages) {
      await p.waitForURL(new RegExp(`/room/${code}/voting$`));
    }
    await agentPage.waitForTimeout(500);

    // 8. Voting screen (select suspect card so button highlights!)
    const targetCard = agentPage.locator('div.cursor-pointer', { hasText: names[impIdx] }).first();
    await targetCard.click();
    await shot(agentPage, '08-voting.jpg');

    // Cast all 3 votes so Agents win
    await agentPage.getByRole('button', { name: /SEAL & CAST VOTE/i }).click();
    await agentPage.getByRole('button', { name: /CONFIRM & SEAL/i }).click();

    const otherAgentPage = pages[agentIdxs[1]];
    await otherAgentPage.locator('div.cursor-pointer', { hasText: names[impIdx] }).first().click();
    await otherAgentPage.getByRole('button', { name: /SEAL & CAST VOTE/i }).click();
    await otherAgentPage.getByRole('button', { name: /CONFIRM & SEAL/i }).click();

    await imposterPage.locator('div.cursor-pointer', { hasText: names[agentIdxs[0]] }).first().click();
    await imposterPage.getByRole('button', { name: /SEAL & CAST VOTE/i }).click();
    await imposterPage.getByRole('button', { name: /CONFIRM & SEAL/i }).click();

    // 9. Results screen
    await pageA.getByText(/MISSION ACCOMPLISHED/i).waitFor();
    await pageA.waitForTimeout(600);
    await shot(pageA, '09-results.jpg');
  } finally {
    await ctxA.close();
    await ctxB.close();
    await ctxC.close();
  }
}

const SCENES = [
  {
    id: 1,
    badge: 'SCENE 01 // INTRO',
    title: 'SECRET AGENT – FIND THE IMPOSTER',
    callout: 'Online Multiplayer • 2–8 Players • No Login Needed',
    img: '01-home.jpg',
    caption:
      'नमस्ते एजेंट्स! स्वागत है सीक्रेट एजेंट — फाइंड द इम्पोस्टर में। बिना किसी लॉगिन या डाउनलोड के दोस्तों के साथ खेलें। हर राउंड में एजेंट्स को एक सीक्रेट वर्ड मिलता है, लेकिन इम्पोस्टर को नहीं!',
    voice:
      'नमस्ते एजेंट्स! स्वागत है सीक्रेट एजेंट — फाइंड द इम्पोस्टर में। यह एक मज़ेदार ऑनलाइन मल्टीप्लेयर सोशल डिडक्शन गेम है जिसे आप बिना किसी लॉगिन या डाउनलोड के अपने दोस्तों के साथ खेल सकते हैं। हर राउंड में सभी एजेंट्स को एक ही सीक्रेट वर्ड मिलता है, लेकिन सिर्फ़ एक खिलाड़ी इम्पोस्टर होता है जिसे वह वर्ड नहीं पता होता। एजेंट्स को इम्पोस्टर को पहचानना है, और इम्पोस्टर को चुपचाप बचकर निकलना है।',
  },
  {
    id: 2,
    badge: 'SCENE 02 // CREATE ROOM',
    title: 'नया प्राइवेट रूम बनाएं',
    callout: 'DEPLOY / PLAY NOW → CREATE ROOM → CLASSIC (3–8) / DUEL (2)',
    img: '02-create-room.jpg',
    caption:
      'होमपेज पर DEPLOY / PLAY NOW दबाएं → CREATE ROOM चुनें → नाम और अवतार सिलेक्ट करें → Classic या Duel मोड चुनकर 6-अक्षरों का रूम कोड बनाएं!',
    voice:
      'सबसे पहले होमपेज पर "डिप्लॉय / प्ले नाउ" बटन दबाएं। "क्रिएट रूम" टैब चुनें, अपना नाम लिखें और अपना पसंदीदा अवतार चुनें। आप क्लासिक मोड (3 से 8 खिलाड़ियों के लिए) या ड्यूएल मोड (ठीक 2 खिलाड़ियों के लिए) चुन सकते हैं। अब "जेनरेट रूम" पर क्लिक करें — आपका प्राइवेट 6 अक्षरों वाला रूम कोड तैयार है!',
  },
  {
    id: 3,
    badge: 'SCENE 03 // JOIN FRIENDS',
    title: 'दोस्तों को रूम कोड से जोड़ें',
    callout: '6-Letter Code → CONFIRM READY → START MISSION',
    img: '03-join-room.jpg',
    imgB: '04-lobby.jpg',
    caption:
      'यही 6-अक्षरों का रूम कोड दोस्तों को भेजें। सब खिलाड़ी JOIN करके CONFIRM READY दबाएं। जब सब रेडी हो जाएं, होस्ट START MISSION दबाता है।',
    voice:
      'अब यही 6 अक्षरों वाला रूम कोड अपने दोस्तों को भेजें। आपके दोस्त अपने फोन या लैपटॉप के ब्राउज़र में वेबसाइट खोलेंगे, "प्ले नाउ" दबाएंगे, अपना नाम और वही रूम कोड डालेंगे और "वैलिडेट एंड एंटर रूम" पर क्लिक करेंगे। लॉबी में हर खिलाड़ी को "कन्फ़र्म रेडी" दबाना है। जब सब रेडी हो जाएं, तब होस्ट "स्टार्ट मिशन" बटन दबाता है।',
  },
  {
    id: 4,
    badge: 'SCENE 04 // SECRET ROLES',
    title: 'AGENT VS IMPOSTER PRIVACY',
    callout: 'Agent: Secret Word Visible • Imposter: Completely Hidden',
    img: '05-role-agent.jpg',
    imgB: '06-role-imposter.jpg',
    caption:
      'एजेंट की स्क्रीन पर सीक्रेट वर्ड और कैटेगरी दिखती है। इम्पोस्टर की स्क्रीन पर दोनों पूरी तरह छिपे रहते हैं — 100% सर्वर प्रोटेक्शन!',
    voice:
      'गेम शुरू होते ही सर्वर हर खिलाड़ी को उसका सीक्रेट रोल देता है। जो खिलाड़ी एजेंट बनता है, उसकी स्क्रीन पर सीक्रेट वर्ड और उसकी कैटेगरी दिखती है। लेकिन जो खिलाड़ी इम्पोस्टर होता है, उसकी स्क्रीन पर वर्ड पूरी तरह छिपा रहता है — ताकि कोई भी चीटिंग न कर सके!',
  },
  {
    id: 5,
    badge: 'SCENE 05 // DISCUSSION',
    title: '90 सेकंड का डिस्कशन एरीना',
    callout: 'Turn-by-Turn Q&A + Live Radio Chat (EN / HI / GU)',
    img: '07-discussion.jpg',
    caption:
      'होस्ट पहले किसी दूसरे खिलाड़ी से सीधा सवाल पूछता है और वही जवाब देता है। साथ में लाइव चैट चलती है — स्मार्ट क्लू दें, वर्ड सीधे न बताएं!',
    voice:
      'अब 90 सेकंड का डिस्कशन एरीना शुरू होता है। होस्ट पहले किसी दूसरे खिलाड़ी से सीधा सवाल पूछता है, और सिर्फ़ वही खिलाड़ी उसका जवाब देता है। साथ ही साइड में लाइव रेडियो चैट भी चलती है। ध्यान रहे: एजेंट्स को ऐसे क्लू देने हैं जिससे दूसरे एजेंट्स को यकीन हो जाए, लेकिन इम्पोस्टर सीक्रेट वर्ड का अंदाज़ा न लगा पाए!',
  },
  {
    id: 6,
    badge: 'SCENE 06 // VOTING & DUEL',
    title: '60 सेकंड सीक्रेट वोटिंग और री-वोट',
    callout: 'Classic: 60s Vote + 30s Tie + 60s Revote • Duel: 45s Word Guess',
    img: '08-voting.jpg',
    caption:
      'संदेह वाले खिलाड़ी पर क्लिक करके SEAL & CAST VOTE दबाएं। टाई होने पर 30s टाई डिस्कशन + 60s री-वोट! Duel (2P) में 45s वर्ड गेस होता है।',
    voice:
      'डिस्कशन खत्म होते ही क्लासिक मोड में 60 सेकंड की सीक्रेट वोटिंग शुरू होती है। जिस खिलाड़ी पर सबसे ज़्यादा शक हो, उस पर क्लिक करके "सील एंड कास्ट वोट" दबाएं। रिज़ल्ट आने से पहले किसी का वोट दूसरों को नहीं दिखता। अगर पहली वोटिंग टाई हो जाए, तो 30 सेकंड के टाई डिस्कशन के बाद 60 सेकंड का री-वोट होता है। और ड्यूएल मोड (2 खिलाड़ियों) में वोटिंग नहीं होती — वहाँ इम्पोस्टर को 45 सेकंड में एक बार सीक्रेट वर्ड गेस करने का मौका मिलता है।',
  },
  {
    id: 7,
    badge: 'SCENE 07 // SCORING & REMATCH',
    title: '3 राउंड, पॉइंट्स और री-मैच',
    callout: 'Agents Win: +1 PT each • Imposter Win: +2 PTS • 120s Rematch',
    img: '09-results.jpg',
    caption:
      'एजेंट्स जीतें तो हर एजेंट +1 PT! इम्पोस्टर जीते (या 2nd टाई / सही गेस) तो +2 PTS! Round 3 के बाद होस्ट PLAY AGAIN से नया री-मैच शुरू कर सकता है।',
    voice:
      'हर मैच ठीक 3 राउंड का होता है। अगर एजेंट्स सही इम्पोस्टर को पकड़ लेते हैं (या ड्यूएल में इम्पोस्टर गलत गेस करता है), तो हर एजेंट को +1 पॉइंट मिलता है। अगर इम्पोस्टर बच जाता है, दूसरी बार भी टाई हो जाती है, या ड्यूएल में सही वर्ड गेस कर लेता है, तो इम्पोस्टर को +2 पॉइंट्स मिलते हैं। राउंड 3 के बाद सबसे ज़्यादा पॉइंट्स वाला खिलाड़ी चैंपियन बनता है, और होस्ट "प्ले अगेन" दबाकर 120 सेकंड के अंदर नया री-मैच शुरू कर सकता है।',
  },
  {
    id: 8,
    badge: 'SCENE 08 // OUTRO',
    title: 'अब अपने दोस्तों को चैलेंज करें!',
    callout: 'secret-agent-find-the-imposter.netlify.app',
    img: '01-home.jpg',
    caption:
      'आज ही Secret Agent – Find the Imposter खोलिए, अपना रूम कोड बनाइए और देखिए कौन बनेगा सबसे तेज़ डिटेक्टिव! खेलने के लिए धन्यवाद!',
    voice:
      'तो अब इंतज़ार किस बात का? आज ही सीक्रेट एजेंट — फाइंड द इम्पोस्टर खोलिए, अपना रूम कोड बनाइए और अपने दोस्तों को चैलेंज कीजिए! क्या आप इम्पोस्टर को पकड़ पाएंगे? खेलने के लिए धन्यवाद, मिलते हैं अगले मिशन में!',
  },
];

async function renderSceneSlides(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();
  const slides = [];
  try {
    for (const scene of SCENES) {
      const imgData = fs.readFileSync(path.join(TUTORIAL_DIR, scene.img)).toString('base64');
      const imgBData = scene.imgB
        ? fs.readFileSync(path.join(TUTORIAL_DIR, scene.imgB)).toString('base64')
        : null;

      const mediaHtml = imgBData
        ? `<div class="dual-grid">
             <div class="frame-box"><img src="data:image/jpeg;base64,${imgData}" /></div>
             <div class="frame-box"><img src="data:image/jpeg;base64,${imgBData}" /></div>
           </div>`
        : `<div class="single-frame"><div class="frame-box"><img src="data:image/jpeg;base64,${imgData}" /></div></div>`;

      await page.setContent(
        `<!doctype html>
        <html lang="hi">
        <head>
          <meta charset="utf-8" />
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body {
              width: 1920px; height: 1080px;
              background:
                radial-gradient(circle at 20% 20%, rgba(0,255,136,0.12), transparent 45%),
                radial-gradient(circle at 80% 75%, rgba(0,180,255,0.08), transparent 40%),
                #06080C;
              color: #F4F7FB;
              font-family: "Kohinoor Devanagari", "Devanagari Sangam MN", "SF Pro Display", -apple-system, sans-serif;
              display: flex; flex-direction: column; justify-content: space-between;
              padding: 40px 56px 38px;
              overflow: hidden;
            }
            .top-bar {
              display: flex; align-items: center; justify-content: space-between;
              border-bottom: 1px solid rgba(0,255,136,0.22);
              padding-bottom: 18px;
            }
            .brand { display: flex; align-items: center; gap: 14px; }
            .badge {
              display: inline-block;
              padding: 8px 18px;
              border-radius: 999px;
              background: rgba(0,255,136,0.14);
              border: 1px solid rgba(0,255,136,0.55);
              color: #00FF88;
              font-family: "SF Mono", Menlo, monospace;
              font-size: 20px; font-weight: 700; letter-spacing: 0.12em;
            }
            .title {
              font-size: 40px; font-weight: 800; letter-spacing: -0.01em;
              margin-top: 8px;
            }
            .callout {
              padding: 12px 22px;
              border-radius: 12px;
              background: rgba(20, 26, 36, 0.92);
              border: 1px solid rgba(0,255,136,0.38);
              color: #C9FBE2;
              font-family: "SF Mono", Menlo, monospace;
              font-size: 20px; font-weight: 600;
            }
            .stage {
              flex: 1; display: flex; align-items: center; justify-content: center;
              padding: 26px 0;
            }
            .single-frame { width: 1240px; }
            .dual-grid {
              display: grid; grid-template-columns: 1fr 1fr; gap: 28px; width: 100%;
            }
            .frame-box {
              border-radius: 18px;
              overflow: hidden;
              border: 2px solid rgba(0,255,136,0.45);
              box-shadow: 0 28px 80px rgba(0,0,0,0.72), 0 0 40px rgba(0,255,136,0.10);
              background: #0A0C10;
            }
            .frame-box img {
              display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: cover;
            }
            .caption-bar {
              background: linear-gradient(135deg, rgba(12,16,24,0.96), rgba(10,14,20,0.92));
              border: 1px solid rgba(255,255,255,0.14);
              border-left: 6px solid #00FF88;
              border-radius: 16px;
              padding: 20px 30px;
              display: flex; align-items: center; justify-content: space-between; gap: 24px;
            }
            .caption-text {
              font-size: 28px; line-height: 1.42; font-weight: 600; color: #FFFFFF;
            }
            .step-counter {
              font-family: "SF Mono", Menlo, monospace;
              font-size: 22px; font-weight: 700; color: #00FF88;
              white-space: nowrap;
            }
          </style>
        </head>
        <body>
          <div class="top-bar">
            <div>
              <div class="badge">${scene.badge}</div>
              <div class="title">${scene.title}</div>
            </div>
            <div class="callout">${scene.callout}</div>
          </div>
          <div class="stage">${mediaHtml}</div>
          <div class="caption-bar">
            <div class="caption-text">${scene.caption}</div>
            <div class="step-counter">${String(scene.id).padStart(2, '0')} / 08</div>
          </div>
        </body>
        </html>`,
        { waitUntil: 'load' }
      );
      await page.waitForTimeout(120);
      const outPath = path.join(TMP_DIR, `slide-${scene.id}.png`);
      await page.screenshot({ path: outPath, type: 'png' });
      slides.push(outPath);
      console.log(`  Rendered slide-${scene.id}.png`);
    }
  } finally {
    await ctx.close();
  }
  return slides;
}

function generateSpyMusic(outputPath, totalDurationSec) {
  const pyScript = `
import math, struct, wave
sr = 44100
dur = float(${JSON.stringify(totalDurationSec)})
n_samples = int(sr * dur)
bass_notes = [82.41, 82.41, 98.00, 82.41, 87.31, 82.41, 73.42, 77.78] # E2 spy chromatic pulse
pad_freqs = [164.81, 196.00, 246.94] # Em atmospheric pad
step_dur = 0.55

with wave.open(${JSON.stringify(outputPath)}, 'w') as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(sr)
    buf = bytearray()
    for i in range(n_samples):
        t = i / sr
        step = int(t / step_dur) % len(bass_notes)
        local_t = t % step_dur
        env = math.exp(-local_t * 6.5)
        f_bass = bass_notes[step]
        bass = (0.55 * math.sin(2 * math.pi * f_bass * t) + 0.18 * math.sin(2 * math.pi * f_bass * 2 * t)) * env

        # Moody evolving spy pad
        pad = 0.0
        for pf in pad_freqs:
            pad += math.sin(2 * math.pi * pf * t)
        pad *= 0.08 * (0.65 + 0.35 * math.sin(2 * math.pi * 0.11 * t))

        # Subtle espionage clock tick every half-beat
        tick_t = t % (step_dur / 2.0)
        tick = 0.0
        if tick_t < 0.02:
            tick = math.sin(2 * math.pi * 1900 * tick_t) * math.exp(-tick_t * 220) * 0.08

        # Master fade in/out
        fade = 1.0
        if t < 1.5: fade = t / 1.5
        elif t > dur - 2.5: fade = max(0.0, (dur - t) / 2.5)

        val = (bass + pad + tick) * 0.65 * fade
        val = max(-0.95, min(0.95, val))
        s = int(val * 32767)
        buf += struct.pack('<hh', s, s)
        if len(buf) >= 65536:
            wf.writeframes(buf)
            buf.clear()
    if buf:
        wf.writeframes(buf)
`;
  execFileSync('python3', ['-c', pyScript], { stdio: 'inherit' });
}

function buildVideo(slides) {
  const voiceWavs = [];
  const durations = [];
  const srtLines = [];
  let cursor = 0;

  for (let i = 0; i < SCENES.length; i++) {
    const scene = SCENES[i];
    const aiffPath = path.join(TMP_DIR, `vo-${scene.id}.aiff`);
    const wavPath = path.join(TMP_DIR, `vo-${scene.id}.wav`);
    execFileSync('say', ['-v', 'Lekha', '-r', '168', '-o', aiffPath, scene.voice]);
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-i', aiffPath,
      '-ar', '44100', '-ac', '2',
      '-af', 'apad=pad_dur=0.6',
      wavPath,
    ]);
    const dur = probeDuration(wavPath);
    voiceWavs.push(wavPath);
    durations.push(dur);

    srtLines.push(
      `${scene.id}\n${formatSrtTime(cursor)} --> ${formatSrtTime(cursor + dur - 0.1)}\n${scene.caption}\n`
    );
    cursor += dur;
    console.log(`  Scene ${scene.id} VO duration: ${dur.toFixed(2)}s`);
  }

  fs.mkdirSync(VIDEO_DIR, { recursive: true });
  fs.writeFileSync(OUTPUT_SRT, srtLines.join('\n'), 'utf-8');
  console.log(`  Wrote ${path.relative(ROOT, OUTPUT_SRT)} (total ${cursor.toFixed(2)}s)`);

  // Concatenate voice-over track
  const voListPath = path.join(TMP_DIR, 'vo-list.txt');
  fs.writeFileSync(voListPath, voiceWavs.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
  const fullVoPath = path.join(TMP_DIR, 'full-vo.wav');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', voListPath, '-c', 'copy', fullVoPath]);

  // Synthesize original spy music matching exact total duration
  const musicPath = path.join(TMP_DIR, 'spy-music.wav');
  console.log('  Synthesizing original spy background music...');
  generateSpyMusic(musicPath, cursor + 0.5);

  // Mix voice-over + low-volume spy music
  const mixedAudioPath = path.join(TMP_DIR, 'mixed-audio.wav');
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-i', fullVoPath,
    '-i', musicPath,
    '-filter_complex', '[0:a]volume=1.0[vo];[1:a]volume=0.14[bgm];[vo][bgm]amix=inputs=2:duration=first:dropout_transition=2[out]',
    '-map', '[out]',
    '-ar', '44100', '-ac', '2',
    mixedAudioPath,
  ]);

  // Render each slide into a crisp short video segment with smooth fade-in/out
  const segPaths = [];
  for (let i = 0; i < SCENES.length; i++) {
    const segPath = path.join(TMP_DIR, `seg-${i + 1}.mp4`);
    const dur = durations[i];
    const fadeOutStart = Math.max(0, dur - 0.35).toFixed(3);
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-loop', '1',
      '-t', dur.toFixed(3),
      '-i', slides[i],
      '-vf', `fade=t=in:st=0:d=0.35,fade=t=out:st=${fadeOutStart}:d=0.35,format=yuv420p`,
      '-r', '30',
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '27',
      '-tune', 'stillimage',
      '-an',
      segPath,
    ]);
    segPaths.push(segPath);
  }

  // Concat video segments and mux with mixed Hindi VO + spy BGM
  const segListPath = path.join(TMP_DIR, 'seg-list.txt');
  fs.writeFileSync(segListPath, segPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
  const silentVideoPath = path.join(TMP_DIR, 'silent.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', segListPath, '-c', 'copy', silentVideoPath]);

  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-i', silentVideoPath,
    '-i', mixedAudioPath,
    '-c:v', 'copy',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-shortest',
    '-movflags', '+faststart',
    OUTPUT_MP4,
  ]);
}

async function main() {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(STORE_FILE), { recursive: true });
  if (fs.existsSync(STORE_FILE)) fs.rmSync(STORE_FILE, { force: true });

  console.log('1. Starting isolated Vite server on port', PORT);
  const viteProc = spawn(
    'npx',
    ['vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
    {
      cwd: ROOT,
      stdio: 'ignore',
      env: {
        ...process.env,
        LOCAL_STORE_FILE: STORE_FILE,
        ALLOWED_ORIGINS: `${BASE_URL},http://localhost:${PORT}`,
        NETLIFY: '',
        NETLIFY_SITE_ID: '',
        NETLIFY_BLOBS_TOKEN: '',
      },
    }
  );

  let browser;
  try {
    await waitForServer(BASE_URL);
    console.log('2. Launching Chromium & capturing real 3-player screenshots...');
    browser = await chromium.launch({ executablePath: resolveChromiumPath() });
    await captureScreenshots(browser);

    console.log('3. Rendering 1920x1080 Hindi caption scene slides...');
    const slides = await renderSceneSlides(browser);

    console.log('4. Generating Hindi VO (Lekha), original spy music, SRT & final MP4...');
    buildVideo(slides);

    const sizeMb = (fs.statSync(OUTPUT_MP4).size / (1024 * 1024)).toFixed(2);
    console.log(`\nDONE! Video saved to ${path.relative(ROOT, OUTPUT_MP4)} (${sizeMb} MB)`);
  } finally {
    if (browser) await browser.close();
    viteProc.kill('SIGTERM');
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
    if (fs.existsSync(STORE_FILE)) fs.rmSync(STORE_FILE, { force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
