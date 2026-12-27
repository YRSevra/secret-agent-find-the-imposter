/**
 * V0.5.0 Complete Hindi Gameplay Masterclass Generator
 *
 * 1. Spins up an isolated local Vite server (port 5182, `.netlify/video-rooms.json`).
 * 2. Captures REAL 1280x720 screenshots of the redesigned v0.5.0 Warm-Ivory UI
 *    from a genuine 3-player match + Practice Round into `public/tutorial/`.
 * 3. Renders a crisp 1280x720 thumbnail (`public/tutorial/masterclass-thumbnail.jpg`).
 * 4. Renders 10 editorial 1920x1080 Hindi Masterclass slides with Devanagari captions.
 * 5. Voices all 10 scenes via macOS `say -v Lekha` (hi_IN) -> ~5.5 minutes total.
 * 6. Outputs exact synced:
 *    - `public/videos/secret-agent-hindi-masterclass.mp4`
 *    - `public/videos/subtitles-hi.vtt`
 *    - `video-tutorial/subtitles-hi.srt`
 *    - `src/config/videoChapters.json`
 */

import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const PORT = 5182;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const STORE_FILE = path.join(ROOT, '.netlify', 'masterclass-rooms.json');
const TUTORIAL_DIR = path.join(ROOT, 'public', 'tutorial');
const PUBLIC_VIDEO_DIR = path.join(ROOT, 'public', 'videos');
const DOCS_VIDEO_DIR = path.join(ROOT, 'video-tutorial');
const OUTPUT_MP4 = path.join(PUBLIC_VIDEO_DIR, 'secret-agent-hindi-masterclass.mp4');
const OUTPUT_VTT = path.join(PUBLIC_VIDEO_DIR, 'subtitles-hi.vtt');
const OUTPUT_SRT = path.join(DOCS_VIDEO_DIR, 'subtitles-hi.srt');
const OUTPUT_CHAPTERS = path.join(ROOT, 'src', 'config', 'videoChapters.json');
const OUTPUT_THUMB = path.join(TUTORIAL_DIR, 'masterclass-thumbnail.jpg');
const TMP_DIR = path.join(os.tmpdir(), `secret-agent-masterclass-${Date.now()}`);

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
  throw new Error(`Timed out waiting for Vite server at ${url}`);
}

function readRoom(code) {
  const store = JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8'));
  return store.rooms[`room_${code.toUpperCase()}`]?.data ?? null;
}

function mutateRoom(code, updater) {
  const store = JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8'));
  const entry = store.rooms[`room_${code.toUpperCase()}`];
  updater(entry.data);
  entry.data.version += 1;
  entry.version = entry.data.version;
  entry.updatedAt = new Date().toISOString();
  entry.data.updatedAt = entry.updatedAt;
  fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

function fmtTime(sec, comma) {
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
    comma +
    String(ms).padStart(3, '0')
  );
}

