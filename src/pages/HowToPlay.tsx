import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { SectionHeading } from '../components/ui/SectionHeading';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import {
  Shield,
  HelpCircle,
  Vote,
  Target,
  Trophy,
  Swords,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  ArrowRight,
  BookOpen,
  RotateCcw,
  Languages,
  MousePointerClick,
  Video,
} from 'lucide-react';
import { RoomAccessModal } from '../components/preview/RoomAccessModal';
import { HindiVideoPlayerModal } from '../components/video/HindiVideoPlayerModal';

const base = import.meta.env.BASE_URL;

export const HowToPlay: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isVideoOpen, setIsVideoOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('all');
  const [lang, setLang] = useState<'hi' | 'en'>('hi');

  const isHi = lang === 'hi';

  const guideTopics = [
    { id: 'overview', title: isHi ? '1. Overview' : 'Mission Overview', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'setup', title: isHi ? '2. Room Setup' : 'Create & Join', icon: <MousePointerClick className="w-4 h-4" /> },
    { id: 'roles', title: isHi ? '3. Roles' : 'Operative Roles', icon: <Shield className="w-4 h-4" /> },
    { id: 'discussion', title: isHi ? '4. Discussion' : 'Q&A & Chat', icon: <HelpCircle className="w-4 h-4" /> },
    { id: 'voting', title: isHi ? '5. Voting' : 'Voting & Revote', icon: <Vote className="w-4 h-4" /> },
    { id: 'scoring', title: isHi ? '6. Scoring' : 'Scoring & Rematch', icon: <Trophy className="w-4 h-4" /> },
    { id: 'duel', title: isHi ? '7. Duel Mode' : 'Duel Mode (2P)', icon: <Swords className="w-4 h-4" /> },
  ];

  const buttonGuide = isHi
    ? [
        { btn: 'DEPLOY / PLAY NOW', desc: 'Homepage par naya room banane ya room join karne ka popup kholta hai.' },
        { btn: 'CREATE ROOM', desc: 'Host ban kar naya private 6-letter room code banata hai (Classic ya Duel chunein).' },
        { btn: 'VALIDATE & ENTER ROOM', desc: 'Friends apna naam aur 6-letter Room Code daal kar room join karte hain.' },
        { btn: 'CONFIRM READY', desc: 'Sabhi players jab Ready honge, tabhi Host game shuru kar payega.' },
        { btn: 'START MISSION', desc: 'Sirf Host daba sakta hai — sabko secret role aur secret word assign hota hai.' },
        { btn: 'MY DOSSIER / MY ROLE', desc: 'Discussion ya Voting ke beech apna role ya secret word dobara dekhne ke liye.' },
        { btn: 'SEAL & CAST VOTE', desc: 'Classic Mode mein jis player par shaq hai usse select karke vote lock karein.' },
        { btn: 'LOCK IN FINAL GUESS', desc: 'Duel Mode (2P) mein sirf Imposter 1 baar secret word guess karta hai.' },
        { btn: 'PLAY AGAIN (REQUEST REMATCH)', desc: 'Round 3 ke baad Host naya 3-round rematch shuru kar sakta hai.' },
      ]
    : [
        { btn: 'DEPLOY / PLAY NOW', desc: 'Opens the Room Access modal to create or join a private game room.' },
        { btn: 'CREATE ROOM', desc: 'Creates a new 6-character private room as Host (Classic or Duel mode).' },
        { btn: 'VALIDATE & ENTER ROOM', desc: 'Joins an existing room using your codename and the 6-character Room Code.' },
        { btn: 'CONFIRM READY', desc: 'Marks you ready in the lobby; all players must confirm before launch.' },
        { btn: 'START MISSION', desc: 'Host-only button that assigns secret roles and starts Round 1.' },
        { btn: 'MY DOSSIER / MY ROLE', desc: 'Re-opens your private role and secret word during Discussion or Voting.' },
        { btn: 'SEAL & CAST VOTE', desc: 'Locks your confidential elimination vote in Classic Mode.' },
        { btn: 'LOCK IN FINAL GUESS', desc: 'Duel Mode (2P) single-attempt secret-word guess button for the Imposter.' },
        { btn: 'PLAY AGAIN (REQUEST REMATCH)', desc: 'Host-only button after Round 3 to start a fresh 3-round rematch.' },
      ];

  const faqHindi = [
    {
      q: '1. Game ka objective kya hai?',
      a: 'Doston ke saath ek secret word game kheliye! Sabhi loyal Agents ko ek hi secret word milta hai. Sirf 1 player Imposter hota hai jise word nahi pata hota. Agents ko Imposter ko pakadna hai; Imposter ko chhup kar bachna hai (ya Duel mein word guess karna hai).',
    },
    {
      q: '2. Room kaise create karna hai?',
      a: 'Homepage par "DEPLOY / PLAY NOW" dabayein → "CREATE ROOM" tab chunein → apna naam likhein → Avatar chunein → Classic Mode (3–8 players) ya Duel Mode (2 players) select karein → "GENERATE ROOM & ENTER TERMINAL" dabayein.',
    },
    {
      q: '3. Friends room code se kaise join karenge?',
      a: 'Room banne ke baad screen par 6-letter Room Code dikhta hai (jaise XK79PQ). Friends apna browser/phone khol kar "DEPLOY / PLAY NOW" → apna naam aur wahi 6-letter code daal kar "VALIDATE & ENTER ROOM" dabayein.',
    },
    {
      q: '4. Players ready kaise honge?',
      a: 'Lobby mein har player ko "CONFIRM READY" button dabana hota hai. Classic Mode mein kam se kam 3 players aur Duel Mode mein exact 2 players Ready hone ke baad hi Host "START MISSION" daba sakta hai.',
    },
    {
      q: '5. Agent aur Imposter ka role kya hai?',
      a: 'Har round mein exact 1 player randomly Imposter banta hai aur baaki sab Secret Agents. Agents ko secret word aur category dono dikhte hain. Imposter ko dono REDACTED / hidden dikhte hain.',
    },
    {
      q: '6. Secret word kaise use hota hai?',
      a: 'Sawal-jawab karte waqt Agents ko aise hints dene hote hain jisse baaki Agents samajh jayein ki aap word jaante ho — lekin itna seedha mat batao ki Imposter word pakad le! (Example: agar word "Hospital" ho to "wahan doctors hote hain" mat bolo!)',
    },
    {
      q: '7. Discussion kaise karni hai?',
      a: '90-second ka Interrogation Arena chalta hai. Host pehle kisi dusre player se ek direct sawal puchhta hai, aur sirf wahi targeted player jawab deta hai. Saath hi side panel mein live Radio Chat bhi chalti hai.',
    },
    {
      q: '8. Voting kaise hoti hai?',
      a: 'Classic Mode mein discussion khatam hone par 60-second ki secret Voting hoti hai. Khud ko vote nahi de sakte. Kisi ka vote result se pehle dusron ko nahi dikhta. Agar first vote tie ho jaye to 30-second Tie Discussion ke baad 60-second Revote hota hai.',
    },
    {
      q: '9. Imposter kaise identify hota hai?',
      a: 'Sabse zyada vote milne wala player eliminate hota hai. Agar woh Imposter nikla to Agents jeet gaye (+1 PT har Agent ko). Agar woh galti se Agent nikla — ya dusri baar bhi vote tie ho gaya — to Imposter jeet gaya (+2 PTS).',
    },
    {
      q: '10. Scoring aur winning conditions kya hain?',
      a: 'Har match exactly 3 rounds ka hota hai. Har round mein role aur word badal jaate hain. AGENTS_WIN: har Agent +1 PT, Imposter 0. IMPOSTER_WIN: Imposter +2 PTS, Agents 0. Round 3 ke baad sabse zyada points wala player Champion banta hai.',
    },
    {
      q: '11. Classic Mode aur Duel Mode mein kya difference hai?',
      a: 'Classic Mode (3–8 players) mein 90s Discussion ke baad Voting (60s) aur Revote hota hai. Duel Mode (exact 2 players) mein Voting nahi hoti — Discussion ke baad sirf Imposter ko 45-second mein 1 baar secret word guess karne ka mauka milta hai.',
    },
    {
      q: '12. Rematch kaise start karna hai?',
      a: 'Round 3 Final Leaderboard par Host "PLAY AGAIN (REQUEST REMATCH)" dabata hai. 120-second ke andar sabhi players "CONFIRM READY" (ya "DECLINE") dabate hain. Sab ready hone par Host "COMMENCE REMATCH" daba kar naya 3-round match (0 points se) shuru karta hai!',
    },
  ];

  return (
    <div className="py-8 sm:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      {/* Header + Language Toggle */}
      <SectionHeading
        badge={isHi ? 'BEGINNER GUIDE // हिन्दी TUTORIAL' : 'AGENCY FIELD MANUAL'}
        title={isHi ? 'KAISE' : 'RULES OF'}
        highlight={isHi ? 'KHELEIN?' : 'ENGAGEMENT'}
        description={
          isHi
            ? 'Naye players ke liye aasan Hindi/Hinglish step-by-step guide — real game rules, exact scoring aur har button ka matlab.'
            : 'Official operative manual matching the live server rules for Classic Mode (3–8 players) and Duel Mode (2 players).'
        }
      />

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-8">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-agency-card border border-agency-border">
          <Languages className="w-4 h-4 text-agency-accent ml-2 mr-1" />
          <button
            type="button"
            onClick={() => setLang('hi')}
            className={`px-4 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${
              isHi
                ? 'bg-agency-accent text-agency-dark'
                : 'text-agency-muted hover:text-white'
            }`}
          >
            हिन्दी / HINGLISH
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-4 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${
              !isHi
                ? 'bg-agency-accent text-agency-dark'
                : 'text-agency-muted hover:text-white'
            }`}
          >
            ENGLISH
          </button>
        </div>

        <Link to="/practice">
          <Button variant="outline" size="sm" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
            {isHi ? 'TRY 60s PRACTICE ROUND' : 'PLAY PRACTICE ROUND'}
          </Button>
        </Link>

        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Video className="w-3.5 h-3.5 text-agency-accent" />}
          onClick={() => setIsVideoOpen(true)}
        >
          {isHi ? 'WATCH HINDI VIDEO' : 'WATCH VIDEO GUIDE'}
        </Button>
      </div>

      {/* Quick Navigation Filter Bar */}
      <div className="flex items-center justify-start sm:justify-center gap-2 overflow-x-auto pb-4 mb-12 scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveSection('all')}
          className={`px-3.5 py-2 rounded-lg text-xs font-mono font-bold tracking-wider shrink-0 transition-all border ${
            activeSection === 'all'
              ? 'bg-agency-accent text-agency-dark border-agency-accent shadow-glow-sm'
              : 'bg-agency-card text-agency-muted border-agency-border hover:text-white'
          }`}
        >
          {isHi ? 'POORA GUIDE' : 'FULL PROTOCOL'}
        </button>
        {guideTopics.map((topic) => (
          <button
            type="button"
            key={topic.id}
            onClick={() => setActiveSection(topic.id)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-mono font-bold tracking-wider shrink-0 transition-all border ${
              activeSection === topic.id
                ? 'bg-agency-surface text-agency-accent border-agency-accent shadow-glow-sm'
                : 'bg-agency-card text-agency-muted border-agency-border hover:text-white'
            }`}
          >
            {topic.icon}
            <span>{topic.title}</span>
          </button>
        ))}
      </div>

      <div className="space-y-12">
        {/* Hindi 12-Question Quick Walkthrough */}
        {isHi && activeSection === 'all' && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-black text-agency-accent">00 //</span>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                12 AASAAN SAWAL-JAWAB (START HERE)
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {faqHindi.map((item) => (
                <Card key={item.q} variant="interactive" className="p-5 space-y-2 border-agency-border/80">
                  <h4 className="text-sm font-bold text-agency-accent font-mono">{item.q}</h4>
                  <p className="text-xs sm:text-sm text-agency-muted leading-relaxed">{item.a}</p>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* 1. Mission Overview */}
        {(activeSection === 'all' || activeSection === 'overview') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-black text-agency-accent">01 //</span>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                {isHi ? 'GAME KA OVERVIEW & MODES' : 'MISSION OVERVIEW & GAME MODES'}
              </h3>
            </div>

            <Card variant="default" className="p-6 sm:p-8 space-y-6">
              <p className="text-sm sm:text-base text-agency-muted leading-relaxed">
                {isHi ? (
                  <>
                    <strong className="text-white">Secret Agent – Find the Imposter</strong> ek
                    multiplayer social deduction game hai jo private 6-letter room mein{' '}
                    <strong className="text-white">3 rounds</strong> tak chalta hai. Har round mein
                    sabhi loyal Agents ko ek hi secret word aur category milti hai, aur exact{' '}
                    <strong className="text-agency-warning">1 Imposter</strong> ko kuch nahi bataya jata.
                  </>
                ) : (
                  <>
                    <strong className="text-white">Secret Agent – Find the Imposter</strong> is a
                    browser-based social deduction game played in private 6-character rooms across{' '}
                    <strong className="text-white">3 rounds</strong>. Each round, all loyal Agents
                    receive the same secret word and category. Exactly one randomly selected player
                    is the Imposter and never sees the secret word during the round.
                  </>
                )}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border">
                  <div className="flex items-center gap-2 text-agency-accent font-mono font-bold text-sm mb-2">
                    <CheckCircle2 className="w-4 h-4" />
                    CLASSIC MODE (3–8 PLAYERS)
                  </div>
                  <p className="text-xs text-agency-muted leading-relaxed">
                    {isHi
                      ? '90-second discussion ke baad sabhi players secret vote dete hain. Imposter eliminate hua to Agents jeet gaye (+1 PT). Agent eliminate hua ya 2nd tie hua to Imposter jeet gaya (+2 PTS).'
                      : 'After the 90-second discussion arena, all operatives cast secret ballots to eliminate the suspected Imposter. Voting out the Imposter wins the round for the Agents; voting out an Agent or tying twice wins the round for the Imposter.'}
                  </p>
                </div>

                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border">
                  <div className="flex items-center gap-2 text-agency-warning font-mono font-bold text-sm mb-2">
                    <AlertTriangle className="w-4 h-4" />
                    DUEL MODE (EXACTLY 2 PLAYERS)
                  </div>
                  <p className="text-xs text-agency-muted leading-relaxed">
                    {isHi
                      ? 'Sirf 1 Agent vs 1 Imposter. Voting nahi hoti! Discussion ke baad Imposter ko 45-second mein 1 baar secret word guess karne ka chance milta hai. Sahi guess = Imposter +2 PTS; galat/skip/timeout = Agent +1 PT.'
                      : 'One Agent vs. one Imposter. There is no voting phase. After discussion ends, the Imposter gets exactly one 45-second chance to guess the secret word. A correct guess wins for the Imposter; a wrong guess, abstention, or timeout wins for the Agent.'}
                  </p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* 2. Real UI Screenshots Step-by-Step */}
        {(activeSection === 'all' || activeSection === 'setup') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-black text-agency-accent">02 //</span>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                {isHi ? 'REAL GAME SCREENSHOTS (STEP-BY-STEP)' : 'REAL GAME SCREENSHOTS (STEP-BY-STEP)'}
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                {
                  img: '02-create-room.jpg',
                  step: 'STEP 1',
                  title: isHi ? 'Room Banayein' : 'Create Room',
                  desc: isHi
                    ? 'Naam likhein, mode (Classic/Duel) chunein aur room code generate karein.'
                    : 'Enter codename, pick Classic or Duel, and generate a 6-character code.',
                },
                {
                  img: '04-lobby.jpg',
                  step: 'STEP 2',
                  title: isHi ? 'Join & Ready' : 'Join & Ready',
                  desc: isHi
                    ? 'Friends code se join karke CONFIRM READY dabayein. Host START MISSION dabata hai.'
                    : 'Friends join via code and press CONFIRM READY. Host presses START MISSION.',
                },
                {
                  img: '05-role-agent.jpg',
                  step: 'STEP 3A',
                  title: isHi ? 'Agent Screen (Secret Word)' : 'Agent Screen (Secret Word)',
                  desc: isHi
                    ? 'Sirf Agents ko apna secret word aur category dikhti hai.'
                    : 'Only Agents see the secret word and category on their private screen.',
                },
                {
                  img: '06-role-imposter.jpg',
                  step: 'STEP 3B',
                  title: isHi ? 'Imposter Screen (Hidden)' : 'Imposter Screen (Hidden)',
                  desc: isHi
                    ? 'Imposter ko secret word nahi dikhta — unhe blend-in karna hota hai.'
                    : 'The Imposter never sees the secret word and must blend in carefully.',
                },
                {
                  img: '07-discussion.jpg',
                  step: 'STEP 4',
                  title: isHi ? '90s Discussion & Chat' : '90s Discussion & Chat',
                  desc: isHi
                    ? 'Turn-by-turn direct sawal-jawab aur live radio chat.'
                    : 'Turn-based direct Q&A paired with live radio chat.',
                },
                {
                  img: '08-voting.jpg',
                  step: 'STEP 5',
                  title: isHi ? 'Voting & Results' : 'Voting & Results',
                  desc: isHi
                    ? 'Secret vote lock karein. Round khatam hone par sahi result aur points milte hain.'
                    : 'Seal your secret ballot. Results and points appear once voting concludes.',
                },
              ].map((card) => (
                <Card key={card.img} variant="default" className="overflow-hidden border-agency-border">
                  <img
                    src={`${base}tutorial/${card.img}`}
                    alt={card.title}
                    loading="lazy"
                    className="w-full aspect-video object-cover border-b border-agency-border bg-agency-dark"
                  />
                  <div className="p-4 space-y-1">
                    <span className="text-[10px] font-mono font-bold text-agency-accent">{card.step}</span>
                    <h4 className="text-sm font-bold text-white">{card.title}</h4>
                    <p className="text-xs text-agency-muted leading-relaxed">{card.desc}</p>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* 3. Operative Roles Explanation */}
        {(activeSection === 'all' || activeSection === 'roles') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-black text-agency-accent">03 //</span>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                {isHi ? 'ROLES: AGENT VS IMPOSTER' : 'ROLE DOSSIERS & SECRET WORD'}
              </h3>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card variant="interactive" withReticle className="space-y-4">
                <CardHeader>
                  <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                    <Badge variant="classified" size="md" withDot>
                      LOYAL OPERATIVE
                    </Badge>
                    <span className="text-xs font-mono text-agency-accent">ROLE: AGENT</span>
                  </div>
                  <CardTitle className="text-2xl text-agency-accent">The Secret Agent</CardTitle>
                  <CardDescription>
                    {isHi
                      ? 'Secret word aur category sirf aapko dikhti hai. MY DOSSIER / MY ROLE button se dobara dekh sakte hain.'
                      : 'Receives the secret word and its category privately during Role Reveal and can review it anytime via the MY DOSSIER / MY ROLE button.'}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="p-3 bg-agency-surface rounded-lg text-xs space-y-1.5 border border-agency-border">
                    <span className="font-mono text-white font-bold block">OBJECTIVE:</span>
                    <p className="text-agency-muted">
                      {isHi
                        ? 'Aise sawal aur jawab dein ki baaki Agents samajh jayein aap sach bol rahe hain, lekin Imposter ko secret word na mile.'
                        : 'Ask subtle questions and give clues that prove you know the secret word to fellow Agents without handing it away to the Imposter.'}
                    </p>
                  </div>
                  <div className="p-3 bg-agency-surface rounded-lg text-xs text-agency-muted flex items-start gap-2 border border-agency-border">
                    <Lightbulb className="w-4 h-4 text-agency-accent shrink-0 mt-0.5" />
                    <span>
                      {isHi
                        ? 'Refresh karne par bhi aapka role aur secret word surakshit restore ho jaata hai.'
                        : 'Roles and the secret word are delivered securely per session. Refreshing your browser restores your role automatically.'}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card variant="interactive" withReticle className="space-y-4">
                <CardHeader>
                  <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                    <Badge variant="danger" size="md" withDot>
                      UNDERCOVER MOLE
                    </Badge>
                    <span className="text-xs font-mono text-agency-warning">ROLE: IMPOSTER</span>
                  </div>
                  <CardTitle className="text-2xl text-agency-warning">The Imposter</CardTitle>
                  <CardDescription>
                    {isHi
                      ? 'Aapko secret word ya category nahi milti. Server dono ko round khatam hone tak chhupa ke rakhta hai.'
                      : 'Does NOT receive the secret word or category. The server keeps both redacted until the round concludes.'}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="p-3 bg-agency-surface rounded-lg text-xs space-y-1.5 border border-agency-border">
                    <span className="font-mono text-white font-bold block">OBJECTIVE:</span>
                    <p className="text-agency-muted">
                      {isHi
                        ? 'Classic Mode mein shaq se bachein taaki vote out na hon (ya 2nd tie karwayein). Duel Mode mein dhyaan se sun kar 1 baar mein sahi word guess karein!'
                        : 'In Classic Mode, deflect suspicion so you are not voted out (or force a second deadlock tie). In Duel Mode, listen carefully and guess the secret word in one attempt.'}
                    </p>
                  </div>
                  <div className="p-3 bg-agency-surface rounded-lg text-xs text-agency-muted flex items-start gap-2 border border-agency-border">
                    <Lightbulb className="w-4 h-4 text-agency-warning shrink-0 mt-0.5" />
                    <span>
                      {isHi
                        ? 'Har round mein exact 1 player Imposter banta hai.'
                        : 'Exactly one Imposter is assigned per round in both Classic Mode and Duel Mode.'}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* 4. Discussion & Q&A Rules */}
        {(activeSection === 'all' || activeSection === 'discussion') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-black text-agency-accent">04 //</span>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                {isHi ? 'DISCUSSION ARENA (90 SECONDS)' : 'INTERROGATION ARENA & LIVE CHAT'}
              </h3>
            </div>

            <Card className="p-6 sm:p-8 space-y-6">
              <p className="text-sm text-agency-muted leading-relaxed">
                {isHi
                  ? 'Host Role Reveal se 90-second discussion shuru karta hai. Sabhi players ek-ek baar sawal puchh lein ya timer 00:00 ho jaye to discussion complete ho jaati hai.'
                  : 'The Host starts the 90-second interrogation arena from Role Reveal. Discussion ends automatically when every operative has completed one Q&A turn or when the server countdown reaches zero.'}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border space-y-2">
                  <span className="text-xs font-mono text-agency-accent font-bold">STEP 1</span>
                  <h4 className="text-sm font-bold text-white">Structured Turn Order</h4>
                  <p className="text-xs text-agency-muted leading-relaxed">
                    {isHi
                      ? 'Pehle Host sawal puchhta hai, phir join order mein baaki players. Khud ko sawal nahi puchh sakte.'
                      : 'The Host asks first, followed by each operative in join order. You must target another operative—self-interrogation is blocked.'}
                  </p>
                </div>

                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border space-y-2">
                  <span className="text-xs font-mono text-agency-accent font-bold">STEP 2</span>
                  <h4 className="text-sm font-bold text-white">Direct Q&amp;A</h4>
                  <p className="text-xs text-agency-muted leading-relaxed">
                    {isHi
                      ? 'Sirf wahi player jawab de sakta hai jisse sawal puchha gaya hai.'
                      : 'Only the targeted operative can submit the official answer to an open question. Once answered, the turn passes to the next operative.'}
                  </p>
                </div>

                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border space-y-2">
                  <span className="text-xs font-mono text-agency-accent font-bold">STEP 3</span>
                  <h4 className="text-sm font-bold text-white">Live Radio Chat</h4>
                  <p className="text-xs text-agency-muted leading-relaxed">
                    {isHi
                      ? 'Side chat mein sabhi players English, Hindi ya Gujarati mein message bhej sakte hain.'
                      : 'Any operative can broadcast plain-text messages in the side channel while the 90-second session is active.'}
                  </p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* 5. Voting & Revoting */}
        {(activeSection === 'all' || activeSection === 'voting') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-black text-agency-accent">05 //</span>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                {isHi ? 'CLASSIC VOTING & REVOTE (60 SECONDS)' : 'CLASSIC VOTING & REVOTE PROTOCOL'}
              </h3>
            </div>

            <Card className="p-6 sm:p-8 space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <h4 className="text-base font-bold text-white font-mono flex items-center gap-2">
                    <Vote className="w-5 h-5 text-agency-warning" />
                    SECRET BALLOT (60 SECONDS)
                  </h4>
                  <p className="text-xs sm:text-sm text-agency-muted leading-relaxed">
                    {isHi
                      ? 'Jis player par Imposter hone ka shaq hai usse select karein aur "SEAL & CAST VOTE" dabayein. Vote ek baar lock hone ke baad badal nahi sakte.'
                      : 'Once discussion finishes or expires in Classic Mode, the Host launches Voting. Each operative casts one locked, private ballot targeting another player (self-voting is prohibited).'}
                  </p>
                  <ul className="text-xs font-mono text-agency-muted space-y-2 list-disc list-inside">
                    <li>{isHi ? 'Result se pehle individual votes bilkul hidden rehte hain.' : 'Individual votes are never exposed before the round concludes.'}</li>
                    <li>{isHi ? 'Ek baar vote lock hone par change nahi hota.' : 'Ballots lock permanently once submitted (no vote changes).'}</li>
                    <li>{isHi ? '00:00 hone par jitne votes pade unhi ka automatic result aa jata hai.' : 'If the timer hits 00:00, voting closes automatically and tallies cast ballots.'}</li>
                  </ul>
                </div>

                <div className="space-y-3">
                  <h4 className="text-base font-bold text-white font-mono flex items-center gap-2">
                    <Target className="w-5 h-5 text-agency-accent" />
                    TIE DISCUSSION &amp; REVOTE
                  </h4>
                  <p className="text-xs sm:text-sm text-agency-muted leading-relaxed">
                    {isHi
                      ? 'Pehli baar vote tie hone par 30-second Tie Discussion chalti hai, phir sirf tied players ke beech 60-second ka Revote hota hai.'
                      : 'If the first ballot ends in a tie (or zero votes are cast), roles stay hidden and a 30-second Tie Discussion begins, followed automatically by a 60-second Revote restricted to the tied suspects.'}
                  </p>
                  <div className="p-3 bg-agency-surface rounded-lg border border-agency-border text-xs text-agency-accent font-mono">
                    {isHi ? '2nd TIE OUTCOME: Imposter jeet jaata hai (+2 PTS).' : 'SECOND TIE OUTCOME: Imposter wins the round (+2 PTS).'}
                  </div>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* 6. Scoring & Rematch */}
        {(activeSection === 'all' || activeSection === 'scoring') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-black text-agency-accent">06 //</span>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                {isHi ? 'SCORING & REMATCH (3 ROUNDS)' : 'THREE-ROUND SCORING & REMATCH'}
              </h3>
            </div>

            <Card className="p-6 sm:p-8 space-y-6">
              <p className="text-sm text-agency-muted leading-relaxed">
                {isHi
                  ? 'Har match exact 3 rounds ka hota hai. Round 3 ke baad cumulative points se Champion decide hota hai.'
                  : 'Every match runs for exactly 3 rounds. Roles and secret words rotate each round. Cumulative points across all 3 rounds decide the overall Champion (or co-champions on a tie).'}
              </p>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono border-collapse">
                  <thead>
                    <tr className="border-b border-agency-border text-agency-muted bg-agency-surface">
                      <th className="p-3">ROUND OUTCOME</th>
                      <th className="p-3">EACH AGENT</th>
                      <th className="p-3">IMPOSTER</th>
                      <th className="p-3">APPLIES TO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-agency-border/60">
                    <tr className="hover:bg-agency-surface/40 transition-colors">
                      <td className="p-3 text-white font-bold">AGENTS_WIN</td>
                      <td className="p-3 text-agency-accent">+1 PT</td>
                      <td className="p-3 text-agency-muted">0 PTS</td>
                      <td className="p-3 text-agency-muted">
                        Imposter voted out (Classic), or wrong guess / abstain / timeout (Duel)
                      </td>
                    </tr>
                    <tr className="hover:bg-agency-surface/40 transition-colors">
                      <td className="p-3 text-white font-bold">IMPOSTER_WIN</td>
                      <td className="p-3 text-agency-muted">0 PTS</td>
                      <td className="p-3 text-agency-accent">+2 PTS</td>
                      <td className="p-3 text-agency-muted">
                        Agent voted out or 2nd tie (Classic), or correct secret word guess (Duel)
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="p-4 bg-agency-surface rounded-xl border border-agency-border flex items-start gap-3">
                <RotateCcw className="w-5 h-5 text-agency-accent shrink-0 mt-0.5" />
                <div className="text-xs text-agency-muted leading-relaxed">
                  <strong className="text-white block font-mono mb-1">
                    REMATCH PROTOCOL (120-SECOND INVITATION)
                  </strong>
                  {isHi
                    ? 'Round 3 ke baad Host "PLAY AGAIN (REQUEST REMATCH)" dabata hai. 120s ke andar sabhi players CONFIRM READY ya DECLINE dabayein. Sab ready hone par naya 3-round match 0 points se start hota hai.'
                    : 'After Round 3 Final Standings, the Host can request a rematch. All remaining operatives must confirm Ready within 120 seconds (or decline). Once launched, the previous match is archived and a fresh 3-round match starts with scores reset to 0.'}
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* 7. Duel Mode */}
        {(activeSection === 'all' || activeSection === 'duel') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-black text-agency-accent">07 //</span>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                DUEL MODE (2-PLAYER WORD GUESS)
              </h3>
            </div>

            <Card variant="interactive" withReticle className="p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h4 className="text-lg font-bold text-white font-mono flex items-center gap-2">
                    <Swords className="w-5 h-5 text-agency-accent" />
                    ONE-ATTEMPT SECRET WORD DUEL
                  </h4>
                  <p className="text-xs sm:text-sm text-agency-muted mt-1">
                    {isHi
                      ? '2 players ke liye special mode — voting ki jagah secret word guess.'
                      : 'Replaces voting with a dedicated server-verified word guess phase.'}
                  </p>
                </div>
                <Badge variant="warning" size="md">
                  EXACTLY 2 PLAYERS
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border">
                  <span className="font-mono text-xs text-agency-accent font-bold block mb-1">
                    1. DISCUSSION (90S)
                  </span>
                  <p className="text-xs text-agency-muted">
                    {isHi
                      ? 'Agent aur Imposter turn-by-turn sawal-jawab aur chat karte hain.'
                      : 'Agent and Imposter complete the same turn-based Q&A and chat arena before the Host starts Duel Word Guess.'}
                  </p>
                </div>

                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border">
                  <span className="font-mono text-xs text-agency-accent font-bold block mb-1">
                    2. SINGLE GUESS (45S)
                  </span>
                  <p className="text-xs text-agency-muted">
                    {isHi
                      ? 'Sirf Imposter 1 baar word guess (ya abstain) karta hai. Agent wait karta hai.'
                      : 'Only the Imposter may submit one guess (or abstain). The Agent waits on a status screen and cannot view or alter the guess beforehand.'}
                  </p>
                </div>

                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border">
                  <span className="font-mono text-xs text-agency-accent font-bold block mb-1">
                    3. SERVER VERIFICATION
                  </span>
                  <p className="text-xs text-agency-muted">
                    {isHi
                      ? 'Capital/small letters aur extra spaces ignore karke server check karta hai. Sahi = Imposter +2 PTS, warna Agent +1 PT.'
                      : 'Input is trimmed, whitespace-collapsed, Unicode-normalized (NFKC), and compared case-insensitively. Correct guess = +2 PTS Imposter; otherwise +1 PT Agent.'}
                  </p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* Button-by-Button Cheat Sheet */}
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xl font-black text-agency-accent">08 //</span>
            <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              {isHi ? 'HAR IMPORTANT BUTTON KA MATLAB' : 'KEY BUTTON REFERENCE'}
            </h3>
          </div>
          <Card className="p-5 sm:p-6 overflow-x-auto">
            <table className="w-full text-left text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-agency-border text-agency-muted bg-agency-surface">
                  <th className="p-3">BUTTON</th>
                  <th className="p-3">{isHi ? 'KYA KARTA HAI' : 'WHAT IT DOES'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-agency-border/60">
                {buttonGuide.map((row) => (
                  <tr key={row.btn} className="hover:bg-agency-surface/40">
                    <td className="p-3 text-agency-accent font-bold whitespace-nowrap">{row.btn}</td>
                    <td className="p-3 text-agency-muted font-sans">{row.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>

        {/* Bottom Deploy CTA */}
        <div className="pt-8 text-center bg-agency-card border border-agency-border rounded-2xl p-8 sm:p-12 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-agency-accent to-transparent opacity-80" />
          <h3 className="text-2xl sm:text-3xl font-extrabold text-white mb-3">
            {isHi ? 'AB MISSION SHURU KARNE KE LIYE READY?' : 'READY TO COMMENCE YOUR MISSION?'}
          </h3>
          <p className="text-sm text-agency-muted max-w-xl mx-auto mb-6">
            {isHi
              ? 'Apne doston ko room code bhejiye, Imposter ko pakadiye, aur leaderboard jeetiye!'
              : 'Assemble your operatives, spin up a secure room code, and put your deductive intuition to the test.'}
          </p>
          <Button
            variant="primary"
            size="lg"
            rightIcon={<ArrowRight className="w-4 h-4" />}
            onClick={() => setIsModalOpen(true)}
          >
            {isHi ? 'PLAY NOW // ROOM KHOLO' : 'ENTER MISSION TERMINAL'}
          </Button>
        </div>
      </div>

      {/* Room Access Modal */}
      <RoomAccessModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
      <HindiVideoPlayerModal isOpen={isVideoOpen} onClose={() => setIsVideoOpen(false)} />
    </div>
  );
};

export default HowToPlay;