function probeDuration(filePath) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf-8' }
  ).trim();
  return parseFloat(out);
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

    // Dismiss welcome banner for clean hero shot
    await pageA.addInitScript(() => localStorage.setItem('secret_agent_welcome_dismissed_v5', '1'));
    await pageA.goto(BASE_URL, { waitUntil: 'networkidle' });
    await pageA.getByRole('button', { name: /DEPLOY \/ PLAY NOW/i }).waitFor();
    await shot(pageA, '01-home.jpg');

    // Practice round clue comparison shot
    await pageA.goto(`${BASE_URL}/practice`, { waitUntil: 'networkidle' });
    await pageA.getByRole('button', { name: /PRACTICE SHURU KAREIN/i }).click();
    await pageA.getByRole('button', { name: /TAP KAREIN — ROLE DEKHEIN/i }).click();
    await pageA.getByRole('button', { name: /AB CLUES DEKHEIN/i }).click();
    await pageA.getByRole('button', { name: /KABIR/i }).click();
    await pageA.evaluate(() => window.scrollTo(0, 0));
    await shot(pageA, '10-practice.jpg');

    // Create Room
    await pageA.goto(BASE_URL, { waitUntil: 'networkidle' });
    await pageA.getByRole('button', { name: /DEPLOY \/ PLAY NOW/i }).click();
    await pageA.getByRole('button', { name: /CREATE ROOM/i }).click();
    await pageA.getByPlaceholder('e.g. AGENT_CIPHER').fill('AARAV');
    await pageA.getByRole('button', { name: /CLASSIC/i }).click();
    await shot(pageA, '02-create-room.jpg');

    await pageA.getByRole('button', { name: /GENERATE ROOM & ENTER TERMINAL/i }).click();
    await pageA.waitForURL(/\/room\/[A-Z0-9]{6}$/);
    const code = pageA.url().match(/\/room\/([A-Z0-9]{6})$/)[1];

    // Join Room
    await pageB.goto(BASE_URL, { waitUntil: 'networkidle' });
    await pageB.getByRole('button', { name: /DEPLOY \/ PLAY NOW/i }).click();
    await pageB.getByPlaceholder('e.g. SHADOW_RECON').fill('PRIYA');
    await pageB.getByPlaceholder('XK79PQ').fill(code);
    await shot(pageB, '03-join-room.jpg');

    await pageB.getByRole('button', { name: /VALIDATE & ENTER ROOM/i }).click();
    await pageB.waitForURL(new RegExp(`/room/${code}$`));

    await pageC.goto(BASE_URL, { waitUntil: 'networkidle' });
    await pageC.getByRole('button', { name: /DEPLOY \/ PLAY NOW/i }).click();
    await pageC.getByPlaceholder('e.g. SHADOW_RECON').fill('ROHAN');
    await pageC.getByPlaceholder('XK79PQ').fill(code);
    await pageC.getByRole('button', { name: /VALIDATE & ENTER ROOM/i }).click();
    await pageC.waitForURL(new RegExp(`/room/${code}$`));

    for (const p of [pageA, pageB, pageC]) {
      await p.getByRole('button', { name: /CONFIRM READY/i }).click();
    }
    await pageA.getByRole('button', { name: /START MISSION/i }).waitFor();
    await pageA.waitForTimeout(500);
    await shot(pageA, '04-lobby.jpg');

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
    const impId = room.currentRound.imposterPlayerId;
    const impIdx = sessions.findIndex((s) => s?.playerId === impId);
    const agentIdxs = [0, 1, 2].filter((i) => i !== impIdx);
    const agentPage = pages[agentIdxs[0]];
    const imposterPage = pages[impIdx];

    await agentPage.getByText(/SECRET WORD/i).first().waitFor();
    await agentPage.evaluate(() => window.scrollTo(0, 0));
    await shot(agentPage, '05-role-agent.jpg');

    await imposterPage.getByText(/IMPOSTER/i).first().waitFor();
    await imposterPage.evaluate(() => window.scrollTo(0, 0));
    await shot(imposterPage, '06-role-imposter.jpg');

    await pageA.getByRole('button', { name: /OPEN INTERROGATION ARENA/i }).click();
    for (const p of pages) {
      await p.waitForURL(new RegExp(`/room/${code}/discussion$`));
    }
    const chatBox = agentPage.locator('input[placeholder*="Broadcast" i]').first();
    if (await chatBox.count()) {
      await chatBox.fill('Doston, smart clue dena — exact word mat batana!');
      await chatBox.press('Enter');
      await agentPage.waitForTimeout(600);
    }
    await agentPage.evaluate(() => window.scrollTo(0, 0));
    await shot(agentPage, '07-discussion.jpg');

    mutateRoom(code, (r) => {
      r.currentDiscussion.status = 'COMPLETED';
      r.currentDiscussion.currentPhase = 'COMPLETED';
    });
    await pageA.getByRole('button', { name: /COMMENCE CLASSIFIED VOTING/i }).click();
    for (const p of pages) {
      await p.waitForURL(new RegExp(`/room/${code}/voting$`));
    }
    await agentPage.locator('div.cursor-pointer', { hasText: names[impIdx] }).first().click();
    await agentPage.evaluate(() => window.scrollTo(0, 0));
    await shot(agentPage, '08-voting.jpg');

    await agentPage.getByRole('button', { name: /SEAL & CAST VOTE/i }).click();
    await agentPage.getByRole('button', { name: /CONFIRM & SEAL/i }).click();
    await pages[agentIdxs[1]].locator('div.cursor-pointer', { hasText: names[impIdx] }).first().click();
    await pages[agentIdxs[1]].getByRole('button', { name: /SEAL & CAST VOTE/i }).click();
    await pages[agentIdxs[1]].getByRole('button', { name: /CONFIRM & SEAL/i }).click();
    await imposterPage.locator('div.cursor-pointer', { hasText: names[agentIdxs[0]] }).first().click();
    await imposterPage.getByRole('button', { name: /SEAL & CAST VOTE/i }).click();
    await imposterPage.getByRole('button', { name: /CONFIRM & SEAL/i }).click();

    await pageA.getByText(/MISSION ACCOMPLISHED/i).waitFor();
    await pageA.evaluate(() => window.scrollTo(0, 0));
    await shot(pageA, '09-results.jpg');
  } finally {
    await ctxA.close();
    await ctxB.close();
    await ctxC.close();
  }
}

const SCENES = [
  {
    id: 'intro',
    chapterLabel: 'Intro',
    badge: 'SCENE 01 // MASTERCLASS INTRO',
    title: 'Secret Agent – Find the Imposter',
    callout: 'Online Multiplayer • 2–8 Players • Free & No Login',
    img: '01-home.jpg',
    caption:
      'नमस्ते एजेंट्स! Secret Agent में आपका स्वागत है — एक मज़ेदार सोशल डिडक्शन गेम जिसमें 1 खिलाड़ी चुपके से इम्पोस्टर होता है।',
    voice:
      'नमस्ते एजेंट्स! स्वागत है सीक्रेट एजेंट — फाइंड द इम्पोस्टर की कम्पलीट हिंदी मास्टरक्लास में। अगर आप पहली बार यह गेम खेल रहे हैं, तो अगले पाँच मिनट में आप प्रो प्लेयर बन जाएंगे! यह एक ऑनलाइन मल्टीप्लेयर सोशल डिडक्शन गेम है जिसे आप बिना किसी लॉगिन के अपने दोस्तों के साथ फोन या लैपटॉप पर खेल सकते हैं। हर राउंड में सभी लॉयल एजेंट्स को एक ही सीक्रेट वर्ड मिलता है, लेकिन सिर्फ़ एक खिलाड़ी इम्पोस्टर होता है जिसे वह वर्ड बिल्कुल पता नहीं होता।',
  },
  {
    id: 'room',
    chapterLabel: 'Create Room',
    badge: 'SCENE 02 // CREATE & JOIN',
    title: 'रूम बनाएं और दोस्तों को जोड़ें',
    callout: '6-Letter Code → CONFIRM READY → START MISSION',
    img: '02-create-room.jpg',
    imgB: '04-lobby.jpg',
    caption:
      'DEPLOY / PLAY NOW दबाएं → CREATE ROOM से 6-अक्षरों का कोड बनाएं। दोस्त कोड से JOIN करके READY दबाएं, फिर होस्ट START MISSION दबाता है।',
    voice:
      'रूम बनाना बहुत आसान है। होमपेज पर "डिप्लॉय / प्ले नाउ" बटन दबाएं और "क्रिएट रूम" टैब चुनें। अपना नाम और अवतार चुनिए, फिर क्लासिक मोड (3 से 8 खिलाड़ियों के लिए) या ड्यूएल मोड (ठीक 2 खिलाड़ियों के लिए) सिलेक्ट करें। "जेनरेट रूम" पर क्लिक करते ही आपका 6 अक्षरों वाला प्राइवेट कोड तैयार हो जाएगा। यही कोड दोस्तों को व्हाट्सऐप पर भेजें। सभी दोस्त कोड से जॉइन करके "कन्फ़र्म रेडी" दबाएंगे, और जब सब रेडी हो जाएं, तो होस्ट "स्टार्ट मिशन" दबाकर गेम शुरू कर देगा!',
  },
  {
    id: 'roles',
    chapterLabel: 'Roles',
    badge: 'SCENE 03 // AGENT VS IMPOSTER',
    title: 'किसको क्या दिखता है? (100% प्राइवेट)',
    callout: 'Agent: Secret Word Visible • Imposter: Hidden on Server',
    img: '05-role-agent.jpg',
    imgB: '06-role-imposter.jpg',
    caption:
      'एजेंट को सीक्रेट वर्ड और कैटेगरी मिलती है। इम्पोस्टर को कुछ नहीं दिखता — अपनी स्क्रीन किसी दोस्त को मत दिखाना!',
    voice:
      'गेम शुरू होते ही सर्वर हर खिलाड़ी को उसका प्राइवेट रोल देता है। मान लीजिए तीन खिलाड़ी हैं — आरो, प्रिया और रोहन। जो खिलाड़ी एजेंट बनता है, उसकी स्क्रीन पर सीक्रेट वर्ड और कैटेगरी साफ दिखती है। लेकिन जो खिलाड़ी इम्पोस्टर होता है, उसकी स्क्रीन पर दोनों पूरी तरह छिपे रहते हैं! ध्यान रहे — किसी दोस्त के पास बैठकर खेल रहे हों तो "कंसील डोज़ियर" बटन से स्क्रीन तुरंत छुपा सकते हैं। एजेंट्स का लक्ष्य इम्पोस्टर को पकड़ना है, और इम्पोस्टर का लक्ष्य चुपचाप बचकर निकलना है।',
  },
  {
    id: 'clues',
    chapterLabel: 'Good Clues',
    badge: 'SCENE 04 // CLUE STRATEGY',
    title: 'अच्छा क्लू कैसे दें? (PIZZA Example)',
    callout: 'Smart Clue = Safe Hint • Too Obvious = Word Leak!',
    img: '10-practice.jpg',
    caption:
      'Smart Clue: "गरम और स्लाइस में खाते हैं" ✅ | Risky: "Cheesy Italian Bread" ⚠️ | Suspicious: "बहुत टेस्टी है!" 🚩',
    voice:
      'अब सबसे ज़रूरी बात — अच्छा क्लू कैसे दें! मान लीजिए सीक्रेट वर्ड है "पिज़्ज़ा"। रोहन बोलता है: "गरम आता है और स्लाइस करके खाते हैं।" यह एक स्मार्ट क्लू है — बाकी एजेंट्स तुरंत समझ जाएंगे कि रोहन सच बोल रहा है, पर इम्पोस्टर को सीधा नाम नहीं मिलेगा। दूसरी तरफ़ मीरा कहती है: "चीज़ी इटैलियन ब्रेड जो बॉक्स में पार्टी में आती है!" यह बहुत रिस्की क्लू है क्योंकि इससे इम्पोस्टर आसानी से वर्ड गेस कर सकता है। और अगर कोई बोले "बहुत टेस्टी होता है, सबको पसंद है" — तो वह बहुत वेग है, क्योंकि यह हर खाने पर लागू होता है!',
  },
  {
    id: 'detect',
    chapterLabel: 'Find Imposter',
    badge: 'SCENE 05 // DETECTIVE SKILLS',
    title: 'इम्पोस्टर को कैसे पहचानें?',
    callout: 'Compare Clues • Spot Generic / Copied / Off-Topic Answers',
    img: '10-practice.jpg',
    customCards: [
      { label: '🚩 1. GENERIC ANSWERS', text: '“अच्छा है / मज़ा आता है” जैसे उत्तर हर चीज़ पर फिट होते हैं।' },
      { label: '🚩 2. COPY-CAT CLUES', text: 'जो खिलाड़ी पहले बोले गए क्लू को बस घुमाकर दोहराए।' },
      { label: '🚩 3. OFF-TOPIC HINT', text: 'जिसका जवाब सीक्रेट वर्ड से मेल न खाए या गोलमोल हो।' },
      { label: '✅ 4. FOLLOW-UP TEST', text: 'छोटा स्मार्ट सवाल पूछो — जैसे “इसका शेप या इस्तेमाल कैसा है?”' },
    ],
    caption:
      'सभी क्लू आपस में कंपेयर करें! बिना सबूत किसी पर शक न करें — एक स्मार्ट फॉलो-अप सवाल से असली इम्पोस्टर तुरंत पकड़ में आता है।',
    voice:
      'इम्पोस्टर पकड़ने के चार गोल्डन नियम याद रखिए! पहला: जेनेरिक या गोलमोल जवाब पकड़िए — जैसे "यह बहुत फेमस है" या "मज़ा आता है"। दूसरा: कॉपी-कैट प्लेयर्स पर नज़र रखिए जो पहले वाले खिलाड़ी का ही क्लू घुमाकर बोल देते हैं। तीसरा: ऑफ-टॉपिक या उल्टा जवाब नोट कीजिए। और चौथा: एक छोटा फॉलो-अप सवाल पूछिए! जैसे पिज़्ज़ा वाले राउंड में आप कबीर से पूछ सकते हैं "इसका शेप कैसा होता है?" असली एजेंट झट से गोल या ट्रायंगल स्लाइस बताएगा, लेकिन इम्पोस्टर कन्फ़्यूज़ हो जाएगा!',
  },
  {
    id: 'discussion',
    chapterLabel: 'Discussion',
    badge: 'SCENE 06 // 90s DISCUSSION ARENA',
    title: '90 सेकंड के डिस्कशन में क्या बोलें?',
    callout: 'Turn-by-Turn Direct Q&A + Live Radio Chat (EN / HI / GU)',
    img: '07-discussion.jpg',
    caption:
      'होस्ट पहले सवाल पूछता है, फिर हर खिलाड़ी एक-एक करके! चैट में शांत रहकर सबूत शेयर करें — कभी भी सीक्रेट वर्ड सीधे मत लिखें।',
    voice:
      'डिस्कशन एरीना ठीक 90 सेकंड चलता है। सबसे पहले होस्ट किसी दूसरे खिलाड़ी से डायरेक्ट सवाल पूछता है, और सिर्फ़ वही खिलाड़ी उसका ऑफ़िशियल जवाब देता है। इसके बाद बारी-बारी से हर खिलाड़ी को सवाल पूछने का मौका मिलता है। साइड में लाइव रेडियो चैट भी है जहाँ आप हिंदी, इंग्लिश या गुजराती में अपनी थ्योरी शेयर कर सकते हैं। याद रहे: खुद का बचाव करते समय शांत रहिए, दूसरे खिलाड़ियों के सबूत मिलाइए, और किसी भी हाल में सीक्रेट वर्ड चैट में मत लिखिए!',
  },
  {
    id: 'voting',
    chapterLabel: 'Voting',
    badge: 'SCENE 07 // SECRET VOTING & REVOTE',
    title: '60 सेकंड वोटिंग और टाई रूल',
    callout: 'No Self-Vote • Secret Ballot • 1st Tie → 30s + 60s Revote',
    img: '08-voting.jpg',
    caption:
      'सबसे संदिग्ध खिलाड़ी पर टैप करके SEAL & CAST VOTE दबाएं। 1st टाई = 30s डिस्कशन + 60s री-वोट। 2nd टाई = इम्पोस्टर जीत (+2 PTS)!',
    voice:
      'क्लासिक मोड में डिस्कशन खत्म होते ही 60 सेकंड की सीक्रेट वोटिंग शुरू होती है। जिस खिलाड़ी के क्लू सबसे कमज़ोर या संदिग्ध लगे, उसके कार्ड पर टैप करके "सील एंड कास्ट वोट" दबाइए। आप खुद को वोट नहीं दे सकते, और रिज़ल्ट से पहले किसी को आपका वोट नहीं दिखता! अगर पहली वोटिंग टाई हो जाए, तो 30 सेकंड के टाई डिस्कशन के बाद सिर्फ़ टाई खिलाड़ियों के बीच 60 सेकंड का री-वोट होता है। अगर दूसरी बार भी टाई रह गया, तो इम्पोस्टर बचकर जीत जाता है!',
  },
  {
    id: 'modes',
    chapterLabel: 'Duel vs Classic',
    badge: 'SCENE 08 // GAME MODES',
    title: 'क्लासिक मोड (3–8P) बनाम ड्यूएल मोड (2P)',
    callout: 'Classic: Voting & Revote • Duel: 45s One-Shot Word Guess',
    img: '04-lobby.jpg',
    customCards: [
      { label: 'CLASSIC MODE (3–8 PLAYERS)', text: '90s Discussion → 60s Secret Voting → 30s Tie + 60s Revote if tied.' },
      { label: 'DUEL MODE (EXACTLY 2 PLAYERS)', text: '90s Discussion → No Voting! Imposter gets 1 attempt (45s) to guess the word.' },
    ],
    caption:
      'सिर्फ़ 2 दोस्त हैं? ड्यूएल मोड चुनिए — वहाँ वोटिंग नहीं होती, बल्कि इम्पोस्टर 45 सेकंड में एक बार सीक्रेट वर्ड गेस करता है!',
    voice:
      'सीक्रेट एजेंट में दो शानदार मोड हैं। क्लासिक मोड 3 से 8 खिलाड़ियों के लिए है, जहाँ 90 सेकंड के डिस्कशन के बाद सीक्रेट वोटिंग और री-वोट होता है। वहीं अगर आप सिर्फ़ दो दोस्त हैं, तो ड्यूएल मोड चुनिए! ड्यूएल में वोटिंग नहीं होती — डिस्कशन खत्म होते ही इम्पोस्टर को 45 सेकंड में सिर्फ़ एक बार सीक्रेट वर्ड गेस करने का मौका मिलता है। सर्वर कैपिटल या छोटे लेटर्स इग्नोर करके जवाब चेक करता है। सही गेस मतलब इम्पोस्टर की जीत!',
  },
  {
    id: 'scoring',
    chapterLabel: 'Winning',
    badge: 'SCENE 09 // SCORING & REMATCH',
    title: 'पॉइंट्स सिस्टम और 3-राउंड मैच',
    callout: 'Agents Win: +1 PT each • Imposter Win: +2 PTS • 120s Rematch',
    img: '09-results.jpg',
    caption:
      'हर मैच 3 राउंड का होता है। Round 3 के बाद सबसे ज़्यादा पॉइंट्स वाला खिलाड़ी चैंपियन! फिर होस्ट PLAY AGAIN से नया री-मैच शुरू कर सकता है।',
    voice:
      'अब पॉइंट्स समझते हैं। हर मैच ठीक 3 राउंड का होता है और हर राउंड में रोल और सीक्रेट वर्ड बदल जाते हैं। अगर एजेंट्स सही इम्पोस्टर को पकड़ लें — या ड्यूएल में इम्पोस्टर गलत गेस करे या टाइम आउट हो जाए — तो हर एजेंट को +1 पॉइंट मिलता है। वहीं अगर एजेंट गलती से बाहर हो जाए, दूसरी बार भी टाई हो जाए, या ड्यूएल में सही वर्ड गेस हो जाए — तो इम्पोस्टर को +2 पॉइंट्स मिलते हैं! राउंड 3 के बाद सबसे ज़्यादा स्कोर वाला चैंपियन बनता है, और होस्ट 120 सेकंड के अंदर नया री-मैच शुरू कर सकता है।',
  },
  {
    id: 'tips',
    chapterLabel: 'Pro Tips',
    badge: 'SCENE 10 // PRO TIPS & OUTRO',
    title: 'जीत के प्रो टिप्स और अब आप खेलें!',
    callout: 'secret-agent-find-the-imposter.netlify.app',
    img: '01-home.jpg',
    customCards: [
      { label: '💡 TIP 1', text: 'शुरुआत में 60s Practice Round खेलकर गेम अच्छे से समझ लें।' },
      { label: '💡 TIP 2', text: 'गेम के दौरान कभी भी ऊपर HELP बटन दबाकर शॉर्ट हिंदी गाइड देखें।' },
      { label: '💡 TIP 3', text: 'Android Chrome से Install करें — Updates अपने आप आ जाएंगे!' },
    ],
    caption:
      'आज ही अपना रूम बनाएं, दोस्तों को कोड भेजें, और देखें सबसे तेज़ डिटेक्टिव कौन बनता है! खेलने के लिए धन्यवाद!',
    voice:
      'जाते-जाते तीन प्रो टिप्स! पहला — अगर अभी भी कोई कन्फ़्यूज़न है तो होमपेज पर 60 सेकंड का प्रैक्टिस राउंड ज़रूर ट्राय करें। दूसरा — लाइव मैच में ऊपर दिया गया हेल्प बटन दबाकर कभी भी शॉर्ट हिंदी गाइड खोल सकते हैं। और तीसरा — एंड्रॉइड क्रोम में ऐप इंस्टॉल कर लीजिए ताकि गेम फुल-स्क्रीन चले और नए अपडेट्स बिना अनइंस्टॉल किए मिलें। तो अब अपने दोस्तों को चैलेंज कीजिए! मिलते हैं अगले मिशन में — धन्यवाद!',
  },
];

async function renderThumbnail(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const homeB64 = fs.readFileSync(path.join(TUTORIAL_DIR, '01-home.jpg')).toString('base64');
  await page.setContent(`<!doctype html>
    <html lang="hi"><head><meta charset="utf-8" /><style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        width: 1280px; height: 720px;
        background: #FBF8F3;
        color: #171C24;
        font-family: "Kohinoor Devanagari", "Avenir Next", sans-serif;
        display: grid; grid-template-columns: 1.05fr 1fr; align-items: center;
        gap: 36px; padding: 48px 56px;
        background-image: radial-gradient(rgba(14,111,86,0.12) 1.5px, transparent 1.5px);
        background-size: 28px 28px;
      }
      .pill {
        display: inline-block; padding: 8px 18px; border-radius: 999px;
        background: #0E6F56; color: #FFFFFF; font-family: "SF Mono", Menlo, monospace;
        font-size: 18px; font-weight: 800; letter-spacing: 0.1em; margin-bottom: 18px;
      }
      h1 { font-size: 62px; line-height: 1.05; font-weight: 900; margin-bottom: 14px; }
      .em { color: #0E6F56; }
      .sub { font-size: 32px; font-weight: 800; color: #C0362C; margin-bottom: 18px; }
      .meta { font-size: 22px; color: #596170; font-weight: 600; }
      .frame {
        border-radius: 20px; overflow: hidden;
        border: 4px solid #0E6F56;
        box-shadow: 0 24px 60px rgba(23,28,36,0.22);
        transform: rotate(-2deg);
      }
      .frame img { width: 100%; display: block; }
    </style></head>
    <body>
      <div>
        <div class="pill">HINDI MASTERCLASS</div>
        <h1>SECRET <span class="em">AGENT</span></h1>
        <div class="sub">इम्पोस्टर को कैसे पकड़ें?</div>
        <div class="meta">Complete Guide • Clues • Voting • Pro Tips</div>
      </div>
      <div class="frame"><img src="data:image/jpeg;base64,${homeB64}" /></div>
    </body></html>`);
  await page.waitForTimeout(100);
  await page.screenshot({ path: OUTPUT_THUMB, type: 'jpeg', quality: 86 });
  await ctx.close();
  console.log('  Rendered public/tutorial/masterclass-thumbnail.jpg');
}

async function renderSceneSlides(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();
  const slides = [];
  try {
    for (let i = 0; i < SCENES.length; i++) {
      const s = SCENES[i];
      const imgData = fs.readFileSync(path.join(TUTORIAL_DIR, s.img)).toString('base64');
      const imgBData = s.imgB ? fs.readFileSync(path.join(TUTORIAL_DIR, s.imgB)).toString('base64') : null;

      let stageHtml;
      if (s.customCards) {
        stageHtml = `<div class="split-stage">
          <div class="frame-box"><img src="data:image/jpeg;base64,${imgData}" /></div>
          <div class="cards-col">
            ${s.customCards
              .map(
                (c) => `<div class="tip-card">
                  <div class="tip-label">${c.label}</div>
                  <div class="tip-text">${c.text}</div>
                </div>`
              )
              .join('')}
          </div>
        </div>`;
      } else if (imgBData) {
        stageHtml = `<div class="dual-grid">
          <div class="frame-box"><img src="data:image/jpeg;base64,${imgData}" /></div>
          <div class="frame-box"><img src="data:image/jpeg;base64,${imgBData}" /></div>
        </div>`;
      } else {
        stageHtml = `<div class="single-frame"><div class="frame-box"><img src="data:image/jpeg;base64,${imgData}" /></div></div>`;
      }

      await page.setContent(`<!doctype html>
        <html lang="hi"><head><meta charset="utf-8" /><style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            width: 1920px; height: 1080px;
            background: #FBF8F3;
            background-image: radial-gradient(rgba(14,111,86,0.08) 1.5px, transparent 1.5px);
            background-size: 32px 32px;
            color: #171C24;
            font-family: "Kohinoor Devanagari", "Devanagari Sangam MN", "Avenir Next", sans-serif;
            display: flex; flex-direction: column; justify-content: space-between;
            padding: 38px 54px 36px; overflow: hidden;
          }
          .top-bar {
            display: flex; align-items: center; justify-content: space-between;
            border-bottom: 2px solid #E2D9C8; padding-bottom: 16px;
          }
          .badge {
            display: inline-block; padding: 7px 16px; border-radius: 999px;
            background: rgba(14,111,86,0.12); border: 1.5px solid #0E6F56;
            color: #0E6F56; font-family: "SF Mono", Menlo, monospace;
            font-size: 18px; font-weight: 800; letter-spacing: 0.1em;
          }
          .title { font-size: 42px; font-weight: 900; margin-top: 8px; color: #171C24; }
          .callout {
            padding: 12px 20px; border-radius: 12px;
            background: #FFFFFF; border: 1.5px solid #CCC0AA;
            color: #0E6F56; font-family: "SF Mono", Menlo, monospace;
            font-size: 18px; font-weight: 700;
            box-shadow: 0 6px 18px rgba(23,28,36,0.07);
          }
          .stage { flex: 1; display: flex; align-items: center; justify-content: center; padding: 24px 0; }
          .single-frame { width: 1220px; }
          .dual-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; width: 100%; }
          .split-stage { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 32px; width: 100%; align-items: center; }
          .cards-col { display: flex; flex-direction: column; gap: 16px; }
          .tip-card {
            background: #FFFFFF; border: 1.5px solid #E2D9C8;
            border-left: 6px solid #0E6F56; border-radius: 16px;
            padding: 18px 22px; box-shadow: 0 8px 20px rgba(23,28,36,0.06);
          }
          .tip-label { font-family: "SF Mono", Menlo, monospace; font-size: 18px; font-weight: 800; color: #0E6F56; margin-bottom: 4px; }
          .tip-text { font-size: 24px; font-weight: 600; color: #171C24; line-height: 1.35; }
          .frame-box {
            border-radius: 18px; overflow: hidden;
            border: 3px solid #0E6F56;
            box-shadow: 0 22px 54px rgba(23,28,36,0.16);
            background: #FFFFFF;
          }
          .frame-box img { display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: cover; }
          .caption-bar {
            background: #FFFFFF; border: 1.5px solid #E2D9C8;
            border-left: 7px solid #0E6F56; border-radius: 16px;
            padding: 20px 28px; display: flex; align-items: center; justify-content: space-between; gap: 24px;
            box-shadow: 0 10px 24px rgba(23,28,36,0.08);
          }
          .caption-text { font-size: 27px; line-height: 1.4; font-weight: 700; color: #171C24; }
          .step-counter { font-family: "SF Mono", Menlo, monospace; font-size: 22px; font-weight: 800; color: #0E6F56; white-space: nowrap; }
        </style></head>
        <body>
          <div class="top-bar">
            <div><div class="badge">${s.badge}</div><div class="title">${s.title}</div></div>
            <div class="callout">${s.callout}</div>
          </div>
          <div class="stage">${stageHtml}</div>
          <div class="caption-bar">
            <div class="caption-text">${s.caption}</div>
            <div class="step-counter">${String(i + 1).padStart(2, '0')} / ${SCENES.length}</div>
          </div>
        </body></html>`);
      await page.waitForTimeout(100);
      const outPath = path.join(TMP_DIR, `slide-${i + 1}.png`);
      await page.screenshot({ path: outPath, type: 'png' });
      slides.push(outPath);
      console.log(`  Rendered slide-${i + 1}.png`);
    }
  } finally {
    await ctx.close();
  }
  return slides;
}

function generateSpyMusic(outputPath, totalDurationSec) {
  const py = `
import math, struct, wave
sr = 44100
dur = float(${JSON.stringify(totalDurationSec)})
n = int(sr * dur)
bass = [110.0, 110.0, 130.81, 110.0, 123.47, 110.0, 98.0, 103.83] # A minor spy pizzicato
pad_f = [220.0, 261.63, 329.63]
step = 0.58
with wave.open(${JSON.stringify(outputPath)}, 'w') as wf:
    wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(sr)
    buf = bytearray()
    for i in range(n):
        t = i / sr
        lt = t % step
        f = bass[int(t / step) % len(bass)]
        pluck = (0.5 * math.sin(2 * math.pi * f * t) + 0.16 * math.sin(4 * math.pi * f * t)) * math.exp(-lt * 7.2)
        pad = sum(math.sin(2 * math.pi * pf * t) for pf in pad_f) * 0.055 * (0.65 + 0.35 * math.sin(2 * math.pi * 0.12 * t))
        tick_t = t % (step / 2.0)
        tick = math.sin(2 * math.pi * 1700 * tick_t) * math.exp(-tick_t * 240) * 0.06 if tick_t < 0.018 else 0.0
        fade = min(1.0, t / 1.8) if t < 1.8 else (max(0.0, (dur - t) / 2.8) if t > dur - 2.8 else 1.0)
        val = max(-0.92, min(0.92, (pluck + pad + tick) * 0.58 * fade))
        s = int(val * 32767)
        buf += struct.pack('<hh', s, s)
        if len(buf) >= 65536:
            wf.writeframes(buf); buf.clear()
    if buf: wf.writeframes(buf)
`;
  execFileSync('python3', ['-c', py], { stdio: 'inherit' });
}

function buildVideo(slides) {
  const voiceWavs = [];
  const durations = [];
  const chapters = [];
  const srtLines = [];
  const vttLines = ['WEBVTT', ''];
  let cursor = 0;

  for (let i = 0; i < SCENES.length; i++) {
    const s = SCENES[i];
    const aiff = path.join(TMP_DIR, `vo-${i + 1}.aiff`);
    const wav = path.join(TMP_DIR, `vo-${i + 1}.wav`);
    execFileSync('say', ['-v', 'Lekha', '-r', '165', '-o', aiff, s.voice]);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', aiff, '-ar', '44100', '-ac', '2', '-af', 'apad=pad_dur=0.65', wav]);
    const dur = probeDuration(wav);
    voiceWavs.push(wav);
    durations.push(dur);

    chapters.push({ id: s.id, label: s.chapterLabel, start: Math.round(cursor) });
    srtLines.push(`${i + 1}\n${fmtTime(cursor, ',')} --> ${fmtTime(cursor + dur - 0.1, ',')}\n${s.caption}\n`);
    vttLines.push(`${fmtTime(cursor, '.')} --> ${fmtTime(cursor + dur - 0.1, '.')}\n${s.caption}\n`);
    cursor += dur;
    console.log(`  Scene ${i + 1} (${s.id}) VO: ${dur.toFixed(2)}s`);
  }

  fs.mkdirSync(PUBLIC_VIDEO_DIR, { recursive: true });
  fs.mkdirSync(DOCS_VIDEO_DIR, { recursive: true });
  fs.writeFileSync(OUTPUT_SRT, srtLines.join('\n'), 'utf-8');
  fs.writeFileSync(OUTPUT_VTT, vttLines.join('\n'), 'utf-8');
  fs.writeFileSync(OUTPUT_CHAPTERS, JSON.stringify(chapters, null, 2) + '\n', 'utf-8');
  console.log(`  Total masterclass duration: ${cursor.toFixed(2)}s (${(cursor / 60).toFixed(2)} min)`);

  const voList = path.join(TMP_DIR, 'vo-list.txt');
  fs.writeFileSync(voList, voiceWavs.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
  const fullVo = path.join(TMP_DIR, 'full-vo.wav');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', voList, '-c', 'copy', fullVo]);

  const musicPath = path.join(TMP_DIR, 'spy-music.wav');
  console.log('  Synthesizing original light-spy soundtrack...');
  generateSpyMusic(musicPath, cursor + 0.5);

  const mixed = path.join(TMP_DIR, 'mixed.wav');
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-i', fullVo, '-i', musicPath,
    '-filter_complex', '[0:a]volume=1.0[vo];[1:a]volume=0.13[bgm];[vo][bgm]amix=inputs=2:duration=first:dropout_transition=2[out]',
    '-map', '[out]', '-ar', '44100', '-ac', '2',
    mixed,
  ]);

  const segs = [];
  for (let i = 0; i < SCENES.length; i++) {
    const seg = path.join(TMP_DIR, `seg-${i + 1}.mp4`);
    const dur = durations[i];
    const fadeOut = Math.max(0, dur - 0.35).toFixed(3);
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-loop', '1', '-t', dur.toFixed(3), '-i', slides[i],
      '-vf', `fade=t=in:st=0:d=0.35,fade=t=out:st=${fadeOut}:d=0.35,format=yuv420p`,
      '-r', '24', '-c:v', 'libx264', '-preset', 'medium', '-crf', '29', '-tune', 'stillimage', '-an',
      seg,
    ]);
    segs.push(seg);
  }

  const segList = path.join(TMP_DIR, 'seg-list.txt');
  fs.writeFileSync(segList, segs.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
  const silent = path.join(TMP_DIR, 'silent.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', segList, '-c', 'copy', silent]);

  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-i', silent, '-i', mixed,
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart',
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
    browser = await chromium.launch({ executablePath: resolveChromiumPath() });
    console.log('2. Capturing v0.5.0 Light-Theme UI screenshots...');
    await captureScreenshots(browser);
    console.log('3. Rendering thumbnail & 10 editorial Hindi masterclass slides...');
    await renderThumbnail(browser);
    const slides = await renderSceneSlides(browser);
    console.log('4. Generating Hindi VO, soundtrack, SRT, VTT, chapters & final MP4...');
    buildVideo(slides);
    const mb = (fs.statSync(OUTPUT_MP4).size / (1024 * 1024)).toFixed(2);
    console.log(`\nDONE! Masterclass saved to ${path.relative(ROOT, OUTPUT_MP4)} (${mb} MB)`);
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
