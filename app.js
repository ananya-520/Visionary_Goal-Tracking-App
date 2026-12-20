(function (g) {
  const SB = g.SB || (g.SB = {});

  const pad = n => String(n).padStart(2, '0');
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const DAY = 86400000;
  SB.daysBetween = (from, to) => Math.round((parse(to) - parse(from)) / DAY);
  SB.addDays = (s, n) => {
    const d = new Date(parse(s) + n * DAY);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  };
  // Today's calendar date in the viewer's local time (not UTC).
  SB.localToday = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  SB.urgency = function (deadline, today) {
    if (!deadline) return 0.2;
    const days = SB.daysBetween(today, deadline);
    if (days <= 0) return 5;
    return Math.max(1, 5 - Math.log2(days + 1) * 0.6);
  };

  SB.priorityScore = function (task, today, balanceBoost = 0) {
    if (task.done) return 0;
    const imp = Number.isFinite(task.importance) ? task.importance : 2;
    return imp * SB.urgency(task.deadline || null, today) + balanceBoost;
  };

  const TYPE_TO_SLIDER = { mind: 'mind', heart: 'heart', body: 'body' };

  SB.planDay = function (tasks, energy, today) {
    const open = (tasks || []).filter(t => !t.done);
    const score = t => SB.priorityScore(t, today);
    const byScore = (a, b) => score(b) - score(a);
    const e = { body: energy.body, mind: energy.mind, heart: energy.heart };

    if (e.body <= 2 && e.mind <= 2 && e.heart <= 2) {
      const light = open.filter(t => t.type === 'light').sort(byScore);
      const one = light[0] ? [light[0]] : [];
      return { musts: one, extras: [], later: open.filter(t => !one.includes(t)).sort(byScore), rest: true };
    }

    const later = [], allowed = [];
    for (const t of open) {
      const slider = TYPE_TO_SLIDER[t.type];
      if (slider && e[slider] <= 2) later.push(t); else allowed.push(t);
    }
    const isMust = t => (t.importance || 2) >= 2 || SB.urgency(t.deadline || null, today) >= 3;
    const musts = allowed.filter(isMust).sort(byScore);
    const extras = allowed.filter(t => !isMust(t)).sort(byScore);
    return { musts, extras, later: later.sort(byScore), rest: false };
  };

  SB.habitStreak = function (doneDates, today) {
    const set = new Set(doneDates || []);
    let cursor = set.has(today) ? today : SB.addDays(today, -1);
    let n = 0;
    while (set.has(cursor)) { n++; cursor = SB.addDays(cursor, -1); }
    return n;
  };

  SB.sleepSuggestion = function (earliestClass, prepMinutes = 90) {
    const [h, m] = earliestClass.split(':').map(Number);
    const fmt = mins => { const x = ((mins % 1440) + 1440) % 1440; return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; };
    const wake = h * 60 + m - prepMinutes;
    return { wake: fmt(wake), bed: fmt(wake - 450) };
  };

  const TARGETS = { work: 10, health: 5, social: 3, rest: 3, fun: 2 };
  const ADVICE = {
    health: 'Health is running low this week: a walk or a dance break counts.',
    rest: 'Rest is running low this week: protect an early night or a slow evening.',
    social: 'Social time is running low this week: message someone who feels good to be around.',
    fun: 'Fun is running low this week: put something playful on the calendar.',
    work: 'Work is running low this week: one small focused block will help.',
  };

  SB.balanceScore = function (counts) {
    const wheel = {};
    for (const k of Object.keys(TARGETS)) {
      const v = Number((counts || {})[k]) || 0;
      wheel[k] = Math.max(0, Math.min(100, Math.round((v / TARGETS[k]) * 100)));
    }
    const order = ['health', 'rest', 'social', 'fun', 'work'];
    const lowest = order.reduce((a, b) => (wheel[b] < wheel[a] ? b : a), order[0]);
    return { wheel, advice: ADVICE[lowest] };
  };

  SB.pickMessage = function (library, ctx) {
    const avg = Number.isFinite(ctx.energyAvg) ? ctx.energyAvg : 3;
    const tone = avg <= 2 ? 'low' : avg <= 3.5 ? 'mid' : 'high';
    let pool = (library || []).filter(m => (ctx.voice && ctx.voice !== 'mix' ? m.voice === ctx.voice : true));
    if (avg <= 2) pool = pool.filter(m => m.voice !== 'coach');
    const toned = pool.filter(m => m.tone === tone);
    const use = toned.length ? toned : pool;
    if (!use.length) return '';
    const seed = Math.abs(Number(ctx.seed) || 0);
    return use[seed % use.length].text;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SB;
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB || (g.SB = {});

  // "Read me when things get hard": a new letter every time, built from her own goals and her own wins.
  // Nothing here reads her diary, mood or health entries.
  const GREET = ['Hey {name}.', 'Hi {name}. I am glad you opened this.', 'Dear {name},', '{name}, come here for a second.', 'Hello {name}. Breathe first, then read.', '{name}, you made it to this page. Good.'];
  const OPEN = [
    'A hard day is a day, not a verdict.',
    'You are tired, not broken. They feel the same at 11 pm and they are completely different.',
    'Whatever is loud in your head right now gets quieter after water, food and sleep. Brains are annoyingly physical.',
    'If your brain feels stuck, that is a tired brain asking for a break, not proof that something is wrong with you.',
    'Fear of failing is loudest right before something that matters to you. That is how you know it matters.',
    'You do not have to feel confident to keep going. Confidence usually shows up after the next small step, not before.',
    'Too many thoughts means you are carrying too much in your head. Not everything has to be solved tonight.',
    'Not knowing how things will turn out is uncomfortable, but it is not danger. Not knowing yet is allowed.',
    'Some people have not treated you the way you deserve. That says something about them and nothing about your worth.',
    'You are allowed to do today at half speed.',
    'Hard stretches end, even the ones that feel permanent at 2 am.',
    'You have got through hard days before and you are still here, still trying. That is not luck, that is you.',
    'The goal today is not to fix everything. It is to get to tomorrow in one piece.',
    'Slow is not stuck.',
    'Workload piles up faster than a person can carry it. Putting some of it down for tonight is not quitting.',
    'You are comparing your insides to everyone else\'s outsides. Stop the race for tonight.',
  ];
  const PROOF_FALLBACK = [
    'You opened this instead of giving up on the day. That counts.',
    'You are still here, still trying, and that is the part that matters most.',
    'Wanting to feel better is already a step in the right direction.',
  ];
  const STEPS = [
    'Drink a glass of water and eat something real.',
    'Pick one tiny task, set a five-minute timer, and stop when it rings.',
    'Step outside for five minutes. No phone, no pace.',
    'Message someone who makes you feel good, even just a heart.',
    'Write what is looping in your head, then park it for tomorrow.',
    'Put on one song and move however you like.',
    'Close the laptop for twenty minutes.',
    'Take a warm shower and change into something comfortable.',
    'Tidy one surface. Just one.',
    'Breathe in for four, out for six, five times.',
    'Write down the very next smallest step, and only that one.',
    'Ask one person for help with one thing.',
    'Stretch your neck and shoulders for two minutes.',
    'If it is late, go to bed. The problem will still be here, but you will be sharper.',
  ];
  const CLOSE = [
    'I am rooting for you. Always.',
    'Come back whenever you need. There is always a new letter.',
    'You do not have to be fine today. You only have to be kind to yourself.',
    'One small thing, then rest. That is a good day.',
    'You have more people on your side than it feels like tonight.',
    'Be as patient with yourself as you would be with a friend.',
    'Tomorrow is a fresh page, and you do not have to write all of it today.',
    'Proud of you for even reading this.',
  ];
  const SIGN = ['Bolt', 'Future you, December 2027', 'Rooting for you, Bolt', 'Your 2027 self', 'Your biggest fan, Bolt'];

  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  SB.letterRng = rng;
  const pick = (arr, r) => arr[Math.floor(r() * arr.length)];
  const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  const short = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  // ctx: { name, vision, postcards: {area: text}, goals: [{title, why}], doneTotal, lastDone, habit: {name, streak}, funLast, milestonesDone, next: {title, days} }
  SB.composeLetter = function (ctx, r) {
    const c = ctx || {};
    const name = c.name && c.name !== 'there' ? c.name : 'friend';
    // Something she wrote herself: a goal's reason, a December 2027 postcard, or her vision line.
    const mine = [];
    (c.goals || []).forEach(x => { if (x && x.why && x.title) mine.push({ label: `You wrote this about “${short(x.title, 60)}”:`, text: x.why }); });
    Object.values(c.postcards || {}).forEach(t => { if (t) mine.push({ label: 'Picture December 2027:', text: String(t).replace(/^December 2027:\s*/i, '') }); });
    if (c.vision) mine.push({ label: 'Your whole 2027, in your words:', text: String(c.vision).replace(/^By 31 December 2027:\s*/i, '') });
    const proofs = [];
    if (c.doneTotal >= 1) proofs.push(`You have ticked off ${plural(c.doneTotal, 'task')} since you started here. Each one was you, choosing to keep going.`);
    if (c.lastDone) proofs.push(`The last thing you finished was “${short(c.lastDone, 70)}”. That is not nothing.`);
    if (c.habit && c.habit.streak >= 2) proofs.push(`You have a ${c.habit.streak}-day streak on “${short(c.habit.name, 50)}”. Past-you built that.`);
    if (c.funLast) proofs.push(`Not long ago you logged “${short(c.funLast, 60)}”. You are allowed more of that.`);
    if (c.milestonesDone >= 1) proofs.push(`You have already ticked off ${plural(c.milestonesDone, 'milestone')} on the way to 2027.`);
    if (c.next && c.next.title) proofs.push(`${plural(c.next.days, 'day')} until ${short(c.next.title, 50)}. There is time to move at a human pace.`);
    const parts = {
      greeting: fill(pick(GREET, r), { name }),
      opener: pick(OPEN, r),
      why: mine.length ? pick(mine, r) : null,
      proof: pick(proofs.length ? proofs : PROOF_FALLBACK, r),
      steps: [],
      close: pick(CLOSE, r),
      sign: pick(SIGN, r),
    };
    const pool = [...STEPS];
    for (let i = 0; i < 3; i++) parts.steps.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    return { parts, plain: SB.letterPlain(parts) };
  };

  SB.letterPlain = p => [p.greeting, p.opener, p.why ? `${p.why.label} ${p.why.text}` : '', p.proof, 'For right now: ' + (p.steps || []).join(' '), p.close, p.sign].filter(Boolean).join('\n');

  // A letter that has not been written to her before. Retries with fresh dice until the text is new.
  SB.newLetter = function (ctx, saved, seed) {
    const seen = new Set((saved || []).map(l => l.plain));
    let letter = null;
    for (let i = 0; i < 300; i++) {
      letter = SB.composeLetter(ctx, rng((Number(seed) || 1) + i * 7919));
      if (!seen.has(letter.plain)) break;
    }
    return letter;
  };

  SB.LETTER_POOLS = { GREET, OPEN, STEPS, CLOSE, SIGN };
  if (typeof module !== 'undefined' && module.exports) module.exports = SB;
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB || (g.SB = {});

  // Placeholders: {goal} {days} {event}. Written fresh for the 2027 year.
  const LIB = {
    hype: {
      low: [
        "Low battery day? Plug in, not out. Tiny wins count and I'm cheering for every single one.",
        "Today's mission: be a houseplant. Water, sunlight, one small thing done. That's thriving.",
        "Your brain said 'buffering'. Fine. We do one easy task and a snack. Legend behaviour.",
        "Not every day is a boss fight. Today is a side quest: one gentle step toward {goal}.",
        "Rest is not a plot twist, it's part of the script. Do the minimum, then dance badly in the kitchen.",
        "{days} days until {event} and you are allowed to have a soft day. Main character, slow episode.",
        "Permission slip signed: you may do less today and still be absolutely brilliant.",
        "Energy at 2? Great, we're doing the 'tiny but mighty' version of today.",
        "Your only job: one small thing, one glass of water, one deep breath. Go be iconic.",
        "Soft-launch your day. Hard-launch tomorrow. Today you're still incredible.",
      ],
      mid: [
        "Okay okay okay, steady energy! Perfect for chipping away at {goal}. Let's gooo.",
        "{days} days to {event}. That's enough time to do something wildly cool. Start with one step.",
        "You vs. the to-do list: you've got the better playlist. Press play.",
        "Plot update: you're doing better than your brain's dramatic narration says.",
        "One focused block, one dance break, repeat. That's the whole cheat code.",
        "Today's vibe: competent, curious, slightly chaotic. Ship something small.",
        "You said you wanted a big year. Big years are made of days exactly like this one.",
        "Imagine telling December-you 'I did the thing'. Now go do the thing for {goal}.",
        "Quick check: water, posture, one task you've been dodging. Handle it, then reward yourself.",
        "Future you is watching this episode and clapping already.",
      ],
      high: [
        "FULL POWER DAY! Aim it at {goal} before it escapes. Zoom zoom.",
        "You woke up with main-character energy. Use it on the hardest task first, then victory dance.",
        "{days} days until {event}. With this energy you could plan it, book it and tell everyone.",
        "Big brain, big heart, strong body: that's the trifecta. Go cook something impressive.",
        "Today's menu: one ambitious thing, one fun thing, one dance party. No substitutions.",
        "You're a robotics engineer in the making, so run the experiment: go all in on {goal} today.",
        "High energy detected! Deep work in the morning, joy in the evening. Chef's kiss.",
        "Today, say yes to the scary-exciting thing. You've got the fuel.",
        "Charge into {goal} like it owes you money. Politely, but with glitter.",
        "This is the kind of day that gets written into the highlight reel. Make it count.",
      ],
    },
    calm: {
      low: [
        "A quiet day is not a lost day. Do one honest thing and let the rest wait.",
        "You do not have to solve your whole life today. Only the next small step toward {goal}.",
        "The mind settles the way water does: when you stop stirring it. Sit with one slow breath.",
        "Even the tide pauses between waves. Rest is part of the movement.",
        "Be as kind to yourself as you would be to a friend carrying this much.",
        "Uncertainty is not failure. It is simply the part of the path you haven't walked yet.",
        "{days} days until {event}. The distance is walked one ordinary step at a time.",
        "Let today be small and sincere. That is enough.",
        "Thoughts are weather, not the sky. Let them pass and keep one gentle task in your hands.",
        "Slow is still forward. Choose one thing and give it your whole, unhurried attention.",
      ],
      mid: [
        "Steady effort changes more than bursts of drama. Return to {goal} once today.",
        "You cannot control the outcome, only the quality of your effort. Give it freely.",
        "Clarity often arrives after you begin, not before. Start the smallest piece.",
        "Notice what is within your reach today, and set the rest down gently.",
        "{days} days until {event}. Prepare patiently; the day will meet you ready.",
        "Discipline is a form of self-respect. Keep one promise to yourself today.",
        "Fear of failing usually points at something you care about. Walk toward it, slowly.",
        "A good life is built from ordinary hours spent well. This is one of them.",
        "Let your work be simple and your attention complete.",
        "You have already survived every difficult day so far. Today is another you can meet.",
      ],
      high: [
        "Energy is a gift; spend it on what you will be proud of: {goal}.",
        "Do the hard thing while your mind is clear, then let the afternoon be soft.",
        "{days} days until {event}. Use this clear morning to lay a strong foundation.",
        "Ambition rooted in care for yourself lasts longer than ambition fuelled by fear.",
        "Today your mind is a clear lake. Place one meaningful stone in it.",
        "Take the long view: every focused hour is a quiet vote for the person you are becoming.",
        "Let strength and gentleness walk together today.",
        "You are building something that will outlast this mood. Build well.",
        "Begin with what matters most, and trust the rest to follow.",
        "Gratitude and effort together: thank your body, then put it to good work.",
      ],
    },
    coach: {
      mid: [
        "Lock in. One priority, one hour, no phone. Start with {goal}.",
        "{days} days to {event}. Calendar it, assign it, do it.",
        "Discipline beats motivation. Do the task, then feel good about it.",
        "No negotiating with yourself. Open the document. Type the first line.",
        "Two blocks of deep work today. Phone in another room. Go.",
        "Progress is a habit. Show up today even if it's average.",
        "You trained for hard things. Do the hardest one first.",
        "Stop planning, start shipping. A small finished thing beats a perfect idea.",
        "Eat well, move your body, finish your list. Simple, not easy, worth it.",
        "Your goals don't care how you feel. Do a clean 25 minutes on {goal} anyway.",
        "Decide. Commit. Execute. Repeat tomorrow.",
        "{days} days. That's 144 focused hours if you want it. Spend them on purpose.",
        "Quit waiting for the perfect mood. Earn it by starting.",
        "Review yesterday in two minutes, then win today.",
        "Make the next rep count: one clean task done properly.",
      ],
      high: [
        "You've got fuel. Attack {goal} first, before anything shiny.",
        "Peak window is now. Hardest task, full focus, 90 minutes. Move.",
        "Today is a scoreboard day. Finish three things that matter.",
        "{days} days until {event}. Execute today like it's the final sprint.",
        "Raise the bar by 10 percent today. Quietly. Consistently.",
        "Champions repeat the basics: sleep, train, focus, finish.",
        "No excuses, no drama. Just reps toward {goal}.",
        "Win the morning and the day follows. Go.",
        "Be so prepared that opportunity feels obvious. Prep session: now.",
        "Do it scared, do it tired, do it well. You're built for this year.",
        "You are one focused week away from a different position. Start today.",
        "Take the stage: pitch, present, submit. Hit send.",
        "Your standard is your future. Set it high before lunch.",
        "Push today so tomorrow can breathe.",
        "Own the day. Plan it, protect it, finish it.",
      ],
    },
    warm: {
      low: [
        "Hey you. It's okay to start slow today. I'm glad you're here.",
        "You are doing better than you think. One small step is plenty today.",
        "Be gentle with yourself. A good day can just mean getting through it with kindness.",
        "It's allowed to feel tired and still be on the right path to {goal}.",
        "Your feelings make sense. Let them be here while you do one tiny thing.",
        "Take a breath. Drink some water. You don't have to do everything now.",
        "{days} days until {event}. You can get there without rushing yourself.",
        "You deserve rest as much as you deserve progress. Today, rest counts.",
        "Reach out to someone kind today, even with a single message. You matter to people.",
        "Proud of you for showing up when it's hard. That's the real work.",
      ],
      mid: [
        "You're growing, even on the days it doesn't feel like it. Keep going with {goal}.",
        "Today, choose one thing for your future self and one thing for your present self.",
        "You are allowed to be both a work in progress and already enough.",
        "{days} days until {event}. Your effort is adding up quietly.",
        "Small kindnesses to yourself compound too: food, water, sleep, a walk.",
        "You've got people who believe in you, and I'm one of them.",
        "Let yourself enjoy something today, even a little. Joy is part of the plan.",
        "Your pace is valid. Steady is beautiful.",
        "Trust yourself a little more today. You've handled a lot already.",
        "Be proud of what you did yesterday, then take one gentle step today.",
      ],
      high: [
        "You've got lovely energy today. Share some of it with someone you care about.",
        "Shine a little: do something brave for {goal}, then celebrate it.",
        "{days} days until {event}. Look how far you've already come.",
        "Today is a good day to believe in yourself out loud.",
        "Do your hard thing early, then give the rest of the day to what makes you happy.",
        "You are building a life you'll love. Enjoy this part of the story.",
        "Take care of your body today: move, eat well, laugh.",
        "Your kindness and your ambition can live in the same person. They do, in you.",
        "Celebrate one tiny win from this week before you start today.",
        "Go gently and go boldly. You can do both.",
      ],
    },
  };

  SB.MESSAGES = [];
  for (const voice of Object.keys(LIB)) {
    for (const tone of Object.keys(LIB[voice])) {
      for (const text of LIB[voice][tone]) SB.MESSAGES.push({ voice, tone, text });
    }
  }

  SB.fillMessage = function (text, ctx) {
    const c = ctx || {};
    const goal = c.goal ? String(c.goal) : 'your goals';
    const days = Number.isFinite(c.days) ? String(c.days) : 'a few';
    const event = c.event ? String(c.event) : 'your next big date';
    return text.replace(/\{goal\}/g, goal).replace(/\{days\}/g, days).replace(/\{event\}/g, event);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SB;
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB || (g.SB = {});
  // The standalone site is public, so it carries no personal answers: only the life areas and empty lists.
  // Her goals, pictures and diary live in her own Firebase space, never in this code.
  const areas = [
    { id: 'finance', name: 'Finance', icon: 'wallet', color: '#C4861A' },
    { id: 'career', name: 'Career', icon: 'cpu', color: '#2D5BFF' },
    { id: 'education', name: 'Education & Research', icon: 'grad-cap', color: '#6A4DF0' },
    { id: 'relationships', name: 'Relationships', icon: 'users', color: '#D6456F' },
    { id: 'health', name: 'Health & Fitness', icon: 'activity', color: '#0FA37F' },
    { id: 'mental', name: 'Mental Fitness', icon: 'leaf', color: '#2B95C9' },
    { id: 'lifestyle', name: 'Life Bucket & Lifestyle', icon: 'globe', color: '#E3702E' },
    { id: 'personal', name: 'Personal', icon: 'smile', color: '#A24BC7' },
  ];
  const AREA_HABIT_ICON = { health: 'activity', mental: 'leaf', education: 'book', career: 'cpu', finance: 'wallet', relationships: 'users', lifestyle: 'globe' };
  SB.MASTERS_EXTRA = '';
  SB.DEFAULTS = { name: 'bbg', targetKg: null };
  SB.NO_AUTOSEED = true;
  SB.SEED = { vision: '', areas, goals: [], tasks: [], habits: [], learning: [], bucket: [], events: [], postcards: {}, pins: [] };
  SB.habitIcon = h => AREA_HABIT_ICON[h.area] || 'check-circle';
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB || (g.SB = {});
  // Line icon set, 24x24, drawn with currentColor. Static markup only: no user data ever goes in here.
  const I = {
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2M3 13h18"/>',
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-9 9"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    'check-circle': '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    'chevron-right': '<path d="M9 5l7 7-7 7"/>',
    'arrow-left': '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    pencil: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2.5"/>',
    sparkles: '<path d="M11 3l1.8 5.2L18 10l-5.2 1.8L11 17l-1.8-5.2L4 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    brain: '<path d="M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 003 3 3 3 0 003-3V7a3 3 0 00-3-3z"/><path d="M15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-3 3"/><path d="M12 8v8"/>',
    heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 018-2.7A4.5 4.5 0 0120 9c0 6-8 11-8 11z"/>',
    dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
    feather: '<path d="M20 4c-8 0-14 5-14 12l-2 4 4-2c7 0 12-6 12-14z"/><path d="M8 16l7-7"/>',
    flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>',
    moon: '<path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    droplet: '<path d="M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z"/>',
    utensils: '<path d="M6 3v8a2 2 0 002 2v8M10 3v8M6 7h4M17 3c-2 2-3 4-3 7h3v11"/>',
    activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    message: '<path d="M4 5h16v11H9l-5 4z"/>',
    party: '<path d="M4 20l5-13 8 8z"/><path d="M13 5l1-2M17 8l2-1M16 3.5h.01M20 11h.01M18 5.5h.01"/>',
    'mood-1': '<circle cx="12" cy="12" r="9"/><path d="M8.5 16.5c1.3-1.6 2.2-2.2 3.5-2.2s2.2.6 3.5 2.2M9 9.5h.01M15 9.5h.01"/>',
    'mood-2': '<circle cx="12" cy="12" r="9"/><path d="M8.5 15.5c2-1 5-1 7 0M9 9.5h.01M15 9.5h.01"/>',
    'mood-3': '<circle cx="12" cy="12" r="9"/><path d="M8.5 15h7M9 9.5h.01M15 9.5h.01"/>',
    'mood-4': '<circle cx="12" cy="12" r="9"/><path d="M8.5 14c1.2 1.4 2.2 1.8 3.5 1.8s2.3-.4 3.5-1.8M9 9.5h.01M15 9.5h.01"/>',
    'mood-5': '<circle cx="12" cy="12" r="9"/><path d="M8 13.5h8a4 4 0 01-8 0zM9 9.5h.01M15 9.5h.01"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    scale: '<path d="M12 4v16M6 20h12M5 8h14"/><path d="M5 8l-3 7a3 3 0 006 0zM19 8l-3 7a3 3 0 006 0z"/>',
    book: '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M5 17a3 3 0 013-3h11"/>',
    trophy: '<path d="M8 4h8v6a4 4 0 01-8 0zM8 6H4v2a4 4 0 004 4M16 6h4v2a4 4 0 01-4 4M12 14v4M8 20h8"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    wallet: '<path d="M4 7h14a2 2 0 012 2v10H6a2 2 0 01-2-2z"/><path d="M4 7l12-3v3M15.5 14h2"/>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="10" y="10" width="4" height="4"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    'grad-cap': '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5M22 9v6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0M16 4.5a3.5 3.5 0 010 7M18 14c2.2.8 3.5 3 3.5 6"/>',
    leaf: '<path d="M5 20C5 10 10 5 20 4c0 10-5 15-13 15"/><path d="M5 20l8-8"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    plane: '<path d="M21 4L3 11l7 3 3 7z"/><path d="M10 14l4-4"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    pin: '<path d="M12 21v-6M8 4h8l-1 6 3 3H6l3-3z"/>',
    quote: '<path d="M7 7h4v4c0 3-1 5-4 6M15 7h4v4c0 3-1 5-4 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>',
    reset: '<path d="M4 12a8 8 0 108-8H8M8 4L5 7l3 3"/>',
    mountain: '<path d="M3 20l6-11 4 6 3-4 5 9z"/>',
    flag: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    type: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14c1.2 1.4 2.2 1.8 3.5 1.8s2.3-.4 3.5-1.8M9 9.5h.01M15 9.5h.01"/>',
    couch: '<path d="M5 11V8a3 3 0 013-3h8a3 3 0 013 3v3"/><path d="M3 12a2 2 0 012 2v3h14v-3a2 2 0 012-2 2 2 0 00-2 2M5 17v2M19 17v2"/>',
    bell: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4z"/><path d="M10 21h4"/>',
    wave: '<path d="M3 9c2.500-2 4.500-2 7 0s4.500 2 7 0 3-1.500 4-1.500M3 15c2.500-2 4.500-2 7 0s4.500 2 7 0 3-1.500 4-1.500"/>',
    wine: '<path d="M7 3h10l-1 7a4 4 0 01-8 0zM12 14v7M8 21h8"/>',
    phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
    bot: '<rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.5h5"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.500" cy="8.500" r="1.200"/>',
    shuffle: '<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3.5 7.5l8.5 6 8.5-6"/>',
    images: '<rect x="7" y="3" width="14" height="14" rx="3"/><path d="M7 14l4-4 4 4 2-2 4 4M3 7v11a3 3 0 003 3h11"/>',
    shirt: '<path d="M8 4l-5 3 2 4 3-1v10h8V10l3 1 2-4-5-3a4 4 0 01-8 0z"/>',
  };
  SB.ICONS = I;
  SB.iconNames = Object.keys(I);

  if (typeof module !== 'undefined' && module.exports) module.exports = SB;
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB || (g.SB = {});

  // The tracker buddy: a little robot who roots for her. It teases choices, never her.
  const L = [];
  const add = (mood, reason, level, lines) => lines.forEach(text => L.push({ mood, reason, level, text }));

  add('cheer', 'any', null, [
    "Booting up and rooting for you. Pick one thing and let's make it a good one.",
    "I've got your back, human. Open Today and let's see what we can win.",
    "Systems check: you're capable, the plan is small enough, and I'm cheering. Go.",
    "Good to see you! Every tick on the list is a tiny victory lap.",
    "I believe in you at 100 percent, with a margin of error of zero. Start with the first task.",
    "You showed up, and that already counts. Let's stack one more win.",
    "Your 2027 is loading. Today's patch: one focused block and one fun thing.",
    "Beep boop: proud of you in advance. Go do the next thing.",
  ]);
  add('celebrate', 'any', null, [
    "Everything on the list is done! Do a victory dance, I'll wait.",
    "ALL DONE. Absolute legend behaviour. Go rest, you earned it.",
    "Full clear! I'm doing a little robot dance on your behalf.",
    "That's the whole list. Be proud, drink some water, and enjoy the evening.",
    "You finished it all. Tell someone you love, or at least tell me. Celebrate!",
    "Today's score: you 1, procrastination 0. Well played.",
  ]);
  add('comfort', 'any', null, [
    "Low battery today and that's okay. Do one tiny thing, drink water, rest. I'm right here.",
    "No pushing from me today. Be kind to yourself, and let small be enough.",
    "You don't owe the world a perfect day. Take a breath and pick the gentlest task.",
    "Rest counts as progress. I'll keep the lights on while you recharge.",
    "Hey, you're allowed to have a slow one. I'm proud of you for showing up at all.",
    "Today the plan is simple: be gentle, eat something, and go to bed early.",
  ]);

  // reason: late
  add('nudge', 'late', 'gentle', [
    "It's late. Maybe put the screen down soon and get some sleep? Tomorrow-you will thank you.",
    "Hey, your brain works best after rest. Wrap up and go to bed when you can.",
    "Night owl alert. Park your thoughts in the dump and go sleep.",
  ]);
  add('scold', 'late', 'medium', [
    "It's late again. Close the laptop and go to bed, your mornings are your superpower.",
    "Bedtime was a while ago. Park the thoughts in the dump and go sleep.",
    "Your best brain hours start in the morning. Protect them: get to bed now.",
  ]);
  add('scold', 'late', 'spicy', [
    "Excuse me, why are you still up? Close it, put the phone down, go to bed right now.",
    "We literally agreed on sleep. Dump the thoughts, shut the screen and go to bed.",
    "Midnight energy is a trap. Go sleep and meet your morning self like a pro.",
  ]);

  // reason: sleep
  add('nudge', 'sleep', 'gentle', [
    "Short sleep two nights in a row. Try an earlier bedtime tonight, even by 30 minutes.",
    "Your body is asking for rest. Try winding down early and see how you feel tomorrow.",
    "Sleep has been short lately. Set an alarm for bedtime tonight, not just for waking up.",
  ]);
  add('scold', 'sleep', 'medium', [
    "Two short nights in a row. Get to bed on time tonight, your brain needs it more than another hour of scrolling.",
    "Sleep is the first lever for your focus. Set a bedtime alarm and actually obey it.",
    "Your thesis brain runs on sleep. Plan an early night and stick to it.",
  ]);
  add('scold', 'sleep', 'spicy', [
    "Two short nights and you expect a sharp brain? Go to bed on time tonight, no negotiations.",
    "I'm not mad, I'm just a very concerned robot. Set a bedtime and get some sleep tonight.",
    "Sleep debt is not a personality. Close everything by your bedtime and go sleep.",
  ]);

  // reason: overdue
  add('nudge', 'overdue', 'gentle', [
    "A few things are waiting for you. Pick the smallest one and do it first.",
    "The list got a little long. Try one quick win to get moving again.",
    "No pressure, but some tasks are overdue. Pick one and start for just 10 minutes.",
  ]);
  add('scold', 'overdue', 'medium', [
    "Overdue tasks are piling up. Pick one, set a 25-minute timer and start now.",
    "The list is shouting. Do the oldest one first, then the rest feels lighter.",
    "Time to clear the backlog. Open the list, pick the top task and start.",
  ]);
  add('scold', 'overdue', 'spicy', [
    "That overdue pile is not going to shrink by itself. Pick one and start right now.",
    "Deadlines don't wait because we're feeling dramatic. Do the smallest one, then the next.",
    "Okay, enough avoiding the list. Open it, pick one and get moving.",
  ]);

  // reason: movement
  add('nudge', 'movement', 'gentle', [
    "Three days without moving. Try one song and a little dance, that counts.",
    "Your body misses you. Take a short walk when you can.",
    "A little movement will clear your head. Try 10 minutes, just a stroll is fine.",
  ]);
  add('scold', 'movement', 'medium', [
    "Three days without moving. Go for a 20-minute walk or dance to one song, right now.",
    "Your body is part of the plan. Put on a song and dance for three minutes.",
    "Sitting is not a strategy. Take a walk and come back sharper.",
  ]);
  add('scold', 'movement', 'spicy', [
    "Three days sitting? Stand up, put your shoes on and go for a walk. I'll wait.",
    "Your dream of dancing is not going to move itself. Put on a song and dance now.",
    "Move it, human. Go outside for 15 minutes, then come tell me about it.",
  ]);

  // reason: checkin
  add('nudge', 'checkin', 'gentle', [
    "We missed a couple of check-ins. Try a 10-second one today, just move the three sliders.",
    "Hey, I haven't heard from you in a while. Do a quick check-in so I know how you're doing.",
    "No judgment, just curious: how are you? Take a moment and set your sliders.",
  ]);
  add('scold', 'checkin', 'medium', [
    "Two days without a check-in. Do it now, it takes ten seconds and makes your plan better.",
    "I can't help if I can't see how you're doing. Open Today and set your sliders.",
    "The check-in is how the plan fits your energy. Take ten seconds and do it.",
  ]);
  add('scold', 'checkin', 'spicy', [
    "Ghosting your own tracker? Open Today and set your sliders, right now.",
    "I'm a robot with feelings and you've been ignoring me. Do the check-in and make it up to me.",
    "Two days of silence. Get the sliders set and let's get back on track.",
  ]);

  SB.BUDDY_LINES = L;

  SB.buddySay = function (ctx) {
    const c = ctx || {};
    const intensity = ['gentle', 'medium', 'spicy'].includes(c.intensity) ? c.intensity : 'medium';
    const seed = Math.abs(Number(c.seed) || 0);
    const fill = s => s.replace(/\{name\}/g, c.name || 'your buddy');
    const pick = (mood, reason, level) => {
      const pool = L.filter(l => l.mood === mood && (reason === null || l.reason === reason) && (level === null || l.level === level));
      return fill(pool[seed % pool.length].text);
    };

    if (c.restDay || (Number.isFinite(c.energyAvg) && c.energyAvg <= 2)) return { mood: 'comfort', text: pick('comfort', null, null) };
    if (c.allDone) return { mood: 'celebrate', text: pick('celebrate', null, null) };

    const reason = c.lateNight ? 'late'
      : c.sleepShortNights >= 2 ? 'sleep'
      : c.overdueCount >= 3 ? 'overdue'
      : c.noMovementDays >= 3 ? 'movement'
      : c.checkinMissedDays >= 2 ? 'checkin'
      : null;
    if (reason) {
      const mood = intensity === 'gentle' ? 'nudge' : 'scold';
      return { mood, text: pick(mood, reason, intensity) };
    }
    return { mood: 'cheer', text: pick('cheer', null, null) };
  };

  // Quick reactions to what she just did. They tease choices, never her, and go soft on low-energy days.
  const RX = {
    'task-add': ['Added. Writing it down is half the battle.', 'On the list. Future-you thanks you for being specific.', 'Nice, a clear task is a doable task. Want to do it first thing?', 'Got it. One more thing out of your head and into the plan.'],
    'task-add-many': ['Sorted {n} into tasks. Head already lighter?', '{n} new tasks, all in one place. Now pick just one to start.', 'Dumped, sorted, ready. Choose the smallest and go.'],
    'task-done': ['Ticked! {done} done today. Keep that momentum.', 'Boom. That one is behind you now.', 'Done and dusted. Tiny victory lap?', 'Look at you, actually doing the thing. {done} today.', 'Yes! That is how a big year gets built: one tick at a time.', 'Checked off. Proud of you, human.'],
    'task-done-rest': ['One tiny thing on a low-battery day is plenty. Well done.', 'Gentle win. Now rest, you have earned it.', 'Small and done. That is all today asks of you.'],
    'task-undo': { gentle: ['Un-ticked it? Fair enough if it was not really finished.', 'Moved it back to the list. No pressure, take your time.'], medium: ['Un-ticking? I saw that. Only if it genuinely was not done.', 'Back on the list it goes. Make sure that was honest.'], spicy: ['Un-ticking a task? Suspicious. Only if it truly was not done, human.', 'I saw that un-tick. Be honest with yourself, the list will know.'] },
    'task-overdue': { gentle: ['You have {overdue} overdue already. Maybe do one of those before adding more?', 'New task noted. The old ones are waiting for you too, gently.'], medium: ['{overdue} tasks overdue and you are adding more? Bold. Knock one out first.', 'Adding while the backlog grows? Clear one old task first, then we talk.'], spicy: ['{overdue} overdue and a new task? Do one of the old ones first. I am watching.', 'More tasks on top of {overdue} overdue? Creative. Finish one first.'] },
    'habit-done': ['Habit ticked. This is how streaks start.', 'Tiny habit, big compound interest. Nice.', 'That is the daily thing done. Easy, right?', 'Another day, another tick. Love it.'],
    'habit-undo': ['Un-ticked the habit? Only if it did not happen.', 'Back to open. Be honest, then go do it.'],
    checkin: ['Check-in saved. Now the plan fits your energy.', 'Thanks for telling me how you are. I will plan around it.', 'Got it. I will keep the heavy stuff for when you have the energy.'],
    'checkin-rest': ['Low battery noted. We keep today small and kind.', 'Thanks for telling me. No pushing today, I promise.'],
    meal: ['Logged. Eating on purpose counts.', 'Noted. Fuel is part of the plan.', 'Written down. Patterns show up once you can see them.', 'Good. A real meal does more for your focus than willpower.'],
    'meal-treat-run': { gentle: ['That is a few treat meals in a row. Totally human. Maybe something with veg or protein next?', 'Treats a few times running. No stress, just balance the next one with something fresh.'], medium: ['Three treat meals running. One pizza is fine, a streak adds up. Next one with some veg?', 'That is the third treat in a row. Your focus runs on real food. Add something green next.'], spicy: ['Junk three times in a row. I love pizza too, but your brain needs real fuel. Next meal: a vegetable and some protein. Go.', 'Third treat running. Not a crime, but this is how a week goes sideways. Fix it with the very next meal.'] },
    'meal-treat-week': { gentle: ['A lot of treats this week so far. Not a problem on its own, just worth a gentle reset.'], medium: ['More than half your meals this week were treats. A couple of proper meals will turn it around.'], spicy: ['Over half your week was treats. You know better, and your energy shows it. Two proper meals starting now.'] },
    'meal-skipping': ['You have skipped a couple of meals on more than one day. Your brain runs on food, so please fit in something real today.', 'Skipped meals two days running. That tends to make focus and mood worse, not better. Something proper soon?'],
    'meal-good-run': ['Three good meals in a row. Your body notices.', 'Good fuel, again. That is how steady energy gets built.'],
    'meal-skipped': ['Noted. If today got busy, something small soon will help your focus.', 'Logged, no judgement. Your brain runs on food, so try to fit something in.', 'Got it. Water and a small bite when you can.'],
    'steps-goal': ['Step goal reached! Your body just banked its win for today.', 'That is your steps done for the day. Legs of steel.', 'Goal hit. Everything after this is a bonus.'],
    'water-goal': ['All glasses filled! Your brain thanks you.', 'Water goal done. Hydrated and unstoppable.', 'Full tank. That is the easiest win of the day, banked.'],
    fun: ['Fun logged! Balance is part of the plan, not a break from it.', 'Yes! Joy counts. That fills the wheel.', 'Look at you having a life. Love it.', 'Logged. Work is better when the rest of life shows up too.'],
    pictures: ['More pictures! Your vision is getting real.', 'Lovely. Every picture makes the future easier to see.', 'Added. Look at that board, that is going to happen.'],
    dump: ['Out of your head and into the dump. Lighter?', 'Parked. You do not have to carry that one tonight.', 'Saved. The thoughts can rest now, and so can you.'],
    milestone: ['MILESTONE! That is 2027 happening for real.', 'Milestone ticked. Go and tell somebody.', 'One step closer. I am doing a robot dance.'],
  };

  SB.buddyReact = function (event, ctx) {
    const c = ctx || {};
    const intensity = ['gentle', 'medium', 'spicy'].includes(c.intensity) ? c.intensity : 'medium';
    const seed = Math.abs(Number(c.seed) || 0);
    const rest = !!c.restDay || (Number.isFinite(c.energyAvg) && c.energyAvg <= 2);
    const fill = s => s.replace(/\{done\}/g, c.doneToday || 1).replace(/\{n\}/g, c.n || 1).replace(/\{overdue\}/g, c.overdueCount || 0);
    const pick = (arr, mood) => ({ mood, text: fill(arr[seed % arr.length]) });
    switch (event) {
      case 'task-add':
        if (!rest && c.overdueCount >= 3) return pick(RX['task-overdue'][intensity], intensity === 'gentle' ? 'nudge' : 'scold');
        if (rest) return pick(RX['checkin-rest'], 'comfort');
        return (c.n || 1) > 1 ? pick(RX['task-add-many'], 'cheer') : pick(RX['task-add'], 'cheer');
      case 'task-done':
        if (c.allDone) return { mood: 'celebrate', text: pick(L.filter(l => l.mood === 'celebrate').map(l => l.text), 'celebrate').text };
        return rest ? pick(RX['task-done-rest'], 'comfort') : pick(RX['task-done'], 'cheer');
      case 'task-undo': return pick(RX['task-undo'][intensity], intensity === 'gentle' ? 'nudge' : 'scold');
      case 'habit-done': return rest ? pick(RX['task-done-rest'], 'comfort') : pick(RX['habit-done'], 'cheer');
      case 'habit-undo': return pick(RX['habit-undo'], 'nudge');
      case 'checkin': return rest ? pick(RX['checkin-rest'], 'comfort') : pick(RX.checkin, 'cheer');
      case 'meal':
        if (c.warn === 'skipping') return pick(RX['meal-skipping'], 'comfort');
        if (c.warn === 'treat-run' || c.warn === 'treat-week') return pick(RX['meal-' + c.warn][intensity], intensity === 'spicy' ? 'scold' : 'nudge');
        if (c.warn === 'good-run') return pick(RX['meal-good-run'], 'celebrate');
        return c.how === 'skipped' ? pick(RX['meal-skipped'], 'comfort') : pick(RX.meal, 'cheer');
      case 'steps-goal': return pick(RX['steps-goal'], 'celebrate');
      case 'water-goal': return pick(RX['water-goal'], 'celebrate');
      case 'fun': return pick(RX.fun, 'celebrate');
      case 'pictures': return pick(RX.pictures, 'cheer');
      case 'dump': return pick(RX.dump, rest ? 'comfort' : 'cheer');
      case 'milestone': return pick(RX.milestone, 'celebrate');
      default: return null;
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SB;
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB || (g.SB = {});

  const WEEKDAYS = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  const dow = s => new Date(Date.UTC(...s.split('-').map((n, i) => (i === 1 ? Number(n) - 1 : Number(n))))).getUTCDay();

  // Work categories for tasks: Masters, job applications, university (with a type), and a quiet "other".
  SB.CATS = [
    { id: 'masters', name: 'Masters', icon: 'globe', area: 'education' },
    { id: 'jobs', name: 'Job applications', short: 'Jobs', icon: 'briefcase', area: 'career' },
    { id: 'uni', name: 'University', short: 'Uni', icon: 'grad-cap', area: 'education' },
    { id: 'other', name: 'Other', icon: 'star', area: 'lifestyle' },
  ];
  SB.SUBS = [
    { id: 'project', name: 'Project' }, { id: 'thesis', name: 'Thesis' }, { id: 'paper', name: 'Research paper' },
    { id: 'lab', name: 'Lab report' }, { id: 'study', name: 'Study' }, { id: 'assignment', name: 'Assignment' },
    { id: 'exam', name: 'Exam' }, { id: 'other', name: 'Other' },
  ];
  const CAT_IDS = SB.CATS.map(c => c.id), SUB_IDS = SB.SUBS.map(s => s.id);
  SB.guessSub = function (text) {
    const t = String(text || '').toLowerCase();
    const has = re => re.test(t);
    if (has(/\bthesis\b/)) return 'thesis';
    if (has(/\b(paper|publication|journal|manuscript|conference|literature review)\b/)) return 'paper';
    if (has(/\blab\b|\blab report\b/)) return 'lab';
    if (has(/\b(assignment|homework|coursework|quiz)\b/)) return 'assignment';
    if (has(/\b(exam|midterm|final)\b/)) return 'exam';
    if (has(/\b(study|revise|revision|lecture|read chapter|notes)\b/)) return 'study';
    if (has(/\bproject\b/)) return 'project';
    return 'other';
  };
  const MASTERS_RE = new RegExp('\\b(masters?|ielts|gre|sop|statement of purpose|referees?|recommendation letters?|admission' + (SB.MASTERS_EXTRA ? '|' + SB.MASTERS_EXTRA : '') + ')\\b');
  const JOBS_RE = /\b(cv|resume|job|jobs|interview|apply|application|applications|linkedin|internship|portfolio|recruiter|cover letter)\b/;
  const UNI_RE = /\b(thesis|paper|lab|assignment|homework|exam|study|lecture|supervisor|project|coursework|research|quiz)\b/;
  // A task's category: what she set, else a best guess from its goal, area and words, so older tasks sort themselves.
  SB.catOf = function (t) {
    if (t && CAT_IDS.includes(t.cat)) return t.cat;
    const goal = t && t.goal, text = String((t && t.title) || '').toLowerCase();
    if (goal === 'g-masters') return 'masters';
    if (goal === 'g-job') return 'jobs';
    if (goal === 'g-grad' || goal === 'g-papers' || goal === 'g-skills') return 'uni';
    if (MASTERS_RE.test(text)) return 'masters';
    if (t && t.area === 'career') return 'jobs';
    const uni = UNI_RE.test(text), job = JOBS_RE.test(text);
    if (job && !uni) return 'jobs';
    if (uni || (t && t.area === 'education')) return 'uni';
    return 'other';
  };
  SB.subOf = function (t) {
    if (SB.catOf(t) !== 'uni') return null;
    if (t && SUB_IDS.includes(t.sub)) return t.sub;
    return SB.guessSub((t && t.title) || '');
  };
  SB.catArea = (cat, prev) => cat === 'other' ? (prev && !['education', 'career'].includes(prev) ? prev : 'lifestyle') : SB.CATS.find(c => c.id === cat).area;
  SB.catLabel = function (t) {
    const c = SB.catOf(t), def = SB.CATS.find(x => x.id === c), s = SB.subOf(t);
    return c === 'uni' && s ? `Uni · ${SB.SUBS.find(x => x.id === s).name}` : (def.short || def.name);
  };

  // Turn a messy brain-dump line into task fields using simple keyword rules (no AI).
  SB.sortDump = function (text, today) {
    const raw = String(text || '').trim();
    const t = raw.toLowerCase();
    const has = re => re.test(t);

    let area = 'lifestyle';
    if (has(/\b(mom|mum|dad|family|friend|friends|partner|boyfriend|date night)\b/)) area = 'relationships';
    else if (has(/\b(ielts|thesis|paper|exam|study|lecture|assignment|research|supervisor|gre)\b/) || (SB.MASTERS_EXTRA && has(new RegExp('\\b(' + SB.MASTERS_EXTRA + ')\\b')))) area = 'education';
    else if (has(/\b(budget|money|salary|pay|invoice|invest|save|saving|bank|spreadsheet)\b/)) area = 'finance';
    else if (has(/\b(cv|resume|job|interview|apply|application|linkedin|internship|company|portfolio)\b/)) area = 'career';
    else if (has(/\b(walk|gym|dance|swim|yoga|workout|run|exercise|sleep|water|cook|meal|stretch)\b/)) area = 'health';
    else if (has(/\b(journal|diary|meditat\w*|therapy|counsel\w*|pray\w*|breathe|breathing)\b/)) area = 'mental';

    let type = 'light';
    if (has(/\b(walk|gym|dance|swim|yoga|workout|run|exercise|stretch|clean|laundry)\b/)) type = 'body';
    else if (has(/\b(call|message|text|ask|present|speak|speaking|pitch|interview|meet|talk|referee|referees|reach out)\b/)) type = 'heart';
    else if (has(/\b(write|draft|code|read|study|thesis|solve|design|research|analy\w*|learn|practice|ielts|plan|essay|paper|sop)\b/)) type = 'mind';

    let importance = 2;
    if (has(/\b(urgent|asap|important|deadline)\b/) || raw.includes('!')) importance = 3;
    else if (has(/\b(maybe|someday|sometime|eventually)\b/)) importance = 1;

    let deadline = null;
    const iso = t.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    if (iso) deadline = iso[1];
    else if (has(/\b(today|tonight)\b/)) deadline = today;
    else if (has(/\btomorrow\b/)) deadline = SB.addDays(today, 1);
    else {
      for (const name of Object.keys(WEEKDAYS)) {
        if (new RegExp('\\b' + name + '\\b').test(t)) {
          let diff = (WEEKDAYS[name] - dow(today) + 7) % 7;
          if (diff === 0) diff = 7;
          deadline = SB.addDays(today, diff);
          break;
        }
      }
    }

    const title = (raw || 'New task').slice(0, 160);
    const cat = SB.catOf({ title: raw, area });
    return { title, area: SB.catArea(cat, area), cat, sub: cat === 'uni' ? SB.guessSub(raw) : null, type, importance, deadline, cost: type === 'light' ? 1 : 2 };
  };

  const byId = (arr, id) => (arr || []).find(x => x.id === id);

  // Everything the buddy needs to know, from her data. New users with no history are never scolded.
  SB.buddyContext = function (state, today) {
    const tasks = state.tasks || [];
    const checkins = state.checkins || [];
    const hour = Number.isFinite(state.hour) ? state.hour : 12;
    const todays = byId(checkins, today);
    const energyAvg = todays && Number.isFinite(todays.body) ? (todays.body + todays.mind + todays.heart) / 3 : null;
    const restDay = !!todays && todays.body <= 2 && todays.mind <= 2 && todays.heart <= 2;

    let checkinMissedDays = 0;
    // Only days since she started checking in count, and checking in today clears it.
    if (checkins.length && !todays) {
      const earliest = checkins.map(c => c.id).sort()[0];
      let cur = SB.addDays(today, -1);
      while (cur > earliest && !byId(checkins, cur)) { checkinMissedDays++; cur = SB.addDays(cur, -1); }
    }

    let sleepShortNights = 0;
    {
      const hasSleep = d => { const c = byId(checkins, d); return c && Number.isFinite(c.sleepH) ? c : null; };
      let cur = hasSleep(today) ? today : SB.addDays(today, -1);
      let c;
      while ((c = hasSleep(cur)) && c.sleepH < 6) { sleepShortNights++; cur = SB.addDays(cur, -1); }
    }

    const overdueCount = tasks.filter(t => !t.done && t.deadline && t.deadline < today).length;

    let noMovementDays = 0;
    if (checkins.length >= 3) {
      const moved = checkins.filter(c => (c.move || 0) >= 10).map(c => c.id).sort();
      const last = moved.length ? moved[moved.length - 1] : checkins.map(c => c.id).sort()[0];
      noMovementDays = Math.max(0, SB.daysBetween(last, today));
    }

    const energy = todays && Number.isFinite(todays.body) ? { body: todays.body, mind: todays.mind, heart: todays.heart } : { body: 3, mind: 3, heart: 3 };
    const plan = SB.planDay(tasks, energy, today);
    const doneToday = tasks.filter(t => t.done && t.doneAt === today).length;
    const allDone = doneToday >= 1 && plan.musts.length === 0;

    return {
      energyAvg, restDay, checkinMissedDays, sleepShortNights, overdueCount, noMovementDays,
      lateNight: hour >= 23 || hour < 5,
      mustsDone: doneToday, mustsTotal: doneToday + plan.musts.length, allDone,
    };
  };

  // Counts for the balance wheel over the last 7 days (today inclusive).
  // The fun log: each kind feeds one wheel slice. Move, people and rest map to the wheel; play, outdoors and create are all "fun".
  SB.FUN_KINDS = [
    { id: 'move', name: 'Move', icon: 'activity', color: '#0FA37F', slice: 'health', hint: 'Dance, swim, walk, gym' },
    { id: 'people', name: 'People', icon: 'users', color: '#D6456F', slice: 'social', hint: 'Friends, family, dates' },
    { id: 'play', name: 'Play', icon: 'party', color: '#E3702E', slice: 'fun', hint: 'Games, shows, hobbies' },
    { id: 'outdoors', name: 'Outdoors', icon: 'mountain', color: '#2B95C9', slice: 'fun', hint: 'Trips, sunsets, new places' },
    { id: 'rest', name: 'Rest', icon: 'couch', color: '#6A4DF0', slice: 'rest', hint: 'Slow time, naps, no screens' },
    { id: 'create', name: 'Create', icon: 'sparkles', color: '#C4861A', slice: 'fun', hint: 'Make something just for fun' },
  ];
  // ---------- what drains her ----------
  // Preset drains, with the habit to break each could become.
  SB.DRAINS = [
    { id: 'sleep', label: 'Too little sleep', habit: 'In bed on time' }, { id: 'meals', label: 'Skipped meals', habit: 'Eat three proper meals' },
    { id: 'screen', label: 'Too much screen time', habit: 'Screens off an hour before bed' }, { id: 'scroll', label: 'Doomscrolling', habit: 'No scrolling in bed' },
    { id: 'think', label: 'Overthinking', habit: 'Write the thought down, then close it' }, { id: 'work', label: 'Too much workload', habit: 'Pick three must-dos, drop the rest' },
    { id: 'unsure', label: 'Uncertainty', habit: 'Do one small step instead of planning more' }, { id: 'fail', label: 'Fear of failing', habit: 'Send it at 80 percent' },
    { id: 'conf', label: 'Low confidence', habit: 'Write one thing I did well today' }, { id: 'people', label: 'Draining people', habit: 'Limit time with draining people' },
    { id: 'still', label: 'No movement', habit: 'Move for 20 minutes' }, { id: 'caffeine', label: 'Late caffeine', habit: 'No caffeine after 2 pm' },
    { id: 'stuck', label: 'Brain stuck', habit: 'Walk away for 10 minutes when stuck' },
  ];
  SB.drainsOn = (drains, date) => (drains || []).filter(d => d.date === date);
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const energyOf = c => mean(['body', 'mind', 'heart'].map(k => c[k]).filter(Number.isFinite));
  // Her repeat offenders over the last `days` days. Compares her average energy on those days with her other check-in days.
  // It only says what tends to go together; it never claims a cause.
  SB.drainPatterns = (drains, checkins, today, days = 14) => {
    const since = SB.addDays(today, -(days - 1)), inRange = (drains || []).filter(d => d.date >= since && d.date <= today), by = new Map();
    inRange.forEach(d => { const k = d.label.toLowerCase(), cur = by.get(k) || { label: d.label, id: d.preset || null, dates: new Set() }; cur.dates.add(d.date); by.set(k, cur); });
    const cks = (checkins || []).filter(c => c.id >= since && c.id <= today).map(c => ({ date: c.id, e: energyOf(c) })).filter(c => c.e !== null);
    return [...by.values()].map(x => {
      const on = cks.filter(c => x.dates.has(c.date)).map(c => c.e), off = cks.filter(c => !x.dates.has(c.date)).map(c => c.e);
      const ok = on.length >= 3 && off.length >= 3;
      return { label: x.label, id: x.id, days: x.dates.size, avgOn: ok ? Math.round(mean(on) * 10) / 10 : null, avgOff: ok ? Math.round(mean(off) * 10) / 10 : null };
    }).sort((a, b) => b.days - a.days || a.label.localeCompare(b.label));
  };
  // Water: glasses per day on the check-in. The streak counts days in a row that hit the goal, counting today only once it is hit.
  SB.DEFAULT_WATER_GOAL = 8; SB.GLASS_ML = 250;
  SB.waterStats = (checkins, today, goal = SB.DEFAULT_WATER_GOAL) => {
    const by = new Map((checkins || []).filter(c => Number.isFinite(c.water) && c.water >= 0).map(c => [c.id, c.water]));
    const got = d => by.has(d) ? by.get(d) : 0, n = got(today);
    let streak = 0, d = n >= goal ? today : SB.addDays(today, -1);
    while (got(d) >= goal && streak < 400) { streak++; d = SB.addDays(d, -1); }
    const week = Array.from({ length: 7 }, (_, i) => { const date = SB.addDays(today, i - 6); return { date, glasses: got(date), hit: got(date) >= goal }; });
    return { today: n, goal, hit: n >= goal, litres: Math.round(n * SB.GLASS_ML / 10) / 100, streak, week, daysHit: week.filter(x => x.hit).length };
  };
  // Steps: each day lives on its own check-in, so a new day starts empty and old days stay in her history.
  SB.DEFAULT_STEP_GOAL = 8000;
  SB.stepStats = (checkins, today, goal = SB.DEFAULT_STEP_GOAL) => {
    const by = new Map((checkins || []).filter(c => Number.isFinite(c.steps) && c.steps >= 0).map(c => [c.id, c.steps]));
    const week = Array.from({ length: 7 }, (_, i) => { const date = SB.addDays(today, i - 6); return { date, steps: by.has(date) ? by.get(date) : null }; });
    const logged = week.filter(d => d.steps !== null && d.steps > 0), vals = logged.map(d => d.steps);
    return { today: by.has(today) ? by.get(today) : 0, week, avg7: vals.length ? Math.round(mean(vals)) : null, loggedDays: vals.length,
      best: vals.length ? Math.max(...vals) : null, daysHit: vals.filter(x => x >= goal).length, goal, pct: Math.min(100, Math.round((by.get(today) || 0) / goal * 100)) };
  };
  // Screen time: the 7-day average, and how her energy compares on heavy-screen days over 14 days (needs 3 of each, else null).
  SB.screenStats = (checkins, today, thr = 5) => {
    const num = x => Number.isFinite(x) ? x : null, within = n => (checkins || []).filter(c => c.id >= SB.addDays(today, -(n - 1)) && c.id <= today && num(c.screenH) !== null);
    const w7 = within(7).map(c => c.screenH), w14 = within(14);
    const hi = w14.filter(c => c.screenH >= thr).map(energyOf).filter(x => x !== null), lo = w14.filter(c => c.screenH < thr).map(energyOf).filter(x => x !== null);
    const ok = hi.length >= 3 && lo.length >= 3;
    return { avg7: w7.length ? Math.round(mean(w7) * 10) / 10 : null, days7: w7.length, heavyE: ok ? Math.round(mean(hi) * 10) / 10 : null, lightE: ok ? Math.round(mean(lo) * 10) / 10 : null, threshold: thr };
  };
  // ---------- food and sleep log ----------
  const toMin = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  SB.MEAL_TYPES = [
    { id: 'breakfast', name: 'Breakfast', icon: 'sun' }, { id: 'lunch', name: 'Lunch', icon: 'utensils' },
    { id: 'dinner', name: 'Dinner', icon: 'moon' }, { id: 'snack', name: 'Snack', icon: 'sparkles' },
  ];
  SB.MEAL_HOW = [{ id: 'cooked', name: 'Cooked', icon: 'home' }, { id: 'out', name: 'Ate out', icon: 'pin' }, { id: 'skipped', name: 'Skipped', icon: 'minus' }];
  SB.mealType = id => SB.MEAL_TYPES.find(t => t.id === id) || SB.MEAL_TYPES[3];
  SB.mealHow = id => SB.MEAL_HOW.find(t => t.id === id) || SB.MEAL_HOW[0];
  // Which meal a clock time most likely is.
  SB.mealTypeAt = hhmm => {
    const m = toMin(hhmm); if (m === null) return 'snack';
    if (m >= 240 && m < 660) return 'breakfast';
    if (m >= 660 && m < 930) return 'lunch';
    if (m >= 1050 && m < 1320) return 'dinner';
    return 'snack';
  };
  // A day's entries in the order she lived them; skipped meals (no time) sit in meal order.
  SB.mealsOn = (meals, date) => (meals || []).filter(m => m.date === date).slice().sort((a, b) => {
    const ta = toMin(a.time), tb = toMin(b.time), oa = SB.MEAL_TYPES.findIndex(t => t.id === a.type), ob = SB.MEAL_TYPES.findIndex(t => t.id === b.type);
    if (ta !== null && tb !== null) return ta - tb;
    return (oa - ob) || ((a.createdAt || 0) - (b.createdAt || 0));
  });
  SB.splitFoods = text => String(text || '').split(/[,\n]/).map(s => s.trim()).filter(Boolean);
  // Foods she has logged before, most useful first (same meal type counts double, recent beats old on ties).
  SB.foodSuggestions = (meals, type, limit = 12) => {
    const seen = new Map();
    (meals || []).slice().sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).forEach((m, i) => {
      if (m.how === 'skipped') return;
      SB.splitFoods(m.text).forEach(f => {
        const key = f.toLowerCase(), cur = seen.get(key) || { label: f, score: 0, last: 0 };
        cur.score += m.type === type ? 2 : 1; cur.last = i; seen.set(key, cur);
      });
    });
    return [...seen.values()].sort((a, b) => b.score - a.score || b.last - a.last).slice(0, limit).map(x => x.label);
  };
  // Hours slept from a bedtime and a wake time, across midnight. Null when either is missing or they are the same.
  SB.sleepHours = (bed, wake) => {
    const b = toMin(bed), w = toMin(wake); if (b === null || w === null || b === w) return null;
    return Math.round((((w - b) + 1440) % 1440) / 6) / 10;
  };
  SB.funKind = id => SB.FUN_KINDS.find(k => k.id === id) || SB.FUN_KINDS[2];
  SB.FUN_IDEAS = {
    health: ['Dance to three songs in your room, full volume.', 'Walk somewhere new for 20 minutes, no podcast.', 'Try a swim, a yoga video or a new class.'],
    social: ['Message a friend who feels good to be around and make a plan.', 'Call home for 10 minutes.', 'Ask a classmate to get coffee after your next lecture.'],
    rest: ['One evening with no screens after 9 pm.', 'A slow hour with tea and nothing planned.', 'Go to bed 30 minutes earlier tonight.'],
    fun: ['Watch something just because it looks fun.', 'Go and watch the sunset somewhere new.', 'Make something with no purpose: draw, cook, play music.'],
  };

  SB.weekCounts = function (state, today) {
    const start = SB.addDays(today, -6);
    const inWeek = d => !!d && d >= start && d <= today;
    const out = { work: 0, health: 0, social: 0, rest: 0, fun: 0 };
    const days = { health: new Set(), social: new Set(), rest: new Set(), fun: new Set() };
    for (const t of state.tasks || []) {
      if (!t.done || !inWeek(t.doneAt)) continue;
      if (SB.catOf(t) !== 'other' || t.area === 'finance') out.work++;
      if (t.area === 'relationships') out.social++;
    }
    for (const c of state.checkins || []) {
      if (!inWeek(c.id)) continue;
      if ((c.move || 0) >= 20) days.health.add(c.id);
      if (Number.isFinite(c.sleepH) && c.sleepH >= 7) days.rest.add(c.id);
      if (c.fun) days.fun.add(c.id);
      if (c.social) days.social.add(c.id);
    }
    for (const f of state.fun || []) {
      if (!inWeek(f.date)) continue;
      days[SB.funKind(f.kind).slice].add(f.date);
    }
    for (const k of Object.keys(days)) out[k] += days[k].size;
    return out;
  };

  const GENTLE = [
    'A slow 10-minute walk, no pace goals.',
    'Five minutes of gentle stretching.',
    'One song, a tiny dance in your room.',
  ];
  const ACTIVE = [
    'A 20-minute walk outside.',
    'Dance to two songs, full out.',
    'A short gym session: 20 minutes is plenty.',
    'Swim a few laps if you can get to a pool.',
    '15 minutes of yoga or stretching.',
    'Try something new today: a class, a sport or a video lesson.',
    'Walk while you call someone you like.',
  ];
  SB.healthSuggestion = function (bodyEnergy, seed) {
    const list = bodyEnergy <= 2 ? GENTLE : ACTIVE;
    return list[Math.abs(Number(seed) || 0) % list.length];
  };

  SB.nextEvent = function (events, today) {
    const upcoming = (events || [])
      .filter(e => e.date >= today || (e.end && e.end >= today))
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    if (!upcoming.length) return null;
    const e = upcoming[0];
    return { ...e, days: Math.max(0, SB.daysBetween(today, e.date)) };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SB;
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB || (g.SB = {});

  // A small built-in food list, used offline and never sent anywhere. Each row: names | kcal for one usual serving | quality | serving.
  // Quality is g (good), o (okay) or t (treat). Calories are rough averages: expect to be off by a third either way.
  const FOODS = [
    // breakfast and staples
    ['oats|oatmeal|porridge|overnight oats', 160, 'g', 'bowl'], ['muesli|granola', 220, 'o', 'bowl'], ['cornflakes|cereal', 150, 'o', 'bowl'],
    ['idli', 50, 'g', 'piece'], ['plain dosa|dosa', 170, 'o', 'piece'], ['masala dosa', 250, 'o', 'piece'], ['uttapam', 190, 'o', 'piece'], ['upma', 190, 'o', 'bowl'], ['poha', 180, 'o', 'plate'], ['sambar', 90, 'g', 'bowl'],
    ['paratha|parantha', 260, 'o', 'piece'], ['aloo paratha', 300, 'o', 'piece'], ['roti|chapati|phulka', 100, 'g', 'piece'], ['naan', 260, 'o', 'piece'], ['puri|poori', 140, 't', 'piece'],
    ['toast|bread', 80, 'o', 'slice'], ['whole wheat bread|brown bread|multigrain bread', 80, 'g', 'slice'], ['sandwich', 300, 'o', 'piece'], ['wrap|roll', 350, 'o', 'piece'], ['bagel', 270, 'o', 'piece'],
    ['pancake|pancakes|waffle|waffles', 220, 't', 'serving'], ['cereal bar|granola bar', 130, 'o', 'piece'],
    // protein
    ['egg|eggs|boiled egg', 75, 'g', 'piece'], ['omelette|omelet', 180, 'g', 'serving'], ['scrambled eggs|scrambled egg', 190, 'g', 'serving'], ['egg bhurji', 220, 'g', 'serving'],
    ['grilled chicken|chicken breast|tandoori chicken|chicken tikka', 230, 'g', 'serving'], ['chicken curry', 290, 'o', 'bowl'], ['butter chicken', 440, 'o', 'bowl'], ['chicken', 250, 'o', 'serving'], ['fried chicken', 320, 't', 'serving'], ['chicken nuggets|nuggets', 280, 't', 'serving'],
    ['fish|salmon|tuna|grilled fish', 210, 'g', 'serving'], ['fish curry', 240, 'g', 'bowl'], ['prawns|shrimp', 150, 'g', 'serving'], ['mutton|lamb|beef', 300, 'o', 'serving'], ['kebab|kebabs', 260, 'o', 'serving'], ['shawarma', 450, 'o', 'piece'], ['falafel', 60, 'o', 'piece'], ['hummus', 100, 'g', 'serving'],
    ['tofu', 120, 'g', 'serving'], ['paneer', 260, 'o', 'serving'], ['paneer butter masala|palak paneer|paneer curry', 340, 'o', 'bowl'], ['protein shake|whey|protein bar', 150, 'g', 'serving'],
    ['dal|daal|lentils|dal tadka', 180, 'g', 'bowl'], ['rajma', 220, 'g', 'bowl'], ['chana|chickpeas|chole', 210, 'g', 'bowl'], ['sprouts', 100, 'g', 'bowl'], ['beans', 130, 'g', 'bowl'],
    // veg, fruit, dairy
    ['salad|green salad', 80, 'g', 'bowl'], ['vegetables|veggies|sabzi|stir fry veg|steamed veg', 120, 'g', 'bowl'], ['soup|vegetable soup', 120, 'g', 'bowl'], ['cucumber|carrot|tomato', 25, 'g', 'piece'],
    ['banana', 105, 'g', 'piece'], ['apple', 95, 'g', 'piece'], ['orange', 62, 'g', 'piece'], ['mango', 200, 'g', 'piece'], ['grapes', 100, 'g', 'bowl'], ['berries|strawberries|blueberries', 70, 'g', 'bowl'], ['watermelon', 85, 'g', 'bowl'], ['papaya', 60, 'g', 'bowl'], ['fruit|fruits|fruit bowl', 90, 'g', 'bowl'], ['dates', 70, 'g', 'piece'],
    ['yogurt|yoghurt|curd|dahi|raita', 100, 'g', 'bowl'], ['greek yogurt', 120, 'g', 'bowl'], ['buttermilk|chaas|lassi', 110, 'g', 'glass'], ['milk', 120, 'g', 'glass'], ['cheese', 110, 'o', 'slice'],
    ['nuts|almonds|cashews|walnuts|peanuts|mixed nuts', 170, 'g', 'handful'], ['peanut butter', 190, 'o', 'serving'], ['seeds|chia', 90, 'g', 'serving'],
    // rice, pasta, mains
    ['rice|white rice|steamed rice', 200, 'o', 'bowl'], ['brown rice', 215, 'g', 'bowl'], ['jeera rice', 230, 'o', 'bowl'], ['fried rice', 330, 'o', 'plate'], ['biryani', 480, 'o', 'plate'], ['khichdi', 220, 'g', 'bowl'], ['curd rice', 230, 'o', 'bowl'],
    ['pasta', 350, 'o', 'plate'], ['mac and cheese|mac n cheese', 450, 't', 'plate'], ['noodles', 320, 'o', 'plate'], ['instant noodles|maggi|cup noodles', 380, 't', 'packet'], ['ramen', 450, 'o', 'bowl'],
    ['curry', 250, 'o', 'bowl'], ['sushi', 300, 'o', 'serving'], ['momos|momo|dumplings', 35, 'o', 'piece'], ['quinoa', 220, 'g', 'bowl'], ['potato|boiled potato|baked potato', 160, 'o', 'piece'], ['aloo gobi|aloo sabzi', 170, 'o', 'bowl'],
    ['thali', 700, 'o', 'plate'], ['home cooked meal|home food|homemade meal', 500, 'o', 'plate'],
    // treats and fast food
    ['pizza', 285, 't', 'slice'], ['burger|cheeseburger|hamburger', 350, 't', 'piece'], ['fries|french fries|chips and dip', 365, 't', 'serving'], ['hot dog', 290, 't', 'piece'], ['fast food|junk food|junk|takeaway meal', 650, 't', 'meal'],
    ['samosa', 260, 't', 'piece'], ['pakora|pakoda|bhajiya|bhaji', 250, 't', 'serving'], ['vada pav|vada|bonda', 290, 't', 'piece'], ['pani puri|golgappa|puchka', 30, 't', 'piece'], ['bhel|sev puri|chaat', 200, 'o', 'plate'], ['kachori', 280, 't', 'piece'], ['spring roll|spring rolls', 130, 't', 'piece'],
    ['chips|crisps|lays|doritos|kurkure|namkeen', 150, 't', 'small pack'], ['popcorn', 120, 'o', 'bowl'], ['biscuit|biscuits|cookie|cookies', 70, 't', 'piece'], ['chocolate|choco|candy bar|snickers|kitkat', 230, 't', 'bar'], ['candy|sweets|gummies', 150, 't', 'serving'],
    ['cake|pastry|cupcake', 350, 't', 'slice'], ['brownie', 250, 't', 'piece'], ['donut|doughnut', 250, 't', 'piece'], ['croissant', 230, 't', 'piece'], ['ice cream|icecream|gelato|kulfi', 210, 't', 'scoop'], ['gulab jamun', 150, 't', 'piece'], ['jalebi', 150, 't', 'piece'], ['halwa|ladoo|laddu|barfi|mithai|kunafa|baklava', 200, 't', 'piece'], ['dessert', 300, 't', 'serving'],
    // drinks
    ['water', 0, 'n', 'glass'], ['tea|green tea|black tea|herbal tea', 5, 'n', 'cup'], ['chai|masala chai|milk tea', 90, 'o', 'cup'], ['black coffee|americano', 5, 'n', 'cup'], ['coffee|latte|cappuccino|flat white|mocha', 150, 'o', 'cup'], ['iced coffee|frappe|frappuccino', 280, 't', 'cup'],
    ['coconut water', 45, 'g', 'glass'], ['juice|fresh juice', 110, 'o', 'glass'], ['packaged juice', 130, 't', 'glass'], ['smoothie', 200, 'o', 'glass'], ['milkshake|shake', 400, 't', 'glass'], ['bubble tea|boba', 350, 't', 'cup'],
    ['soda|cola|coke|pepsi|sprite|fanta|soft drink', 140, 't', 'can'], ['energy drink|red bull|monster', 110, 't', 'can'], ['diet coke|zero|diet soda', 0, 'n', 'can'],
  ];
  const SCORE = { g: 1, o: 0, t: -1 };
  const NUMWORD = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5, 'couple of': 2 };
  const UNITS = /^(slices?|pieces?|pcs|cups?|bowls?|plates?|glass(?:es)?|cans?|bars?|scoops?|handfuls?|packets?|small packs?|servings?|spoons?|tbsp|tsp)\b\s*(?:of\s+)?/;
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const index = [];
  FOODS.forEach(([names, kcal, q, unit]) => names.split('|').forEach(n => index.push({ key: n, re: new RegExp('\\b' + esc(n) + '(?:e?s)?\\b'), kcal, q, unit })));
  index.sort((a, b) => b.key.length - a.key.length);   // "masala dosa" before "dosa", "fried rice" before "rice"

  function parseItem(raw) {
    let s = String(raw || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim(), qty = 1;
    let m = /^(\d+(?:\.\d+)?|a|an|one|two|three|four|five|six|half|couple of)\b\s*(?:x\s*)?/.exec(s);
    if (m) { qty = isNaN(m[1]) ? NUMWORD[m[1]] : Math.min(+m[1], 20); s = s.slice(m[0].length).replace(UNITS, ''); }
    const tail = /\bx\s*(\d+)\b$/.exec(s) || /\b(\d+)\s*x$/.exec(s);
    if (tail) { qty = Math.min(+tail[1], 20); s = s.slice(0, tail.index).trim(); }
    const hit = index.find(e => e.re.test(s));
    return { raw: String(raw).trim(), qty, hit };
  }

  // What the list makes of a meal's text: rough calories, a quality label, and anything it did not recognise.
  SB.foodInfo = function (text) {
    const items = SB.splitFoods(text).map(parseItem);
    const known = items.filter(i => i.hit), unknown = items.filter(i => !i.hit).map(i => i.raw);
    const kcal = known.length ? Math.round(known.reduce((a, i) => a + i.hit.kcal * i.qty, 0) / 5) * 5 : null;
    const scored = known.filter(i => i.hit.q !== 'n');
    let quality = null;
    if (scored.length) { const mean = scored.reduce((a, i) => a + SCORE[i.hit.q], 0) / scored.length; quality = mean >= 0.5 ? 'good' : mean <= -0.5 ? 'treat' : 'okay'; }
    return { kcal, quality, unknown, count: items.length };
  };
  // How full she felt, 1 to 5. The list assumes one usual serving, so fullness scales its estimate: a plate she found too little was probably smaller.
  SB.FULLNESS = [{ v: 1, name: 'Too little', factor: 0.6 }, { v: 2, name: 'A bit little', factor: 0.8 }, { v: 3, name: 'Enough', factor: 1 }, { v: 4, name: 'A bit much', factor: 1.25 }, { v: 5, name: 'Too much', factor: 1.5 }];
  SB.fullness = n => SB.FULLNESS.find(x => x.v === n) || null;
  const roundKcal = n => Math.round(n / 5) * 5;
  // What she said wins over the list: her own label and her own calories (typed calories are never scaled).
  SB.mealResult = function (m) {
    if (!m || m.how === 'skipped') return { quality: null, kcal: null, unknown: [], adjusted: false };
    const info = SB.foodInfo(m.text), fl = SB.fullness(m.full), own = Number.isFinite(m.kcal);
    const kcal = own ? m.kcal : info.kcal === null ? null : roundKcal(info.kcal * (fl ? fl.factor : 1));
    return { quality: ['good', 'okay', 'treat'].includes(m.q) ? m.q : info.quality, kcal, unknown: info.unknown, adjusted: !own && !!fl && fl.factor !== 1 };
  };
  // Is the day's estimated total in a safe, typical range? Only judged when the day is finished and the numbers are trustworthy.
  // Bands are broad on purpose: under 1,200 is less than most adults need day after day, over 3,000 is a lot for most. Needs vary with size, age and activity.
  SB.CAL_BANDS = { low: 1200, high: 3000 };
  SB.dayCalorieCheck = function (meals, date, today, nowHM) {
    const day = (meals || []).filter(m => m.date === date), eaten = day.filter(m => m.how !== 'skipped');
    const res = eaten.map(m => ({ m, r: SB.mealResult(m) })), total = res.reduce((a, x) => a + (x.r.kcal || 0), 0);
    const mains = eaten.filter(m => m.type !== 'snack').length, unknown = res.reduce((a, x) => a + x.r.unknown.length, 0), noKcal = res.filter(x => x.r.kcal === null).length;
    const over = date < today || (date === today && (String(nowHM || '') >= '21:30'));
    const base = { total, mains, unknown, over };
    if (!eaten.length || total === 0) return { ...base, verdict: 'none' };
    if (!over) return { ...base, verdict: 'early' };
    if (unknown || noKcal || mains < 2) return { ...base, verdict: 'unsure' };
    return { ...base, verdict: total < SB.CAL_BANDS.low ? 'low' : total > SB.CAL_BANDS.high ? 'high' : 'ok' };
  };
  // Three finished days in a row that look low is worth saying out loud.
  SB.lowCalorieRun = (meals, today, nowHM) => { let n = 0; for (let i = 0; i < 5; i++) { const c = SB.dayCalorieCheck(meals, SB.addDays(today, -i), today, nowHM); if (i === 0 && !c.over) continue; if (c.verdict === 'low') n++; else break; } return n; };
  SB.QUALITY = { good: { name: 'Good', color: 'var(--good)' }, okay: { name: 'Okay', color: 'var(--muted)' }, treat: { name: 'Treat', color: '#C4861A' } };

  // Looks at the pattern, never one meal. One pizza is nothing; three treats in a row, or a week full of them, is worth a word.
  SB.foodPattern = function (meals, today) {
    const list = (meals || []).filter(m => m.date <= today).slice().sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')) || (a.createdAt || 0) - (b.createdAt || 0));
    const rated = list.filter(m => m.how !== 'skipped').map(m => ({ m, q: SB.mealResult(m).quality })).filter(x => x.q);
    let run = 0; for (let i = rated.length - 1; i >= 0 && rated[i].q === 'treat'; i--) run++;
    let goodRun = 0; for (let i = rated.length - 1; i >= 0 && rated[i].q === 'good'; i--) goodRun++;
    const since = SB.addDays(today, -6), week = rated.filter(x => x.m.date >= since);
    const counts = { good: 0, okay: 0, treat: 0 }; week.forEach(x => { counts[x.q]++; });
    let skipDays = 0; for (let i = 0; i < 3; i++) { const d = SB.addDays(today, -i); if (list.filter(m => m.date === d && m.how === 'skipped' && m.type !== 'snack').length >= 2) skipDays++; }
    const warnings = [];
    if (run >= 3) warnings.push('treat-run');
    else if (week.length >= 8 && counts.treat >= 5 && counts.treat / week.length >= 0.5) warnings.push('treat-week');
    if (skipDays >= 2) warnings.push('skipping');
    return { counts, run, goodRun, week: week.length, skipDays, warnings };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB || (g.SB = {});

  SB.COLLECTIONS = ['tasks', 'goals', 'habits', 'habitLogs', 'checkins', 'diary', 'bucket', 'learning', 'dump', 'settings', 'events', 'pins', 'fun', 'letters', 'areas', 'meals', 'drains'];

  // One document per item, under the viewer's private subtree: data/users/<id>/app/<collection>/<itemId>.
  // db === null (signed out or unsupported) => memory mode: everything works, nothing persists.
  SB.createStore = function (db, userId) {
    const cloud = !!(db && userId);
    const cache = new Map();            // col -> Map(id -> body)
    const listeners = new Map();        // col -> Set(cb)
    const dbSubs = new Map();           // col -> unsubscribe
    const confirmed = new Map();        // col -> true once the store answered in full
    const chains = new Map();           // "col/id" -> promise chain (one write at a time per doc)
    const loading = new Map();          // col -> promise of the first read
    let lastErr = null;

    const sameVal = (a, b) => {
      if (a === b) return true;
      if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
      const ka = Object.keys(a), kb = Object.keys(b); if (ka.length !== kb.length) return false;
      return ka.every(k => sameVal(a[k], b[k]));
    };
    const sameMap = (a, b) => a.size === b.size && [...a].every(([id, body]) => b.has(id) && sameVal(body, b.get(id)));
    const colMap = col => { if (!cache.has(col)) cache.set(col, new Map()); return cache.get(col); };
    const ref = col => db.doc('data/users/' + userId + '/app').collection(col);
    const items = col => [...colMap(col).entries()].map(([id, body]) => ({ id, ...body }));
    const notify = col => { (listeners.get(col) || new Set()).forEach(cb => { try { cb(items(col)); } catch (e) { console.error(e); } }); };
    const fromSnap = snap => snap.docs.filter(d => d.exists !== false).map(d => [d.id, d.data()]);

    function enqueue(col, id, job) {
      const key = col + '/' + id;
      const run = (chains.get(key) || Promise.resolve()).then(job);
      chains.set(key, run.catch(() => {}));
      return run.catch(e => { lastErr = e; throw e; });
    }

    const store = {
      mode: cloud ? 'cloud' : 'memory',

      async list(col) {
        if (cloud && !confirmed.get(col) && !dbSubs.has(col)) {
          if (!loading.has(col)) {
            loading.set(col, ref(col).get().then(snap => {
              const local = new Map(colMap(col));
              const m = colMap(col); m.clear();
              fromSnap(snap).forEach(([id, body]) => m.set(id, body));
              local.forEach((body, id) => m.set(id, body)); // local edits win over the first read
              if (!snap.metadata.fromCache) confirmed.set(col, true);
            }).catch(e => { lastErr = e; }));
          }
          await loading.get(col);
        }
        return items(col);
      },

      put(col, id, obj) {
        const body = { ...obj }; delete body.id;
        colMap(col).set(id, body);
        notify(col);
        if (!cloud) return Promise.resolve();
        return enqueue(col, id, () => ref(col).doc(id).set(body));
      },

      remove(col, id) {
        colMap(col).delete(id);
        notify(col);
        if (!cloud) return Promise.resolve();
        return enqueue(col, id, () => ref(col).doc(id).delete());
      },

      subscribe(col, cb) {
        if (!listeners.has(col)) listeners.set(col, new Set());
        listeners.get(col).add(cb);
        Promise.resolve().then(() => { if (listeners.get(col).has(cb)) cb(items(col)); });
        if (cloud && !dbSubs.has(col)) {
          let firstSnap = true;
          const off = ref(col).onSnapshot(snap => {
            // A save comes back as two echoes (queued on this device, then confirmed by the server). Repaint only when something really changed.
            const next = new Map(fromSnap(snap)), prev = colMap(col), wasConfirmed = !!confirmed.get(col);
            if (!snap.metadata.fromCache) confirmed.set(col, true);
            const changed = firstSnap || (!wasConfirmed && confirmed.get(col)) || !sameMap(prev, next);
            firstSnap = false;
            if (!changed) return;
            prev.clear(); next.forEach((body, id) => prev.set(id, body));
            notify(col);
          }, e => { lastErr = e; });
          dbSubs.set(col, off);
        }
        return () => listeners.get(col).delete(cb);
      },

      synced() {
        if (!cloud) return true;
        if (!dbSubs.size) return false;
        return [...dbSubs.keys()].every(c => confirmed.get(c));
      },

      lastError: () => lastErr,

      exportAll() {
        const out = {};
        for (const c of SB.COLLECTIONS) out[c] = items(c);
        return out;
      },

      async importAll(all) {
        let n = 0;
        for (const col of Object.keys(all || {})) {
          if (!SB.COLLECTIONS.includes(col)) continue;
          for (const it of all[col] || []) { if (it && it.id) { await store.put(col, it.id, it); n++; } }
        }
        return n;
      },
    };
    return store;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SB;
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB || (g.SB = {});
  const ui = (SB.ui = {});

  // Safe element builder: strings become text nodes, never HTML.
  ui.h = function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    const add = c => {
      if (Array.isArray(c)) c.forEach(add);
      else if (c === null || c === undefined || c === false) return;
      else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    };
    kids.forEach(add);
    return el;
  };
  const h = ui.h;

  const SVGNS = 'http://www.w3.org/2000/svg';
  ui.svg = function (tag, attrs, ...kids) {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v));
    kids.forEach(c => c && el.appendChild(c));
    return el;
  };

  // Line icon from the SB.ICONS set. Static markup only.
  const parser = typeof DOMParser !== 'undefined' ? new DOMParser() : null;
  ui.icon = function (name, size = 20, cls) {
    const markup = (SB.ICONS && SB.ICONS[name]) || (SB.ICONS && SB.ICONS.star) || '';
    const doc = parser.parseFromString('<svg xmlns="' + SVGNS + '" viewBox="0 0 24 24">' + markup + '</svg>', 'image/svg+xml');
    const el = document.importNode(doc.documentElement, true);
    el.setAttribute('width', size); el.setAttribute('height', size);
    el.setAttribute('fill', 'none'); el.setAttribute('stroke', 'currentColor');
    el.setAttribute('stroke-width', '1.8'); el.setAttribute('stroke-linecap', 'round'); el.setAttribute('stroke-linejoin', 'round');
    el.setAttribute('aria-hidden', 'true'); el.setAttribute('focusable', 'false');
    el.setAttribute('class', 'ico' + (cls ? ' ' + cls : ''));
    return el;
  };

  // Progress ring with an optional centre label.
  ui.ring = function (pct, size, color, label, sub) {
    const r = (size - 8) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct || 0));
    const svg = ui.svg('svg', { viewBox: `0 0 ${size} ${size}`, width: size, height: size, role: 'img', 'aria-label': `${Math.round(p)} percent` },
      ui.svg('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', style: 'stroke:var(--ring-track)', 'stroke-width': 5 }),
      ui.svg('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', style: 'stroke:' + (color || 'var(--accent)'), 'stroke-width': 5, 'stroke-linecap': 'round',
        'stroke-dasharray': c.toFixed(1), 'stroke-dashoffset': (c * (1 - p / 100)).toFixed(1), transform: `rotate(-90 ${size / 2} ${size / 2})`, class: 'ring-arc' }));
    return h('div', { class: 'ring', style: { width: size + 'px', height: size + 'px' } }, svg,
      label != null ? h('div', { class: 'ring-label' }, h('b', {}, String(label)), sub ? h('span', {}, sub) : null) : null);
  };

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  ui.fmtDay = function (s) {
    if (!s) return '';
    const [y, m, d] = s.split('-').map(Number);
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return `${DAYS[wd]} ${d} ${MONTHS[m - 1]}`;
  };
  ui.fmtShort = s => { if (!s) return ''; const [, m, d] = s.split('-').map(Number); return `${d} ${MONTHS[m - 1]}`; };
  ui.weekday = s => { const [y, m, d] = s.split('-').map(Number); return DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };

  ui.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  ui.hashSeed = s => { let n = 0; for (const ch of String(s)) n = (n * 31 + ch.charCodeAt(0)) >>> 0; return n; };
  ui.newId = p => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // Bottom sheet / modal. build(contentEl, close) fills the panel.
  ui.sheet = function (title, build) {
    const overlay = h('div', { class: 'overlay' });
    const body = h('div', { class: 'sheet-body' });
    const close = () => { overlay.classList.add('out'); setTimeout(() => overlay.remove(), 160); document.body.classList.remove('noscroll'); if (SB.app) SB.app.flush(); };
    const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-label': title },
      h('div', { class: 'grab' }),
      h('div', { class: 'sheet-head' }, h('h3', {}, title), h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: close }, ui.icon('x', 18))),
      body);
    overlay.appendChild(panel);
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    document.body.appendChild(overlay);
    document.body.classList.add('noscroll');
    build(body, close);
    return { close };
  };

  ui.toast = function (msg) {
    const t = h('div', { class: 'toast', role: 'status' }, msg);
    document.body.appendChild(t);
    setTimeout(() => t.classList.add('show'), 10);
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2600);
  };

  // Bolt, the tracker buddy: a round, rosy little robot who roots for her. Face, arms and sparkles follow his mood.
  ui.robot = function (mood, size = 84) {
    const sv = ui.svg;
    const m = ['idle', 'cheer', 'celebrate', 'comfort', 'nudge', 'scold'].includes(mood) ? mood : 'idle';
    const cy = '#5CE1E6', pink = '#FFB3CB';
    const star = (x, y, r, fill) => sv('path', { d: `M${x} ${y - r} l${r * .3} ${r * .7} ${r * .7} ${r * .3} -${r * .7} ${r * .3} -${r * .3} ${r * .7} -${r * .3} -${r * .7} -${r * .7} -${r * .3} ${r * .7} -${r * .3}z`, fill });
    const heart = (x, y, s, fill) => sv('path', { d: `M${x} ${y + 5 * s} c-8 -5 -9 -10 -5 -12 c3 -1.5 5 .5 5 2.5 c0 -2 2 -4 5 -2.5 c4 2 3 7 -5 12z`, fill, class: 'cb-heart' });
    const pom = (cx, cyy) => sv('g', {}, sv('circle', { cx, cy: cyy, r: 7.5, fill: '#FF7AA8' }), sv('circle', { cx: cx - 2.4, cy: cyy - 2.4, r: 3, fill: '#FFC2D6' }), sv('circle', { cx: cx + 2.8, cy: cyy + 2, r: 1.9, fill: '#FFD166' }));
    const arm = (side) => {
      const l = side === 'l', sx = l ? 45 : 75, hx = l ? 21 : 99;
      return sv('g', { class: l ? 'cb-al' : 'cb-ar' }, sv('line', { x1: sx, y1: 84, x2: hx, y2: 65, stroke: '#8EC5FF', 'stroke-width': 8, 'stroke-linecap': 'round' }), pom(hx + (l ? -2 : 2), 60));
    };
    const eyeAt = cx => sv('g', {}, sv('ellipse', { cx, cy: 46, rx: 6, ry: 7.5, fill: cy }), sv('circle', { cx: cx + 2, cy: 43, r: 2.4, fill: '#fff' }), sv('circle', { cx: cx - 2, cy: 49.5, r: 1.1, fill: '#fff', opacity: .85 }));
    const eyes = () => {
      if (m === 'celebrate') return [star(45, 46, 9.5, '#FFD43B'), star(75, 46, 9.5, '#FFD43B')];
      if (m === 'comfort') return [sv('path', { d: 'M39 45 q6 7 12 0', stroke: cy, 'stroke-width': 3.4, fill: 'none', 'stroke-linecap': 'round' }), sv('path', { d: 'M69 45 q6 7 12 0', stroke: cy, 'stroke-width': 3.4, fill: 'none', 'stroke-linecap': 'round' })];
      if (m === 'scold') return [sv('ellipse', { cx: 45, cy: 48, rx: 5, ry: 5, fill: cy }), sv('ellipse', { cx: 75, cy: 48, rx: 5, ry: 5, fill: cy }), sv('circle', { cx: 46.5, cy: 46.5, r: 1.7, fill: '#fff' }), sv('circle', { cx: 76.5, cy: 46.5, r: 1.7, fill: '#fff' }),
        sv('path', { d: 'M37 37 l16 5', stroke: '#FF9E7A', 'stroke-width': 3.2, 'stroke-linecap': 'round' }), sv('path', { d: 'M83 37 l-16 5', stroke: '#FF9E7A', 'stroke-width': 3.2, 'stroke-linecap': 'round' })];
      if (m === 'nudge') return [sv('ellipse', { cx: 45, cy: 47, rx: 5, ry: 6.2, fill: cy }), sv('ellipse', { cx: 75, cy: 47, rx: 5, ry: 6.2, fill: cy }), sv('circle', { cx: 46.5, cy: 44.5, r: 1.8, fill: '#fff' }), sv('circle', { cx: 76.5, cy: 44.5, r: 1.8, fill: '#fff' }),
        sv('path', { d: 'M68 36 l14 -3', stroke: cy, 'stroke-width': 3, 'stroke-linecap': 'round' })];
      return [eyeAt(45), eyeAt(75)];
    };
    const mouth = () => {
      const o = { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
      if (m === 'celebrate') return sv('path', { d: 'M50 53 q10 14 20 0z', fill: '#FF7AA8', stroke: '#FF7AA8', 'stroke-width': 2, ...o });
      if (m === 'comfort') return sv('path', { d: 'M55 55 q5 4.5 10 0', stroke: pink, 'stroke-width': 3, fill: 'none', ...o });
      if (m === 'nudge') return sv('path', { d: 'M54 57 q3 -3 6 0 q3 3 6 0', stroke: pink, 'stroke-width': 3, fill: 'none', ...o });
      if (m === 'scold') return sv('path', { d: 'M54 59 q6 -6 12 0', stroke: pink, 'stroke-width': 3, fill: 'none', ...o });
      return sv('path', { d: 'M53 53 q7 11 14 0z', fill: '#FF8FB1', stroke: '#FF8FB1', 'stroke-width': 2, ...o });
    };
    const defs = sv('defs', {});
    const lg = (id, c1, c2) => { const g = sv('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }); g.append(sv('stop', { offset: 0, 'stop-color': c1 }), sv('stop', { offset: 1, 'stop-color': c2 })); return g; };
    defs.append(lg('cb-head', '#F4FAFF', '#B7D9FF'), lg('cb-body', '#C9E4FF', '#8EC5FF'));
    const kids = [defs,
      sv('ellipse', { cx: 60, cy: 115, rx: 26, ry: 4.5, fill: 'rgba(20,30,90,.16)' }),
      sv('ellipse', { cx: 50, cy: 108, rx: 9.5, ry: 5, fill: '#FFB703' }), sv('ellipse', { cx: 70, cy: 108, rx: 9.5, ry: 5, fill: '#FFB703' }),
      sv('rect', { x: 42, y: 70, width: 36, height: 36, rx: 17, fill: 'url(#cb-body)' }),
      sv('path', { d: 'M63 80 l-9 13 h6 l-3 11 10 -14 h-6z', fill: '#FFD43B', stroke: '#F59F00', 'stroke-width': 1, 'stroke-linejoin': 'round' }),
      sv('line', { x1: 60, y1: 17, x2: 60, y2: 10, stroke: '#8EC5FF', 'stroke-width': 3, 'stroke-linecap': 'round' }),
      sv('circle', { cx: 60, cy: 7, r: 9, fill: '#FFD43B', opacity: .32, class: 'cb-glow' }), sv('circle', { cx: 60, cy: 7, r: 5, fill: '#FFD43B' }), sv('circle', { cx: 58.5, cy: 5.6, r: 1.5, fill: '#fff' }),
      sv('circle', { cx: 21, cy: 47, r: 6.5, fill: '#7FB5F5' }), sv('circle', { cx: 99, cy: 47, r: 6.5, fill: '#7FB5F5' }), sv('circle', { cx: 21, cy: 47, r: 2.8, fill: '#FFD43B' }), sv('circle', { cx: 99, cy: 47, r: 2.8, fill: '#FFD43B' }),
      sv('ellipse', { cx: 60, cy: 46, rx: 39, ry: 30, fill: 'url(#cb-head)', stroke: '#9CCBFF', 'stroke-width': 2 }),
      sv('ellipse', { cx: 39, cy: 29, rx: 10, ry: 4, fill: '#fff', opacity: .65, transform: 'rotate(-24 39 29)' }),
      sv('rect', { x: 26, y: 29, width: 68, height: 35, rx: 17.5, fill: '#1D2A55' }),
      sv('rect', { x: 26, y: 29, width: 68, height: 35, rx: 17.5, fill: 'none', stroke: 'rgba(255,255,255,.16)', 'stroke-width': 1.5 }),
      sv('g', { class: 'cb-eyes' }, ...eyes()),
      sv('ellipse', { cx: 35, cy: 55, rx: 5.5, ry: 3.2, fill: '#FF8FB1', opacity: .75 }), sv('ellipse', { cx: 85, cy: 55, rx: 5.5, ry: 3.2, fill: '#FF8FB1', opacity: .75 }),
      mouth(),
      arm('l'), arm('r'),
    ];
    if (m === 'celebrate') kids.push(star(10, 18, 7, '#FFD43B'), star(110, 14, 6, '#FF7AA8'), star(108, 90, 5, '#5CE1E6'), star(12, 92, 5, '#FFD43B'));
    if (m === 'comfort') kids.push(heart(104, 14, 1.1, '#FF7AA8'), heart(14, 18, .8, '#FFB3CB'));
    const svg = sv('svg', { viewBox: '0 0 120 120', width: size, height: size, role: 'img', 'aria-label': 'Bolt, your buddy robot, looking ' + m }, ...kids);
    svg.classList.add('robot', 'cb', 'robot-' + m);
    return svg;
  };

  ui.progress = function (pct, color) {
    return h('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': Math.round(pct), 'aria-valuemin': 0, 'aria-valuemax': 100 },
      h('div', { class: 'bar-fill', style: { width: Math.max(0, Math.min(100, pct)) + '%', background: color || 'var(--accent)' } }));
  };

  ui.stepper = function (value, opts, onChange) {
    const { step = 1, min = 0, max = 999, unit = '', digits = 0 } = opts;
    const fmt = v => (v === null || v === undefined ? '–' : Number(v).toFixed(digits) + unit);
    const set = d => {
      const base = Number.isFinite(value) ? value : (opts.start ?? 0);
      const next = Math.min(max, Math.max(min, Math.round((base + d) * 100) / 100));
      onChange(next);
    };
    return h('div', { class: 'stepper' },
      h('button', { class: 'step-btn', 'aria-label': 'less', onclick: () => set(-step) }, ui.icon('minus', 16)),
      h('span', { class: 'step-val' }, fmt(value)),
      h('button', { class: 'step-btn', 'aria-label': 'more', onclick: () => set(step) }, ui.icon('plus', 16)));
  };

  ui.field = (label, input) => h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input);
  ui.empty = (icon, text) => h('div', { class: 'empty' }, h('div', { class: 'empty-ico' }, ui.icon(icon || 'sparkles', 28)), h('p', {}, text));

  ui.download = function (filename, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: filename });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  // Shrink a picked image to a small data URL so it fits comfortably in one saved document.
  ui.shrinkImage = (file, maxSide, quality) => ui.shrinkImageEx(file, maxSide, quality).then(r => r.data);
  ui.shrinkImageEx = function (file, maxSide = 480, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, maxSide / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve({ data: c.toDataURL('image/jpeg', quality), ratio: c.width / c.height });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file is not an image I can read.')); };
      img.src = url;
    });
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h } = SB.ui;
  const app = (SB.app = { S: {}, store: null, mode: 'memory', route: 'home', params: {}, dirty: false, caps: {}, booted: false });
  SB.views = SB.views || {};
  SB.COLLECTIONS.forEach(c => (app.S[c] = []));

  const TABS = [
    { id: 'home', icon: 'home', label: 'Home' },
    { id: 'goals', icon: 'target', label: 'Goals' },
    { id: 'tasks', icon: 'check-circle', label: 'Tasks' },
    { id: 'habits', icon: 'flame', label: 'Habits' },
    { id: 'mood', icon: 'smile', label: 'Mood' },
    { id: 'fun', icon: 'party', label: 'Fun' },
    { id: 'diary', icon: 'book', label: 'Diary' },
  ];
  const TAB_OF = { home: 'home', area: 'home', bucket: 'home', goals: 'goals', tasks: 'tasks', habits: 'habits', mood: 'mood', fun: 'fun', diary: 'diary', letters: 'home' };

  app.today = () => SB.localToday();
  app.cfg = () => Object.assign(
    { name: (SB.DEFAULTS && SB.DEFAULTS.name) || 'there', buddyName: 'Bolt', buddyFreq: 'always', intensity: 'medium', voice: 'mix', classTime: '08:00', bucketSaved: 0, vision: '', postcards: {} },
    app.S.settings.find(s => s.id === 'main') || {});
  app.saveCfg = patch => app.put('settings', 'main', { ...(app.S.settings.find(s => s.id === 'main') || {}), ...patch });

  let lastErrToast = 0;
  app.put = function (col, id, obj) {
    return app.store.put(col, id, obj).catch(() => {
      if (Date.now() - lastErrToast > 4000) { lastErrToast = Date.now(); SB.ui.toast("Couldn't save that. It's kept on this screen; check your connection."); }
    });
  };
  app.remove = (col, id) => app.store.remove(col, id).catch(() => SB.ui.toast("Couldn't delete that. Try again in a moment."));

  app.go = function (route, params) { app.route = route; app.params = params || {}; window.scrollTo(0, 0); app.render(); };

  const host = () => document.getElementById('view');
  function typing() {
    const a = document.activeElement;
    const el = host();
    if (!a || !el || !el.contains(a)) return false;
    if (a.tagName === 'TEXTAREA') return true;
    return a.tagName === 'INPUT' && !['range', 'checkbox', 'button', 'radio', 'file'].includes(a.type);
  }

  let lastPaintKey = null;
  function paint() {
    const el = host(); if (!el) return;
    const y = window.scrollY;
    const view = SB.views[app.route] || SB.views.home;
    let node;
    try { node = view(); } catch (e) { console.error(e); node = h('div', { class: 'card' }, h('h3', {}, 'Something went sideways'), h('p', {}, 'Your data is safe. Try another tab and come back.')); }
    // The fade-in belongs to moving between pages, not to every repaint after a save, or the page flickers.
    const key = app.route + ':' + JSON.stringify(app.params || {});
    if (node.classList && node.classList.contains('view') && key !== lastPaintKey) node.classList.add('enter');
    lastPaintKey = key;
    el.replaceChildren(node);
    window.scrollTo(0, y);
    paintNav(); paintBanner();
    if (app.bolt) app.bolt.sync();
  }
  // A page left open past midnight rolls over to the new day: today's cards start empty, yesterday stays in the history.
  let shownDay = SB.localToday();
  const rollover = () => { const d = SB.localToday(); if (d !== shownDay) { shownDay = d; app.render(); } };
  setInterval(rollover, 30000);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) rollover(); });
  app.render = function () { if (typing()) { app.dirty = true; return; } app.dirty = false; paint(); };
  app.flush = function () { if (app.dirty && !typing()) app.render(); };
  let raf = 0;
  app.schedule = function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(app.render); };

  function paintNav() {
    const nav = document.getElementById('nav'); if (!nav) return;
    const cur = TAB_OF[app.route] || null;
    nav.replaceChildren(h('div', { class: 'nav-inner' },
      h('div', { class: 'nav-brand' }, '2027', h('small', {}, 'Your second brain')),
      TABS.map(t => h('button', { class: t.id === cur ? 'on' : '', 'aria-label': t.label, 'aria-current': t.id === cur ? 'page' : null, onclick: () => app.go(t.id) },
        SB.ui.icon(t.icon, 21), t.label))));
  }

  let connectingTooLong = false;
  function paintBanner() {
    const b = document.getElementById('banner'); if (!b) return;
    b.replaceChildren();
    if (!app.store) return;
    if (app.mode === 'memory') {
      b.appendChild(h('div', { class: 'banner warn', role: 'status' }, "Not saving right now: this tab can't reach your private space, so changes only live on this screen. Use More, then Settings, then Download backup to keep them."));
    } else if (!app.store.synced() && connectingTooLong) {
      b.appendChild(h('div', { class: 'banner', role: 'status' }, 'Still connecting to your saved data. What you see may be out of date for a moment.'));
    }
  }

  app.moreBtn = () => h('button', { class: 'icon-btn', 'aria-label': 'Menu: life bucket, pictures, settings', onclick: () => app.go('more') }, SB.ui.icon('grid', 19));
  app.addBtn = () => h('button', { class: 'icon-btn on', id: 'fab', 'aria-label': 'Add something', onclick: () => app.openQuick() }, SB.ui.icon('plus', 21));
  // Page header: serif title, optional back button, page actions, then the + and menu buttons.
  app.top = function (title, opts) {
    const o = opts || {};
    return h('div', { class: 'top' },
      h('div', { class: 'row' },
        o.back ? h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => app.go(o.back) }, SB.ui.icon('arrow-left', 19)) : null,
        h('h1', {}, title)),
      h('div', { class: 'top-actions' }, o.actions || null, o.plain ? null : [app.addBtn(), app.moreBtn()]));
  };
  app.header = (title, backTo) => app.top(title, { back: backTo, plain: true });

  // Quick capture: the brain dump, one tap away from anywhere.
  app.openCapture = function () {
    SB.ui.sheet('Brain dump', (body, close) => {
      const ta = h('textarea', { placeholder: 'Anything on your mind: a task, a worry, an idea. One thing per line is fine.', 'aria-label': 'Brain dump' });
      const save = async () => {
        const lines = ta.value.split('\n').map(s => s.trim()).filter(Boolean);
        if (!lines.length) { close(); return; }
        for (const text of lines) await app.put('dump', SB.ui.newId('d'), { text: text.slice(0, 500), createdAt: Date.now() });
        SB.ui.toast(lines.length === 1 ? 'Saved. Out of your head, into your system.' : `Saved ${lines.length} things. Head a bit lighter?`);
        app.bolt.react('dump');
        close();
      };
      const mic = SB.extras && SB.extras.micButton ? SB.extras.micButton(ta) : null;
      body.append(ta, h('div', { class: 'row', style: { marginTop: '10px' } }, h('button', { class: 'btn pink grow', onclick: save }, 'Save it'), mic));
      setTimeout(() => ta.focus(), 50);
    });
  };

  // The + button: one sheet, the four things you add most.
  app.openQuick = function () {
    SB.ui.sheet('Add something', (body, close) => {
      const tile = (icon, label, fn) => h('button', { class: 'menu-item', onclick: () => { close(); setTimeout(fn, 60); } }, h('span', { class: 'big' }, SB.ui.icon(icon, 22)), label);
      body.append(h('div', { class: 'grid2' },
        tile('brain', 'Brain dump', () => app.openCapture()),
        tile('check-circle', 'Task', () => SB.v.taskSheet(null)),
        tile('book', 'Diary entry', () => app.go('diary')),
        tile('images', 'Pictures', () => SB.v.addPictures(null)),
        tile('party', 'Fun log', () => SB.v.funSheet(null))));
    });
  };

  async function pool(jobs, n) {
    let i = 0, failed = 0;
    const worker = async () => { while (i < jobs.length) { const job = jobs[i++]; try { await job(); } catch (e) { failed++; } } };
    await Promise.all(Array.from({ length: n }, worker));
    return failed;
  }

  // Writes her own answers into her private space, only the pieces that are missing, so nothing she changed is overwritten.
  let seeding = false;
  app.seedMissing = async function (opts) {
    if (seeding) return; seeding = true;
    try {
      const sd = SB.SEED, now = Date.now(), jobs = [], S = app.S;
      const has = (col, id) => S[col].some(x => x.id === id);
      const P = (col, id, obj) => { if (!has(col, id)) jobs.push(() => app.store.put(col, id, obj)); };
      const main = S.settings.find(x => x.id === 'main');
      if (!(opts && opts.pinsOnly)) {
        sd.goals.forEach(x => P('goals', x.id, { ...x, milestones: x.milestones.map(m => ({ ...m, done: false })) }));
        sd.tasks.forEach(x => P('tasks', x.id, { ...x, createdAt: now }));
        sd.habits.forEach(x => P('habits', x.id, x));
        sd.learning.forEach(x => P('learning', x.id, { ...x, log: {} }));
        sd.bucket.forEach(x => P('bucket', x.id, x));
        sd.events.forEach(x => P('events', x.id, x));
      }
      sd.pins.forEach((x, i) => { if (main && main.startersCleared && x.img) return; P('pins', x.id, { ...x, order: x.order || i }); });
      jobs.push(() => app.store.put('settings', 'main', { name: (SB.DEFAULTS && SB.DEFAULTS.name) || 'there', buddyName: 'Bolt', intensity: 'medium', voice: 'mix', classTime: '08:00', bucketSaved: 0, vision: sd.vision, postcards: sd.postcards, ...(main || {}), seeded: true, pinsSeeded: true, board2: true }));
      const failed = await pool(jobs, 4);
      if (opts && opts.toast !== false) SB.ui.toast(failed ? `Loaded, but ${failed} items didn't save. Try again from Settings.` : 'Your 2027 is loaded.');
    } finally { seeding = false; app.schedule(); }
  };

  // First open: load her answers once. Deterministic ids make a second device's run harmless.
  function maybeAutoSeed() {
    if (SB.NO_AUTOSEED || !app.store || seeding || !app.store.synced()) return;
    const S = app.S, main = S.settings.find(x => x.id === 'main');
    const hasCore = S.goals.length || S.tasks.length || S.habits.length || main;
    if (!hasCore) { app.seedMissing({ toast: false }); return; }
    if (!(main && main.board2)) app.seedMissing({ pinsOnly: true, toast: false });
  }
  app.maybeAutoSeed = maybeAutoSeed;

  app.isEmpty = () => SB.COLLECTIONS.every(c => app.S[c].length === 0);

  function buildShell() {
    const root = document.getElementById('root') || document.body;
    root.replaceChildren(
      h('div', { id: 'app' }, h('div', { id: 'banner' }), h('main', { id: 'view', 'aria-live': 'polite' })),
      h('nav', { id: 'nav', class: 'nav', 'aria-label': 'Main' }));
  }

  app.boot = async function () {
    buildShell();
    host().appendChild(h('div', { class: 'empty' }, h('div', { class: 'empty-ico' }, SB.ui.icon('bot', 28)), h('p', {}, 'Opening your second brain…')));
    paintNav();

    let db = null, uid = null;
    const hasPlatform = typeof g.claude !== 'undefined' && g.claude && typeof g.claude.use === 'function';
    if (SB.webPlatform) {
      // Standalone build: Firebase sign-in and storage, set up in src/web/platform.js.
      const wp = await SB.webPlatform();
      db = wp.db; uid = wp.uid; Object.assign(app.caps, wp.caps || {});
    } else if (hasPlatform) {
      const within = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise(r => setTimeout(() => r(null), ms))]);
      db = await within(g.claude.use('db'), 8000);
      const user = db ? await within(g.claude.use('user'), 3000) : null;
      uid = user && typeof user.id === 'function' ? await within(user.id(), 3000) : null;
      app.caps.promise = (async () => {
        for (const name of ['dictation', 'sample', 'downloads', 'desktop']) app.caps[name] = await within(g.claude.use(name), 4000);
        app.schedule();
      })();
    }
    app.store = SB.createStore(db && uid ? db : null, uid);
    app.mode = app.store.mode;
    SB.COLLECTIONS.forEach(col => app.store.subscribe(col, items => { app.S[col] = items; app.booted = true; app.schedule(); maybeAutoSeed(); }));
    setTimeout(() => { connectingTooLong = true; app.schedule(); }, 10000);
    app.booted = true;
    app.render();
  };

  document.addEventListener('focusout', () => setTimeout(() => app.flush(), 60));
  g.addEventListener('unhandledrejection', e => { console.error(e.reason); });
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, fmtShort } = SB.ui;
  const app = SB.app;
  const v = (SB.v = {});

  // Built-in sections plus any she adds herself (stored in the 'areas' collection), in the order she made them.
  Object.defineProperty(v, 'areas', {
    configurable: true,
    get() {
      const mine = (app.S.areas || []).slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
        .map(a => ({ id: a.id, name: a.name || 'My section', icon: SB.ICONS[a.icon] ? a.icon : 'star', color: /^#[0-9a-fA-F]{6}$/.test(a.color || '') ? a.color : '#6B7A90', tagline: a.tagline || '', custom: true }));
      return SB.SEED.areas.concat(mine);
    },
  });
  v.area = id => v.areas.find(a => a.id === id) || { id, name: id || 'Other', icon: 'star', color: '#6B7A90' };
  v.TYPES = { mind: 'Deep focus', heart: 'Courage', body: 'Body', light: 'Light' };
  v.TYPE_ICON = { mind: 'brain', heart: 'heart', body: 'dumbbell', light: 'feather' };
  // Small round badge in the area's colour, used on goal and task rows.
  v.areaBadge = (a, size = 40) => h('span', { class: 'area-badge', style: { background: a.color, width: size + 'px', height: size + 'px' } }, SB.ui.icon(a.icon, Math.round(size * .5)));
  v.chip = (icon, text, cls) => h('span', { class: 'chip' + (cls ? ' ' + cls : '') }, icon ? SB.ui.icon(icon, 14) : null, text);
  v.daySeed = () => SB.ui.hashSeed(app.today());
  v.checkin = date => app.S.checkins.find(c => c.id === date) || null;
  v.energy = () => {
    const c = v.checkin(app.today());
    return c && Number.isFinite(c.body) ? { body: c.body, mind: c.mind, heart: c.heart } : { body: 3, mind: 3, heart: 3 };
  };
  v.updateCheckin = function (patch) {
    const today = app.today();
    const cur = v.checkin(today) || { id: today, body: 3, mind: 3, heart: 3 };
    const out = app.put('checkins', today, { ...cur, ...patch, ts: Date.now() });
    if (['body', 'mind', 'heart', 'mood'].some(k => k in patch)) app.bolt.react('checkin');
    return out;
  };
  v.toggleTask = async t => {
    const done = !t.done;
    await app.put('tasks', t.id, { ...t, done, doneAt: done ? app.today() : null });
    app.bolt.react(done ? 'task-done' : 'task-undo');
  };

  v.dueLabel = function (deadline) {
    if (!deadline) return null;
    const d = SB.daysBetween(app.today(), deadline);
    if (d < 0) return 'waiting since ' + fmtShort(deadline);
    if (d === 0) return 'today';
    if (d === 1) return 'tomorrow';
    return fmtShort(deadline);
  };

  v.taskRow = function (t, opts) {
    const o = opts || {};
    const cat = SB.CATS.find(x => x.id === SB.catOf(t));
    const due = v.dueLabel(t.deadline);
    return h('div', { class: 'task' + (t.done ? ' done' : '') + (o.startHere ? ' start-here' : '') },
      h('input', { type: 'checkbox', class: 'check', checked: !!t.done, 'aria-label': 'Done: ' + t.title, onchange: () => v.toggleTask(t) }),
      h('div', { class: 'grow' },
        h('button', { class: 't-title', style: { background: 'none', border: 'none', padding: 0, textAlign: 'left' }, onclick: () => v.taskSheet(t) }, o.startHere ? h('span', { class: 'tag-start', title: 'Start here' }, SB.ui.icon('star', 16)) : null, t.title),
        h('div', { class: 't-meta' },
          v.chip(cat.icon, SB.catLabel(t)),
          t.type && t.type !== 'light' ? v.chip(v.TYPE_ICON[t.type], v.TYPES[t.type]) : null,
          due ? v.chip('calendar', due, t.deadline <= app.today() ? 'hot' : '') : null)));
  };

  v.taskSheet = function (task, prefill) {
    const t = task || { title: '', cat: 'uni', sub: 'study', type: 'light', importance: 2, deadline: null, cost: 1, done: false, ...(prefill || {}) };
    SB.ui.sheet(task ? 'Edit task' : 'New task', (body, close) => {
      const curCat = SB.catOf(t), curSub = SB.subOf(t) || t.sub || 'study';
      const title = h('input', { type: 'text', value: t.title, placeholder: 'What needs doing?', 'aria-label': 'Task title', maxlength: 160 });
      const cat = h('select', { 'aria-label': 'Category' }, SB.CATS.map(c => h('option', { value: c.id, selected: c.id === curCat }, c.name)));
      const sub = h('select', { 'aria-label': 'University task type' }, SB.SUBS.map(s => h('option', { value: s.id, selected: s.id === curSub }, s.name)));
      const subField = SB.ui.field('What kind of uni task?', sub);
      const syncSub = () => { subField.style.display = cat.value === 'uni' ? '' : 'none'; };
      cat.addEventListener('change', syncSub); syncSub();
      const type = h('select', {}, Object.entries(v.TYPES).map(([k, l]) => h('option', { value: k, selected: k === t.type }, l)));
      const imp = h('select', {}, [[1, 'Low'], [2, 'Normal'], [3, 'High']].map(([k, l]) => h('option', { value: k, selected: k === t.importance }, l)));
      const due = h('input', { type: 'date', value: t.deadline || '' });
      const save = async () => {
        const text = title.value.trim();
        if (!text) { title.focus(); return; }
        const id = task ? task.id : SB.ui.newId('t');
        await app.put('tasks', id, { ...t, title: text, cat: cat.value, sub: cat.value === 'uni' ? sub.value : null, area: SB.catArea(cat.value, t.area), type: type.value, importance: Number(imp.value), deadline: due.value || null, cost: type.value === 'light' ? 1 : 2, createdAt: t.createdAt || Date.now() });
        if (!task) app.bolt.react('task-add');
        close();
      };
      body.append(SB.ui.field('Task', title), SB.ui.field('Category', cat), subField, SB.ui.field('What kind of energy?', type), SB.ui.field('Importance', imp), SB.ui.field('Due date (optional)', due),
        h('div', { class: 'row' }, h('button', { class: 'btn pink grow', onclick: save }, 'Save'),
          task ? h('button', { class: 'btn plain', onclick: async () => { await app.remove('tasks', task.id); close(); } }, 'Delete') : null));
    });
  };

  v.habitDates = habitId => { const l = app.S.habitLogs.find(x => x.id === habitId); return (l && l.dates) || []; };
  v.toggleHabit = function (habit, date) {
    const d = date || app.today();
    const set = new Set(v.habitDates(habit.id));
    if (set.has(d)) set.delete(d); else set.add(d);
    const added = set.has(d);
    const out = app.put('habitLogs', habit.id, { dates: [...set].sort().slice(-400) });
    if (d === app.today()) app.bolt.react(added ? 'habit-done' : 'habit-undo');
    return out;
  };

  v.openTasks = () => app.S.tasks.filter(t => !t.done);
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, fmtShort, icon } = SB.ui;
  const app = SB.app;
  const v = SB.v;

  function goalSheet(goal, areaId) {
    const t = goal || { title: '', why: '', area: areaId || 'education', milestones: [] };
    SB.ui.sheet(goal ? 'Edit goal' : 'New goal', (body, close) => {
      const title = h('input', { type: 'text', value: t.title, placeholder: 'What do you want?', maxlength: 160, 'aria-label': 'Goal' });
      const why = h('textarea', { placeholder: 'Why does it matter to you?', style: { minHeight: '80px' } }); why.value = t.why || '';
      const area = h('select', {}, v.areas.map(a => h('option', { value: a.id, selected: a.id === t.area }, a.name)));
      body.append(SB.ui.field('Goal', title), SB.ui.field('Life area', area), SB.ui.field('Why it matters', why),
        h('div', { class: 'row' },
          h('button', { class: 'btn pink grow', onclick: async () => {
            if (!title.value.trim()) { title.focus(); return; }
            await app.put('goals', goal ? goal.id : SB.ui.newId('g'), { ...t, title: title.value.trim(), why: why.value.trim(), area: area.value });
            close();
          } }, 'Save'),
          goal ? h('button', { class: 'btn plain', onclick: async () => { await app.remove('goals', goal.id); close(); } }, 'Delete') : null));
    });
  }
  v.goalSheet = goalSheet;

  function milestoneSheet(goal) {
    SB.ui.sheet('Add a milestone', (body, close) => {
      const title = h('input', { type: 'text', placeholder: 'A smaller step toward this goal', maxlength: 160, 'aria-label': 'Milestone' });
      const date = h('input', { type: 'date' });
      body.append(SB.ui.field('Milestone', title), SB.ui.field('Target date (optional)', date),
        h('button', { class: 'btn pink', onclick: async () => {
          if (!title.value.trim()) { title.focus(); return; }
          await app.put('goals', goal.id, { ...goal, milestones: [...(goal.milestones || []), { title: title.value.trim(), date: date.value || null, done: false }] });
          close();
        } }, 'Add'));
    });
  }

  const progressOf = goal => {
    const ms = goal.milestones || [];
    return ms.length ? (ms.filter(m => m.done).length / ms.length) * 100 : 0;
  };
  v.areaProgress = areaId => {
    const gs = app.S.goals.filter(x => x.area === areaId);
    const all = gs.flatMap(x => x.milestones || []);
    return all.length ? Math.round((all.filter(m => m.done).length / all.length) * 100) : 0;
  };

  SB.views.goals = function () {
    const S = app.S;
    const root = h('div', { class: 'view' });
    root.append(app.top('Goals', { actions: h('button', { class: 'btn small', onclick: () => goalSheet(null) }, icon('plus', 16), 'Goal') }));

    const all = S.goals.flatMap(x => x.milestones || []);
    if (S.events.length || all.length) {
      const pct = all.length ? Math.round((all.filter(m => m.done).length / all.length) * 100) : 0;
      root.append(h('div', { class: 'card row', style: { gap: '16px' } }, SB.ui.ring(pct, 76, 'var(--accent)', pct + '%'),
        h('div', { class: 'grow' }, h('h3', { style: { margin: 0 } }, 'My 2027 so far'), h('div', { class: 'sub', style: { marginTop: '4px' } }, `${all.filter(m => m.done).length} of ${all.length} milestones done across ${S.goals.length} goals`))));
    }
    if (!S.goals.length) root.append(SB.ui.empty('target', 'No goals yet. Add your first one, or reload your 2027 answers from More > Settings.'));

    v.areas.forEach(a => {
      const gs = S.goals.filter(x => x.area === a.id);
      if (!gs.length) return;
      const card = h('div', { class: 'card' },
        h('div', { class: 'area-head' }, v.areaBadge(a, 40), h('h2', { class: 'grow', style: { margin: 0 } }, a.name), h('button', { class: 'link', onclick: () => app.go('area', { id: a.id }) }, 'Vision board'), h('button', { class: 'icon-btn', 'aria-label': 'Add a goal in ' + a.name, onclick: () => goalSheet(null, a.id) }, icon('plus', 18))));
      gs.forEach(goal => {
        const ms = goal.milestones || [];
        const openTasks = S.tasks.filter(t => t.goal === goal.id && !t.done).length;
        const block = h('div', { style: { marginBottom: '14px' } },
          h('div', { class: 'row between' }, h('h3', { class: 'grow' }, goal.title), h('button', { class: 'icon-btn', 'aria-label': 'Edit goal', onclick: () => goalSheet(goal) }, icon('pencil', 18))),
          goal.why ? h('div', { class: 'sub' }, goal.why) : null,
          SB.ui.progress(progressOf(goal), a.color));
        ms.forEach((m, i) => block.append(h('div', { class: 'task' + (m.done ? ' done' : '') },
          h('input', { type: 'checkbox', class: 'check', checked: !!m.done, 'aria-label': 'Milestone: ' + m.title, onchange: () => {
            const next = ms.map((x, j) => (j === i ? { ...x, done: !x.done } : x));
            app.put('goals', goal.id, { ...goal, milestones: next });
            if (next[i].done) app.bolt.react('milestone');
          } }),
          h('div', { class: 'grow' }, h('div', { class: 't-title' }, m.title), m.date ? h('div', { class: 't-meta' }, v.chip('calendar', fmtShort(m.date))) : null))));
        block.append(h('div', { class: 'row', style: { flexWrap: 'wrap', marginTop: '6px' } },
          h('button', { class: 'btn small plain', onclick: () => milestoneSheet(goal) }, icon('plus', 16), 'Milestone'),
          h('button', { class: 'btn small plain', onclick: () => v.taskSheet(null, { area: goal.area, goal: goal.id }) }, icon('plus', 16), 'Task' + (openTasks ? ` (${openTasks} open)` : '')),
          SB.extras && SB.extras.goalAI ? SB.extras.goalAI(goal) : null));
        card.append(block);
      });
      root.append(card);
    });
    return root;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;
  const v = SB.v;

  function habitSheet(habit, prefill) {
    const t = habit || { name: '', kind: 'build', area: 'health', ...(prefill || {}) };
    SB.ui.sheet(habit ? 'Edit habit' : 'New habit', (body, close) => {
      let kind = t.kind;
      const name = h('input', { type: 'text', value: t.name, maxlength: 80, placeholder: 'e.g. Read 20 minutes, or Skip outside food', 'aria-label': 'Habit' });
      const area = h('select', {}, v.areas.map(a => h('option', { value: a.id, selected: a.id === t.area }, a.name)));
      const seg = h('div', { class: 'seg' });
      const drawSeg = () => seg.replaceChildren(...[['build', 'Build it', 'leaf'], ['break', 'Break it', 'x']].map(([k, l, ic]) => h('button', { class: kind === k ? 'on' : '', onclick: () => { kind = k; drawSeg(); } }, icon(ic, 16), l)));
      drawSeg();
      body.append(SB.ui.field('Habit', name), SB.ui.field('Build or break?', seg), SB.ui.field('Life area', area),
        h('div', { class: 'row' },
          h('button', { class: 'btn pink grow', onclick: async () => {
            if (!name.value.trim()) { name.focus(); return; }
            await app.put('habits', habit ? habit.id : SB.ui.newId('h'), { ...t, name: name.value.trim(), kind, area: area.value });
            close();
          } }, 'Save'),
          habit ? h('button', { class: 'btn plain', onclick: async () => { await app.remove('habits', habit.id); await app.remove('habitLogs', habit.id); close(); } }, 'Delete') : null));
    });
  }

  function learnSheet(item) {
    const t = item || { title: '', why: '', minutesPerWeek: 60, log: {} };
    SB.ui.sheet(item ? 'Edit' : 'Something new to learn', (body, close) => {
      const title = h('input', { type: 'text', value: t.title, maxlength: 100, placeholder: 'e.g. Salsa basics, Python for robotics, a new language', 'aria-label': 'What to learn' });
      const why = h('input', { type: 'text', value: t.why || '', maxlength: 160, placeholder: 'Why this?' });
      const mins = h('input', { type: 'number', value: String(t.minutesPerWeek || 60), min: 5, max: 1000, step: 5 });
      body.append(SB.ui.field('What do you want to learn?', title), SB.ui.field('Why', why), SB.ui.field('Minutes per week', mins),
        h('div', { class: 'row' },
          h('button', { class: 'btn pink grow', onclick: async () => {
            if (!title.value.trim()) { title.focus(); return; }
            await app.put('learning', item ? item.id : SB.ui.newId('l'), { ...t, title: title.value.trim(), why: why.value.trim(), minutesPerWeek: Math.max(5, Number(mins.value) || 60) });
            close();
          } }, 'Save'),
          item ? h('button', { class: 'btn plain', onclick: async () => { await app.remove('learning', item.id); close(); } }, 'Delete') : null));
    });
  }

  SB.views.habits = function () {
    const S = app.S, today = app.today();
    const days = Array.from({ length: 7 }, (_, i) => SB.addDays(today, i - 6));
    const root = h('div', { class: 'view' });
    root.append(app.top('Habits', { actions: h('button', { class: 'btn small', onclick: () => habitSheet(null) }, icon('plus', 16), 'Habit') }));
    root.append(h('p', { class: 'sub' }, 'Missed a day? That is a reset, not a failure. Just tick today.'));

    [['build', 'Building', 'leaf'], ['break', 'Breaking', 'x']].forEach(([kind, label, lic]) => {
      const list = S.habits.filter(x => x.kind === kind);
      const card = h('div', { class: 'card' }, h('div', { class: 'row' }, icon(lic, 20), h('h2', { style: { margin: 0 } }, label)));
      if (!list.length) card.append(h('div', { class: 'sub' }, kind === 'build' ? 'Nothing here yet. What do you want to do more of?' : 'Nothing here yet. What do you want to do less of?'));
      list.forEach(hb => {
        const dates = v.habitDates(hb.id);
        const streak = SB.habitStreak(dates, today);
        card.append(h('div', { class: 'task' },
          h('input', { type: 'checkbox', class: 'check', checked: dates.includes(today), 'aria-label': hb.name + ' today', onchange: () => v.toggleHabit(hb) }),
          h('div', { class: 'grow' },
            h('div', { class: 't-title' }, hb.name),
            h('div', { class: 't-meta' }, streak ? v.chip('flame', streak + (streak === 1 ? ' day' : ' days'), 'hot') : v.chip(SB.habitIcon(hb), 'start today')),
            h('div', { class: 'dots', style: { marginTop: '6px' }, 'aria-label': 'Last 7 days' }, days.map(d => h('div', { class: 'dot' + (dates.includes(d) ? ' on' : '') + (d === today ? ' today' : ''), title: SB.ui.fmtDay(d) })))),
          h('button', { class: 'icon-btn', 'aria-label': 'Edit habit', onclick: () => habitSheet(hb) }, icon('pencil', 18))));
      });
      root.append(card);
    });

    const learn = h('div', { class: 'card tint-blue' }, h('div', { class: 'row between' }, h('h2', {}, 'Something new to learn'), h('button', { class: 'icon-btn', 'aria-label': 'Add something to learn', onclick: () => learnSheet(null) }, icon('plus', 18))));
    if (!S.learning.length) learn.append(h('div', { class: 'sub' }, 'Pick one new thing. Tiny weekly minutes beat big plans.'));
    S.learning.forEach(item => {
      const log = item.log || {};
      const mins = days.reduce((n, d) => n + (Number(log[d]) || 0), 0);
      const add = m => app.put('learning', item.id, { ...item, log: { ...log, [today]: (Number(log[today]) || 0) + m } });
      learn.append(h('div', { style: { marginBottom: '12px' } },
        h('div', { class: 'row between' }, h('b', {}, item.title), h('button', { class: 'icon-btn', 'aria-label': 'Edit', onclick: () => learnSheet(item) }, icon('pencil', 18))),
        item.why ? h('div', { class: 'sub' }, item.why) : null,
        SB.ui.progress(Math.min(100, (mins / (item.minutesPerWeek || 60)) * 100), 'var(--accent)'),
        h('div', { class: 'row between', style: { marginTop: '6px' } }, h('span', { class: 'sub' }, `${mins} of ${item.minutesPerWeek} min this week`),
          h('div', { class: 'row' }, h('button', { class: 'btn small plain', onclick: () => add(15) }, '+15'), h('button', { class: 'btn small plain', onclick: () => add(30) }, '+30')))));
    });
    root.append(learn);
    return root;
  };
  v.habitSheet = habitSheet;
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon, fmtShort } = SB.ui;
  const app = SB.app;
  const v = SB.v;

  const DATA_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  const FILE_RE = /^img\/[a-z0-9-]+\.jpg$/;

  // A picture's source: her own upload wins over the bundled starter. Anything else is ignored.
  const imgOf = p => (p.data && DATA_RE.test(p.data) ? p.data : p.img && FILE_RE.test(p.img) ? p.img : null);
  v.imgOf = imgOf;
  const isStarter = p => p.kind === 'photo' && !!p.img && !p.data;
  v.isStarter = isStarter;
  const goalOf = id => app.S.goals.find(x => x.id === id);
  const goalPct = goal => { const ms = (goal && goal.milestones) || []; return ms.length ? Math.round((ms.filter(m => m.done).length / ms.length) * 100) : 0; };
  const nextStep = goal => ((goal && goal.milestones) || []).filter(m => !m.done).sort((a, b) => String(a.date || '9').localeCompare(String(b.date || '9')))[0];
  const shade = c => `linear-gradient(155deg, ${c}, color-mix(in srgb, ${c} 45%, #0B1030))`;
  const strip = p => { const o = { ...p }; delete o.id; return o; };

  function allPins() {
    const pins = app.S.pins.map(p => ({ ...p }));
    // Pictures she added on the first board still show up.
    app.S.settings.filter(s => s.id.startsWith('img-') && s.data).forEach(s => {
      const area = s.id.slice(4);
      pins.push({ id: 'legacy-' + area, kind: 'photo', area, data: s.data, ratio: 1, title: '', caption: '', legacy: true, order: -1 });
    });
    return pins.sort((a, b) => (a.order || 0) - (b.order || 0));
  }
  v.allPins = allPins;

  function pinEl(p) {
    const a = v.area(p.area);
    const open = () => openPin(p);
    if (p.kind === 'photo') {
      const src = imgOf(p);
      if (src) return h('button', { class: 'pin photo' + (!p.title && !p.caption ? ' bare' : ''), style: { backgroundImage: `url("${src}")`, aspectRatio: String(p.ratio || 1) }, 'aria-label': p.title || a.name + ' picture', onclick: open },
        h('span', { class: 'pin-tag' }, icon(a.icon, 15)),
        p.title || p.caption ? h('span', { class: 'pin-cap' }, p.title, p.caption ? h('small', {}, p.caption) : null) : null);
    }
    if (p.kind === 'quote') {
      return h('button', { class: 'pin quote', style: { background: shade(a.color) }, onclick: open }, h('q', {}, (p.text || p.title || '').replace(/^December 2027:\s*/i, '')), h('span', { class: 'who' }, icon(a.icon, 15), a.name));
    }
    if (p.kind === 'stat') {
      return h('button', { class: 'pin stat', style: { background: shade(a.color) }, onclick: open }, icon(a.icon, 20), h('b', {}, p.big || ''), h('span', {}, p.sub || ''));
    }
    if (p.kind === 'goal') {
      const goal = goalOf(p.goal); if (!goal) return null;
      const pct = goalPct(goal), nx = nextStep(goal);
      return h('button', { class: 'pin goalpin', onclick: open },
        h('div', { class: 'row' }, SB.ui.ring(pct, 48, a.color, pct + '%'), v.areaBadge(a, 32)),
        h('div', { class: 't' }, goal.title), h('div', { class: 'n' }, nx ? `Next: ${nx.title}` : 'All milestones done'));
    }
    if (p.kind === 'countdown') {
      const ev = app.S.events.find(e => e.id === p.event); if (!ev) return null;
      const d = SB.daysBetween(app.today(), ev.date);
      return h('button', { class: 'pin stat', style: { background: shade(a.color) }, onclick: open },
        icon('calendar', 20), h('b', {}, d >= 0 ? String(d) : 'Done'), h('span', {}, d >= 0 ? `${d === 1 ? 'day' : 'days'} to ${p.title || ev.title}` : p.title || ev.title));
    }
    return null;
  }
  v.pinEl = pinEl;

  // ---------- viewer ----------
  function openPin(p) {
    const a = v.area(p.area);
    SB.ui.sheet(p.title || a.name, (body, close) => {
      const src = p.kind === 'photo' ? imgOf(p) : null;
      if (src) body.append(h('div', { class: 'viewer-img', style: { backgroundImage: `url("${src}")`, aspectRatio: String(Math.max(.75, Math.min(1.5, p.ratio || 1))) } }));
      if (p.kind === 'quote') body.append(h('div', { class: 'pin quote', style: { background: shade(a.color), marginBottom: '12px', cursor: 'default' } }, h('q', {}, (p.text || '').replace(/^December 2027:\s*/i, '')), h('span', { class: 'who' }, icon(a.icon, 15), a.name)));
      if (p.kind === 'stat') body.append(h('div', { class: 'pin stat', style: { background: shade(a.color), marginBottom: '12px', cursor: 'default' } }, icon(a.icon, 20), h('b', {}, p.big), h('span', {}, p.sub)));
      if (p.caption) body.append(h('p', {}, p.caption));
      body.append(h('div', { class: 'row', style: { margin: '6px 0 10px' } }, v.areaBadge(a, 30), h('span', { class: 'sub' }, a.name)));

      const goal = goalOf(p.goal);
      if (goal) {
        const nx = nextStep(goal);
        body.append(h('div', { class: 'card', style: { boxShadow: 'none' } },
          h('div', { class: 'row between' }, h('h3', { style: { margin: 0 } }, goal.title), h('b', {}, goalPct(goal) + '%')),
          SB.ui.progress(goalPct(goal), a.color),
          nx ? h('div', { class: 'sub', style: { marginTop: '8px' } }, 'Next step: ' + nx.title + (nx.date ? ' (' + fmtShort(nx.date) + ')' : '')) : null,
          h('button', { class: 'btn small', style: { marginTop: '10px' }, onclick: () => { close(); app.go('goals'); } }, icon('target', 16), 'Open this goal')));
      }
      const b = p.bucket ? app.S.bucket.find(x => x.id === p.bucket) : null;
      if (b) body.append(h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } }, v.chip('globe', 'Life bucket'), b.targetMonth ? v.chip('calendar', b.targetMonth) : null, b.cost != null ? v.chip('wallet', b.cost.toLocaleString() + ' AED') : null));

      const actions = h('div', { class: 'viewer-actions' });
      if (!p.legacy) {
        if (p.kind === 'photo') actions.append(h('button', { class: 'btn small', onclick: () => pickPhotos(rs => replacePhoto(p, rs[0], close), false) }, icon('camera', 16), 'Replace photo'));
        actions.append(h('button', { class: 'btn small plain', onclick: () => { close(); setTimeout(() => pinForm(p), 80); } }, icon('pencil', 16), 'Edit'));
        actions.append(h('button', { class: 'btn small plain', onclick: async () => { await app.remove('pins', p.id); close(); } }, icon('trash', 16), 'Remove'));
      } else {
        actions.append(h('button', { class: 'btn small plain', onclick: async () => { await app.remove('settings', p.id.replace('legacy-', 'img-')); close(); } }, icon('trash', 16), 'Remove'));
      }
      body.append(actions);
    });
  }
  v.openPin = openPin;

  // ---------- adding pictures ----------
  function pickPhotos(cb, multiple) {
    const input = h('input', { type: 'file', accept: 'image/*', multiple: !!multiple, style: { display: 'none' } });
    input.addEventListener('change', async () => {
      const fs = [...(input.files || [])]; input.remove();
      if (!fs.length) return;
      const out = [];
      for (const f of fs) { try { out.push(await SB.ui.shrinkImageEx(f, 720, 0.78)); } catch (e) { /* skip files that are not pictures */ } }
      if (!out.length) { SB.ui.toast('Those files are not pictures I can read.'); return; }
      cb(out);
    });
    document.body.appendChild(input); input.click();
  }
  async function replacePhoto(p, r, close) { await app.put('pins', p.id, { ...strip(p), data: r.data, ratio: r.ratio }); SB.ui.toast('Photo replaced.'); close(); }

  async function uploadFiles(files, areaId) {
    const imgs = [...files].filter(f => /^image\//.test(f.type));
    if (!imgs.length) { SB.ui.toast('Those files are not pictures.'); return; }
    const base = Date.now();
    let ok = 0;
    for (let i = 0; i < imgs.length; i++) {
      try {
        const r = await SB.ui.shrinkImageEx(imgs[i], 720, 0.78);
        await app.put('pins', SB.ui.newId('p'), { kind: 'photo', area: areaId, data: r.data, ratio: r.ratio, title: '', caption: '', goal: '', order: -base + i });
        ok++;
      } catch (e) { /* skip */ }
    }
    SB.ui.toast(ok ? `Added ${ok} ${ok === 1 ? 'picture' : 'pictures'} to ${v.area(areaId).name}.` : "Couldn't read those pictures.");
    if (ok) app.bolt.react('pictures');
  }
  v.uploadFiles = uploadFiles;

  // Pick as many pictures as you like for one area. With no area given, ask first.
  function addPictures(areaId) {
    if (!areaId) {
      SB.ui.sheet('Add pictures to which area?', (body, close) => body.append(h('div', { class: 'grid2' },
        v.areas.map(a => h('button', { class: 'menu-item', onclick: () => { close(); setTimeout(() => addPictures(a.id), 60); } }, h('span', { class: 'big' }, icon(a.icon, 22)), a.name)))));
      return;
    }
    const input = h('input', { type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' } });
    input.addEventListener('change', () => { const fs = [...(input.files || [])]; input.remove(); if (fs.length) uploadFiles(fs, areaId); });
    document.body.appendChild(input); input.click();
  }
  v.addPictures = addPictures;

  // Starter pictures are the generated scenes. Her own pictures, notes and goals are never touched.
  function clearStarters() {
    const starters = app.S.pins.filter(isStarter);
    SB.ui.sheet('Clear the starter pictures?', (body, close) => {
      body.append(h('p', {}, `This removes the ${starters.length} generated scenes I put on your board. Your own pictures, notes, goals and countdowns stay exactly as they are.`),
        h('div', { class: 'row', style: { marginTop: '10px' } },
          h('button', { class: 'btn pink grow', onclick: async () => {
            await app.saveCfg({ startersCleared: true });
            for (const p of starters) await app.remove('pins', p.id);
            SB.ui.toast('Starter pictures cleared. It is all yours now.'); close();
          } }, 'Clear them'),
          h('button', { class: 'btn plain', onclick: close }, 'Keep')));
    });
  }
  v.clearStarters = clearStarters;
  v.starterCount = () => app.S.pins.filter(isStarter).length;

  // ---------- add / edit a pin ----------
  function pinForm(existing, areaId) {
    const t = existing || { kind: 'quote', area: areaId || 'education', title: '', caption: '', text: '', goal: '' };
    SB.ui.sheet(existing ? 'Edit' : 'Add a note', (body, close) => {
      const isPhoto = t.kind === 'photo';
      const title = h('input', { type: 'text', value: t.title || '', maxlength: 70, placeholder: 'A few words over the picture (optional)', 'aria-label': 'Title' });
      const caption = h('input', { type: 'text', value: t.caption || '', maxlength: 110, placeholder: 'A smaller line under it (optional)', 'aria-label': 'Caption' });
      const text = h('textarea', { placeholder: 'A sentence to read every day', 'aria-label': 'Note', style: { minHeight: '90px' } }); text.value = t.text || '';
      const area = h('select', { 'aria-label': 'Life area' }, v.areas.map(a => h('option', { value: a.id, selected: a.id === t.area }, a.name)));
      const goal = h('select', { 'aria-label': 'Linked goal' }, h('option', { value: '' }, 'No linked goal'), app.S.goals.map(x => h('option', { value: x.id, selected: x.id === t.goal }, x.title.slice(0, 60))));
      body.append(isPhoto ? SB.ui.field('Title', title) : null, isPhoto ? SB.ui.field('Caption', caption) : SB.ui.field('Your words', text), SB.ui.field('Life area', area), SB.ui.field('Linked goal', goal),
        h('button', { class: 'btn pink', style: { width: '100%' }, onclick: async () => {
          const base = { ...(existing ? strip(t) : {}), kind: t.kind, area: area.value, goal: goal.value || '', title: title.value.trim(), caption: caption.value.trim(), text: text.value.trim() };
          if (t.kind === 'quote' && !base.text) { text.focus(); return; }
          if (!existing) base.order = Math.min(0, ...app.S.pins.map(x => x.order || 0)) - 1;
          await app.put('pins', existing ? existing.id : SB.ui.newId('p'), base);
          close(); if (!existing) SB.ui.toast('Added to your board.');
        } }, existing ? 'Save' : 'Add it'));
    });
  }
  v.addNote = areaId => pinForm(null, areaId);

  function editText(title, current, onSave, multiline) {
    SB.ui.sheet(title, (body, close) => {
      const el = multiline ? h('textarea', { 'aria-label': title }) : h('input', { type: 'text', 'aria-label': title });
      el.value = current || '';
      body.append(el, h('button', { class: 'btn pink', style: { marginTop: '10px', width: '100%' }, onclick: async () => { await onSave(el.value.trim()); close(); } }, 'Save'));
    });
  }
  v.editText = editText;

  // ---------- her own sections ----------
  const SEC_ICONS = ['star', 'heart', 'home', 'plane', 'camera', 'book', 'trophy', 'flame', 'sparkles', 'sun', 'moon', 'mountain', 'couch', 'shirt', 'flag', 'bolt', 'utensils', 'dumbbell', 'leaf', 'globe'];
  const SEC_COLORS = [['#E5484D', 'Red'], ['#F76B15', 'Orange'], ['#D99A0B', 'Gold'], ['#2FA56B', 'Green'], ['#0FA37F', 'Teal'], ['#2B95C9', 'Sky'], ['#3E63DD', 'Blue'], ['#8E4EC6', 'Violet'], ['#D6409F', 'Pink'], ['#6B7A90', 'Slate']];

  function sectionSheet(existing) {
    const t = existing || { name: '', icon: 'star', color: SEC_COLORS[6][0], tagline: '' };
    SB.ui.sheet(existing ? 'Edit section' : 'New vision board section', (body, close) => {
      let ic = t.icon, co = t.color;
      const name = h('input', { type: 'text', value: t.name, maxlength: 40, placeholder: 'Home, Travel, Creativity…', 'aria-label': 'Section name' });
      const tag = h('textarea', { maxlength: 200, placeholder: 'Optional. A sentence from December 2027 about this part of life.', 'aria-label': 'December 2027 sentence', style: { minHeight: '72px' } }); tag.value = t.tagline || '';
      const mk = (list, get, set, label, render) => {
        const wrap = h('div', { class: 'pick-grid', role: 'group', 'aria-label': label });
        const paint = () => [...wrap.children].forEach((b, i) => { const on = get() === list[i].key; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        list.forEach(it => wrap.append(h('button', { type: 'button', class: 'pick', 'aria-label': label + ': ' + it.label, onclick: () => { set(it.key); paint(); preview(); } }, render(it))));
        paint(); return { wrap, paint };
      };
      const prev = h('div', { class: 'row', style: { margin: '2px 0 6px' } });
      const preview = () => { const a = { name: name.value.trim() || 'Your section', icon: ic, color: co }; prev.replaceChildren(v.areaBadge(a, 38), h('b', {}, a.name)); };
      const icons = mk(SEC_ICONS.map(k => ({ key: k, label: k })), () => ic, k => { ic = k; }, 'Icon', it => icon(it.key, 20));
      const cols = mk(SEC_COLORS.map(([k, l]) => ({ key: k, label: l })), () => co, k => { co = k; }, 'Colour', it => h('span', { class: 'sw', style: { background: it.key } }));
      name.addEventListener('input', preview); preview();
      body.append(prev, SB.ui.field('Name', name), SB.ui.field('Icon', icons.wrap), SB.ui.field('Colour', cols.wrap), SB.ui.field('Your December 2027 sentence', tag),
        h('div', { class: 'row', style: { marginTop: '12px', flexWrap: 'wrap' } },
          h('button', { class: 'btn pink grow', onclick: async () => {
            const nm = name.value.trim();
            if (!nm) { SB.ui.toast('Give the section a name first.'); name.focus(); return; }
            const id = existing ? existing.id : SB.ui.newId('a');
            await app.put('areas', id, { name: nm, icon: ic, color: co, tagline: tag.value.trim(), createdAt: (app.S.areas.find(x => x.id === id) || {}).createdAt || Date.now() });
            close(); SB.ui.toast(existing ? 'Section saved.' : `${nm} added to your vision board.`);
            if (!existing) setTimeout(() => app.go('area', { id }), 150);
          } }, existing ? 'Save section' : 'Create section'),
          existing ? h('button', { class: 'btn plain', onclick: () => { close(); setTimeout(() => deleteSection(existing), 80); } }, icon('trash', 16), 'Delete') : null));
    });
  }
  v.sectionSheet = sectionSheet;

  // Deleting a section never deletes her pictures or goals: they move to Personal.
  function deleteSection(a) {
    const rows = col => app.S[col].filter(x => x.area === a.id);
    const n = rows('pins').length + rows('goals').length;
    SB.ui.sheet(`Delete ${a.name}?`, (body, close) => body.append(
      h('p', {}, n ? `Its ${n} ${n === 1 ? 'picture or goal' : 'pictures and goals'} will move to Personal, so nothing is lost.` : 'It has nothing in it yet.'),
      h('div', { class: 'row', style: { marginTop: '10px' } },
        h('button', { class: 'btn pink grow', onclick: async () => {
          for (const col of ['pins', 'goals', 'habits', 'tasks']) for (const x of rows(col)) await app.put(col, x.id, { ...strip(x), area: 'personal' });
          await app.remove('areas', a.id);
          close(); SB.ui.toast(`${a.name} deleted.`); app.go('home');
        } }, 'Delete section'),
        h('button', { class: 'btn plain', onclick: close }, 'Keep'))));
  }

  // Adds the ready-made pictures, quote and goal for one built-in section, only what is missing. Used when a section is empty.
  async function addStarters(areaId) {
    const sd = SB.SEED, has = (col, id) => app.S[col].some(x => x.id === id);
    const pins = sd.pins.filter(p => p.area === areaId && !has('pins', p.id));
    const goals = sd.goals.filter(x => x.area === areaId && !has('goals', x.id));
    for (const x of goals) await app.put('goals', x.id, { ...x, milestones: x.milestones.map(m => ({ ...m, done: false })) });
    for (const [i, p] of pins.entries()) await app.put('pins', p.id, { ...strip(p), order: p.order || i });
    SB.ui.toast(pins.length || goals.length ? 'Starter pictures and a first goal added.' : 'Nothing new to add.');
  }
  v.addStarters = addStarters;

  // ---------- one area's own vision board ----------
  const tagline = id => {
    const cfg = app.cfg(), own = v.areas.find(a => a.id === id);
    return ((cfg.postcards && cfg.postcards[id]) || SB.SEED.postcards[id] || (own && own.tagline) || '').replace(/^December 2027:\s*/i, '');
  };
  v.tagline = tagline;

  SB.views.area = function () {
    const id = (app.params && app.params.id) || v.areas[0].id;
    const a = v.area(id);
    const idx = Math.max(0, v.areas.findIndex(x => x.id === id));
    const root = h('div', { class: 'view' });
    root.append(app.top('Vision board', { back: 'home' }));

    const pins = allPins().filter(p => p.area === id);
    const photos = pins.filter(p => p.kind === 'photo' && imgOf(p));
    const goals = app.S.goals.filter(x => x.area === id);
    const ms = goals.flatMap(x => x.milestones || []);
    const pct = ms.length ? Math.round((ms.filter(m => m.done).length / ms.length) * 100) : 0;
    const cover = photos[0] ? imgOf(photos[0]) : null;

    root.append(h('section', { class: 'area-hero', style: cover ? { backgroundImage: `url("${cover}")` } : { background: shade(a.color) } },
      h('div', { class: 'stats' }, v.chip('images', `${photos.length} ${photos.length === 1 ? 'picture' : 'pictures'}`), v.chip('target', `${goals.length} ${goals.length === 1 ? 'goal' : 'goals'}`), v.chip('check', `${pct}% of milestones`)),
      h('h1', {}, a.name), h('p', {}, tagline(id))));

    root.append(h('div', { class: 'board-bar' },
      h('button', { class: 'btn pink', onclick: () => addPictures(id) }, icon('images', 18), 'Add pictures'),
      h('button', { class: 'btn', onclick: () => v.addNote(id) }, icon('quote', 18), 'Add a note'),
      a.custom ? h('button', { class: 'btn plain', onclick: () => sectionSheet(app.S.areas.find(x => x.id === a.id)) }, icon('pencil', 16), 'Edit section') : null,
      h('span', { class: 'sub' }, 'Pick as many as you like, or drop them onto the board.')));

    const els = pins.map(pinEl).filter(Boolean);
    const board = h('div', { class: 'board' },
      h('button', { class: 'pin add-tile', onclick: () => addPictures(id) }, icon('plus', 26), 'Add your pictures'), els);
    board.addEventListener('dragover', e => { e.preventDefault(); board.classList.add('dropping'); });
    board.addEventListener('dragleave', () => board.classList.remove('dropping'));
    board.addEventListener('drop', e => { e.preventDefault(); board.classList.remove('dropping'); if (e.dataTransfer && e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files, id); });
    root.append(board);

    if (!a.custom && !pins.length && !goals.length && SB.SEED.pins.some(p => p.area === id)) root.append(h('div', { class: 'card tint-blue' }, h('h3', {}, `Start ${a.name} with a few pictures`),
      h('p', { class: 'sub' }, 'Adds four generated placeholder scenes, a December 2027 note and a first goal. Change or clear any of it.'),
      h('button', { class: 'btn small', onclick: () => addStarters(id) }, icon('sparkles', 16), 'Add starters')));

    if (goals.length) {
      const c = h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, 'Goals here'), h('button', { class: 'link', onclick: () => app.go('goals') }, 'All goals')));
      goals.forEach(goal => {
        const nx = nextStep(goal);
        c.append(h('div', { style: { margin: '10px 0 14px' } }, h('div', { class: 'row between' }, h('h3', {}, goal.title), h('b', {}, goalPct(goal) + '%')), SB.ui.progress(goalPct(goal), a.color),
          nx ? h('div', { class: 'sub', style: { marginTop: '6px' } }, 'Next: ' + nx.title + (nx.date ? ' (' + fmtShort(nx.date) + ')' : '')) : null));
      });
      root.append(c);
    }

    const n = v.starterCount();
    if (n) root.append(h('div', { class: 'card tint-blue' }, h('h3', {}, 'About the starter pictures'),
      h('p', { class: 'sub' }, 'The scenes on this board are generated placeholders, not photos. Add your own pictures here and clear the placeholders whenever you are ready.'),
      h('button', { class: 'btn small plain', onclick: clearStarters }, icon('reset', 16), 'Clear starter pictures')));

    const prev = v.areas[(idx + v.areas.length - 1) % v.areas.length], next = v.areas[(idx + 1) % v.areas.length];
    root.append(h('div', { class: 'row between' },
      h('button', { class: 'btn small plain', onclick: () => app.go('area', { id: prev.id }) }, icon('arrow-left', 16), prev.name.split(' ')[0]),
      h('button', { class: 'btn small plain', onclick: () => app.go('area', { id: next.id }) }, next.name.split(' ')[0], icon('chevron-right', 16))));
    return root;
  };

  // ---------- life bucket ----------
  function bucketSheet(item) {
    const t = item || { title: '', cost: null, targetMonth: '', done: false };
    SB.ui.sheet(item ? 'Edit bucket item' : 'Add to my life bucket', (body, close) => {
      const title = h('input', { type: 'text', value: t.title, maxlength: 120, placeholder: 'Skydive, scuba, Japan in spring…', 'aria-label': 'Bucket item' });
      const cost = h('input', { type: 'number', value: t.cost == null ? '' : String(t.cost), min: 0, step: 50, placeholder: 'AED (optional)' });
      const month = h('input', { type: 'month', value: t.targetMonth || '' });
      body.append(SB.ui.field('What', title), SB.ui.field('Estimated cost (AED)', cost), SB.ui.field('Target month', month),
        h('div', { class: 'row' },
          h('button', { class: 'btn pink grow', onclick: async () => {
            if (!title.value.trim()) { title.focus(); return; }
            await app.put('bucket', item ? item.id : SB.ui.newId('b'), { ...t, title: title.value.trim(), cost: cost.value === '' ? null : Math.max(0, Number(cost.value) || 0), targetMonth: month.value || '' });
            close();
          } }, 'Save'),
          item ? h('button', { class: 'btn plain', onclick: async () => { await app.remove('bucket', item.id); close(); } }, 'Delete') : null));
    });
  }

  SB.views.bucket = function () {
    const S = app.S, cfg = app.cfg();
    const root = h('div', { class: 'view' });
    root.append(app.top('Life bucket', { back: 'more', plain: true, actions: h('button', { class: 'btn small', onclick: () => bucketSheet(null) }, icon('plus', 16), 'Dream') }));

    const open = S.bucket.filter(b => !b.done);
    const need = open.reduce((n, b) => n + (Number(b.cost) || 0), 0);
    const saved = Number(cfg.bucketSaved) || 0;
    root.append(h('div', { class: 'card tint-green' }, h('div', { class: 'row' }, icon('wallet', 20), h('h3', { style: { margin: 0 } }, 'Adventure fund')),
      h('div', { style: { height: '10px' } }),
      SB.ui.progress(need ? Math.min(100, (saved / need) * 100) : 0, 'var(--good)'),
      h('div', { class: 'row between', style: { marginTop: '8px' } }, h('span', {}, `${saved.toLocaleString()} AED saved`), h('span', { class: 'sub' }, need ? `of ${need.toLocaleString()} AED priced` : 'add costs to track it')),
      h('button', { class: 'btn small', style: { marginTop: '10px' }, onclick: () => editText('Saved so far (AED)', String(saved), val => app.saveCfg({ bucketSaved: Math.max(0, Number(val) || 0) })) }, 'Update saved amount')));

    const sorted = [...S.bucket].sort((a, b) => (a.done - b.done) || String(a.targetMonth || '9999').localeCompare(String(b.targetMonth || '9999')));
    const card = h('div', { class: 'card' });
    if (!sorted.length) card.append(SB.ui.empty('plane', 'Your bucket list is empty. What do you want to experience?'));
    sorted.forEach(b => card.append(h('div', { class: 'task' + (b.done ? ' done' : '') },
      h('input', { type: 'checkbox', class: 'check', checked: !!b.done, 'aria-label': 'Done: ' + b.title, onchange: () => { app.put('bucket', b.id, { ...b, done: !b.done }); if (!b.done) SB.ui.toast('Ticked off. Absolute legend.'); } }),
      h('div', { class: 'grow' }, h('div', { class: 't-title' }, b.title),
        h('div', { class: 't-meta' }, b.cost != null ? v.chip('wallet', b.cost.toLocaleString() + ' AED') : null, b.targetMonth ? v.chip('calendar', b.targetMonth) : null)),
      h('button', { class: 'icon-btn', 'aria-label': 'Edit ' + b.title, onclick: () => bucketSheet(b) }, icon('pencil', 18)))));
    root.append(card);
    return root;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;
  const v = SB.v;
  const reduce = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cache = null;

  // The pictures that go round the ring. Her own come first; the generated starters only fill in until she has plenty of her own.
  v.ringItems = function () {
    const pins = v.allPins().filter(p => p.kind === 'photo' && v.imgOf(p));
    const own = pins.filter(p => p.data), starters = pins.filter(v.isStarter);
    const pool = (own.length >= 18 ? own : own.concat(starters)).slice(0, 60);
    const items = [];
    v.areas.forEach(a => pool.filter(p => p.area === a.id).forEach(p => items.push({ id: p.id, area: a.id, src: v.imgOf(p), title: p.title || '', caption: p.caption || '' })));
    return items;
  };

  function make(items) {
    const n = items.length, step = 360 / n;
    let cw = 210, ch = 280, R = 900, sp = 130, rot = 0, raf = 0, dragging = false, lastInteract = 0, cb = null, lastFocus = -1;
    const cards = items.map((it, i) => h('div', { class: 'rcard', 'data-i': String(i), style: { backgroundImage: `url("${it.src}")` } },
      h('span', { class: 'rc-open' }, icon('chevron-right', 16)),
      h('div', { class: 'rc-text' }, h('div', { class: 'rc-area' }, v.area(it.area).name),
        it.title ? h('div', { class: 'rc-title' }, it.title) : null, it.caption ? h('div', { class: 'rc-sub' }, it.caption) : null)));
    const el = h('div', { class: 'ring3d', tabindex: 0, role: 'group', 'aria-roledescription': 'carousel', 'aria-label': 'Your vision, a ring of pictures. Swipe or use the arrow keys to turn it, Enter to open that board.' }, h('div', { class: 'spin' }, cards));

    const focusIdx = () => (((Math.round(-rot / step)) % n) + n) % n;
    function notify() { const f = focusIdx(); if (f !== lastFocus) { lastFocus = f; if (cb) cb.onFocus(items[f], f); } }
    function layout() {
      const W = el.clientWidth; if (!W) return false;
      const wide = W > 700;
      cw = Math.round(Math.min(wide ? 250 : 240, W * (wide ? .3 : .54)));
      ch = Math.round(cw * 1.34);
      sp = cw * (wide ? .8 : .62);
      R = Math.max(cw * 2.2, sp / Math.sin(step * Math.PI / 180));
      el.style.setProperty('--cw', cw + 'px'); el.style.setProperty('--ch', ch + 'px'); el.style.setProperty('--rh', Math.round(ch * 1.16) + 'px');
      return true;
    }
    function place() {
      if (!el.clientWidth) return;
      for (let i = 0; i < n; i++) {
        const a = ((((i * step + rot) % 360) + 540) % 360) - 180, abs = Math.abs(a), c = cards[i];
        if (abs > 82) { if (c.style.display !== 'none') c.style.display = 'none'; continue; }
        c.style.display = '';
        const rad = a * Math.PI / 180, f = Math.max(0, 1 - abs / (step * .9));
        c.style.transform = `translate3d(${(R * Math.sin(rad)).toFixed(1)}px,0,${(R * Math.cos(rad) - R + 70 * f).toFixed(1)}px) rotateY(${(-a * .85).toFixed(2)}deg) scale(${(1 + .15 * f).toFixed(3)})`;
        c.style.opacity = String(Math.max(0, 1 - Math.max(0, abs - step * 3.4) / (step * 2.2)).toFixed(2));
        c.style.setProperty('--f', f.toFixed(2));
      }
      notify();
    }
    function animateTo(to, ms) {
      cancelAnimationFrame(raf);
      if (reduce()) { rot = to; place(); return; }
      const from = rot, t0 = performance.now();
      const tick = now => { const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3); rot = from + (to - from) * e; place(); if (t < 1) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    }
    function goTo(i) { const d = ((((-i * step) - rot) % 360) + 540) % 360 - 180; animateTo(rot + d, 560); }
    const open = () => { if (cb) cb.onOpen(items[focusIdx()]); };

    let sx = 0, sRot = 0, moved = 0, downCard = null, hist = [];
    el.addEventListener('pointerdown', e => {
      dragging = true; lastInteract = Date.now(); sx = e.clientX; sRot = rot; moved = 0; hist = [[performance.now(), e.clientX]];
      downCard = e.target.closest ? e.target.closest('.rcard') : null;
      cancelAnimationFrame(raf); el.classList.add('drag');
      try { el.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
    });
    el.addEventListener('pointermove', e => {
      if (!dragging) return;
      const dx = e.clientX - sx; moved = Math.max(moved, Math.abs(dx));
      rot = sRot + dx * (step / sp); hist.push([performance.now(), e.clientX]); if (hist.length > 6) hist.shift(); place();
    });
    const end = e => {
      if (!dragging) return; dragging = false; el.classList.remove('drag'); lastInteract = Date.now();
      if (moved < 6) {
        if (downCard) { const i = Number(downCard.dataset.i); if (i === focusIdx()) open(); else goTo(i); }
        return;
      }
      const a = hist[0], b = hist[hist.length - 1];
      const vel = b && a && b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;   // px per ms
      animateTo(Math.round((rot + vel * 260 * (step / sp)) / step) * step, 620);
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); lastInteract = Date.now(); goTo((focusIdx() + n - 1) % n); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); lastInteract = Date.now(); goTo((focusIdx() + 1) % n); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
    });
    el.addEventListener('mouseenter', () => { lastInteract = Date.now(); });
    // A trackpad swipe sideways (or Shift plus the wheel) turns the ring, then it settles on the nearest picture.
    // Plain up and down scrolling is left alone so the page still scrolls with the pointer over the pictures.
    let settle = 0;
    el.addEventListener('wheel', e => {
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
      if (!dx) return;
      e.preventDefault(); lastInteract = Date.now(); cancelAnimationFrame(raf);
      rot -= dx * (step / sp) * 0.6; place();
      clearTimeout(settle); settle = setTimeout(() => animateTo(Math.round(rot / step) * step, 320), 140);
    }, { passive: false });

    const timer = setInterval(() => {
      if (!el.isConnected || dragging || reduce() || document.hidden || Date.now() - lastInteract < 9000) return;
      goTo((focusIdx() + 1) % n);
    }, 4600);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { if (layout()) place(); }) : null;
    if (ro) ro.observe(el);
    rot = 0; lastInteract = Date.now();

    return { el, api: {
      setCb(c) { cb = c; lastFocus = -1; if (layout()) place(); else notify(); },
      goToArea(id) { const i = items.findIndex(x => x.area === id); if (i >= 0) { lastInteract = Date.now(); goTo(i); } },
      focusItem: () => items[focusIdx()],
      destroy() { clearInterval(timer); cancelAnimationFrame(raf); if (ro) ro.disconnect(); },
    } };
  }

  // Re-use the same ring between redraws (the app redraws on every saved change) so it never jumps back to the start.
  v.ring = {
    get(items, cb) {
      const sig = items.map(i => i.id + ':' + i.src.length + ':' + i.title).join('|');
      if (!cache || cache.sig !== sig) { if (cache) cache.api.destroy(); cache = Object.assign({ sig }, make(items)); }
      cache.api.setCb(cb);
      return { el: cache.el, api: cache.api };
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;
  const v = SB.v;

  function buddyLine() {
    const S = app.S, today = app.today(), cfg = app.cfg(), hour = new Date().getHours();
    const ctx = SB.buddyContext({ tasks: S.tasks, checkins: S.checkins, settings: cfg, hour }, today);
    return { ctx };
  }

  // Up to three things for today: one quick, one real, one big.
  function threeThings(plan, e, c) {
    const S = app.S, today = app.today(), used = new Set(), out = [];
    const task = (t, label, mins) => { used.add(t.id); return { label, mins, text: t.title, toggle: () => v.toggleTask(t) }; };
    const pool = [...plan.musts, ...plan.extras];
    const light = pool.filter(t => (t.cost || 1) <= 1), heavy = pool.filter(t => (t.cost || 1) > 1 || t.type === 'mind' || t.type === 'heart');
    const hb = S.habits.find(x => !v.habitDates(x.id).includes(today));
    const moved = c && (c.move || 0) >= 20;
    if (hb) out.push({ label: 'Quick win', mins: 5, text: hb.name, toggle: () => v.toggleHabit(hb) });
    else if (light[0]) out.push(task(light[0], 'Quick win', 5));
    else if (!moved) out.push({ label: 'Quick win', mins: 5, text: SB.healthSuggestion(e.body, v.daySeed()), toggle: () => v.updateCheckin({ move: 20 }) });
    if (!plan.rest) {
      const next = () => pool.find(t => !used.has(t.id));
      const mid = next(); if (mid) out.push(task(mid, 'Real progress', 30));
      const big = heavy.find(t => !used.has(t.id)) || next(); if (big) out.push(task(big, 'Big move', 60));
    }
    return out;
  }

  SB.views.home = function () {
    const S = app.S, today = app.today(), cfg = app.cfg(), seed = v.daySeed(), hour = new Date().getHours();
    const root = h('div', { class: 'view home' });
    const { ctx } = buddyLine();
    const next = SB.nextEvent(S.events, today);
    const week = SB.addDays(today, 7);
    const plan = SB.planDay(v.openTasks().filter(t => !t.deadline || t.deadline <= week), v.energy(), today);
    const top = plan.musts[0];
    const goalTitle = top && top.goal ? (S.goals.find(x => x.id === top.goal) || {}).title : null;
    const msg = SB.fillMessage(SB.pickMessage(SB.MESSAGES, { energyAvg: ctx.energyAvg === null ? 3 : ctx.energyAvg, voice: cfg.voice, seed }),
      { goal: ((goalTitle || (top && top.title)) || '').slice(0, 44) || undefined, days: next ? next.days : undefined, event: next ? next.title : undefined });

    root.append(h('div', { class: 'home-top' },
      h('div', { class: 'row', style: { gap: '8px' } },
        h('button', { class: 'letter-btn', onclick: () => v.readLetter() }, icon('mail', 18), h('span', {}, h('b', {}, 'Read me'), h('small', {}, 'when things get hard'))),
        h('button', { class: 'icon-btn', 'aria-label': `All my letters (${S.letters.length})`, onclick: () => app.go('letters') }, icon('layers', 19))),
      h('div', { class: 'top-actions' }, app.addBtn(), app.moreBtn())));

    const all = S.goals.flatMap(x => x.milestones || []), done = all.filter(m => m.done).length;
    root.append(h('section', { class: 'home-title' },
      h('h1', {}, '2027'),
      h('p', {}, `is going to be your best year yet${cfg.name && cfg.name !== 'there' ? ', ' + cfg.name : ''}.`),
      h('div', { class: 'pill' }, next ? [`${next.days} ${next.days === 1 ? 'day' : 'days'} to ${next.title}`, h('i')] : null, `${done} of ${all.length} milestones`)));

    if (SB.web && app.isEmpty() && app.store && app.store.synced()) root.append(SB.web.emptyCard());

    // The ring
    const items = v.ringItems();
    if (!items.length) {
      root.append(h('div', { class: 'card' }, SB.ui.empty('images', 'Your ring is empty. Add the pictures you want to live into.'),
        h('div', { class: 'row', style: { justifyContent: 'center' } }, h('button', { class: 'btn pink', onclick: () => v.addPictures(null) }, icon('images', 18), 'Add pictures'))));
    } else {
      const present = v.areas.filter(a => items.some(i => i.area === a.id));
      const chips = {};
      const cta = h('button', { class: 'btn pink' });
      const setFocus = it => {
        present.forEach(a => { const c = chips[a.id]; if (c) { c.classList.toggle('on', a.id === it.area); c.setAttribute('aria-pressed', a.id === it.area ? 'true' : 'false'); } });
        cta.replaceChildren(icon(v.area(it.area).icon, 18), `Open the ${v.area(it.area).name} board`);
        cta.onclick = () => app.go('area', { id: it.area });
      };
      const ring = v.ring.get(items, { onFocus: setFocus, onOpen: it => app.go('area', { id: it.area }) });
      root.append(h('div', { class: 'ring-wrap' }, ring.el));
      root.append(h('div', { class: 'sections', role: 'group', 'aria-label': 'Jump to a section of the ring' },
        present.map(a => { const b = h('button', { class: 'sec', style: { '--c': a.color }, 'aria-pressed': 'false', onclick: () => ring.api.goToArea(a.id) }, h('span', { class: 'dotc' }), a.name); chips[a.id] = b; return b; })));
      setFocus(ring.api.focusItem());
      root.append(h('div', { class: 'open-board' }, cta));
      // Every picture in one row you can scroll sideways. Tap one to open its board.
      root.append(h('div', { class: 'pic-strip-wrap' }, h('div', { class: 'sub' }, 'Scroll through everything'),
        h('div', { class: 'pic-strip', id: 'pic-strip', role: 'list', tabindex: 0, 'aria-label': 'All your pictures. Scroll sideways.' },
          items.map(it => h('button', { type: 'button', role: 'listitem', class: 'pic-tile', style: { '--c': v.area(it.area).color }, 'aria-label': (it.title || 'Picture') + ', ' + v.area(it.area).name, onclick: () => app.go('area', { id: it.area }) },
            h('img', { src: it.src, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }), h('span', {}, v.area(it.area).name))))));
    }

    // Three things for today
    const c = v.checkin(today), e = v.energy();
    const things = threeThings(plan, e, c);
    if (things.length) {
      const bar = h('div', { class: 'card three' }, h('div', { class: 'three-lead' }, h('div', { class: 'kicker' }, plan.rest ? 'Low-battery day' : '3 things you can do today'), plan.rest ? h('div', { class: 'sub' }, 'One small thing is plenty.') : null));
      things.forEach(t => bar.append(h('div', { class: 'three-item' },
        h('input', { type: 'checkbox', class: 'check', 'aria-label': 'Done: ' + t.text, onchange: t.toggle }),
        h('div', { class: 'grow' }, h('div', { class: 'kicker' }, `${t.label} · ${t.mins} min`), h('div', { class: 't' }, t.text)))));
      root.append(bar);
    }

    root.append(h('div', { class: 'card' }, h('div', { class: 'kicker' }, 'Today’s note'), h('p', { class: 'note' }, msg)));

    // Sections
    root.append(h('div', { class: 'sect' }, h('h2', {}, 'Your vision, by area')));
    const pins = v.allPins();
    root.append(h('div', { class: 'area-grid' }, v.areas.map(a => {
      const photos = pins.filter(p => p.area === a.id && p.kind === 'photo' && v.imgOf(p));
      const cover = photos[0] ? v.imgOf(photos[0]) : null;
      const gs = S.goals.filter(x => x.area === a.id);
      return h('button', { class: 'area-card', style: cover ? { backgroundImage: `url("${cover}")` } : { background: a.color }, onclick: () => app.go('area', { id: a.id }) },
        h('span', { class: 'ic' }, icon(a.icon, 16)),
        h('span', { class: 'in' }, h('div', { class: 'nm' }, a.name), h('div', { class: 'mt' }, `${photos.length} pictures, ${gs.length} ${gs.length === 1 ? 'goal' : 'goals'}`)));
    }).concat(h('button', { class: 'area-card add-section', onclick: () => v.sectionSheet(null) },
      h('span', { class: 'in', style: { position: 'static', display: 'grid', placeItems: 'center', height: '100%', gap: '8px', alignContent: 'center' } }, icon('plus', 28), h('span', { class: 'nm', style: { fontSize: '18px' } }, 'New section'), h('span', { class: 'mt' }, 'Add your own area'))))));

    if (app.isEmpty() && !(SB.web && app.store && app.store.synced())) root.append(h('div', { class: 'sub', style: { textAlign: 'center' } }, app.store && app.store.synced() ? 'Loading your goals, deadlines and habits…' : 'Connecting to your private space…'));
    return root;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;
  const v = SB.v;

  const dateLabel = l => (l.date ? SB.ui.fmtShort(l.date) : '');
  const sorted = () => [...app.S.letters].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  // What a letter may draw on: her goals, her wins, her fun log. Never her diary, mood or health entries.
  function letterCtx() {
    const S = app.S, cfg = app.cfg(), today = app.today();
    const doneTasks = S.tasks.filter(t => t.done).sort((a, b) => ((b.doneAt || '') < (a.doneAt || '') ? -1 : 1));
    let habit = null;
    S.habits.forEach(hb => { const s = SB.habitStreak(v.habitDates(hb.id), today); if (s > (habit ? habit.streak : 0)) habit = { name: hb.name, streak: s }; });
    const fun = [...S.fun].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    const next = SB.nextEvent(S.events, today);
    return {
      name: cfg.name, vision: cfg.vision || SB.SEED.vision, postcards: Object.assign({}, SB.SEED.postcards, cfg.postcards || {}),
      goals: S.goals.map(x => ({ title: x.title, why: x.why })),
      doneTotal: doneTasks.length, lastDone: doneTasks[0] ? doneTasks[0].title : null, habit, funLast: fun ? fun.title : null,
      milestonesDone: S.goals.flatMap(x => x.milestones || []).filter(m => m.done).length,
      next: next ? { title: next.title, days: next.days } : null,
    };
  }

  // The letter itself, drawn from its saved parts so it reads the same every time she opens it.
  function letterNodes(l) {
    const p = l.parts;
    return [
      h('p', { class: 'note' }, p.greeting),
      h('p', {}, p.opener),
      p.why ? h('div', { class: 'letter-why' }, h('div', { class: 'kicker' }, p.why.label), h('p', {}, p.why.text)) : null,
      h('p', {}, p.proof),
      h('h3', { style: { margin: '14px 0 6px' } }, 'For right now'),
      h('div', { class: 'card', style: { boxShadow: 'none' } }, p.steps.map(t => h('div', { class: 'task' }, icon('check-circle', 20), h('div', { class: 'grow' }, t)))),
      h('p', {}, p.close),
      h('p', { class: 'letter-sign' }, p.sign),
      h('p', { class: 'sub' }, 'If it ever feels like more than a hard day, please tell someone you trust, and call your local emergency number or a crisis line if you feel unsafe.'),
    ];
  }

  function letterSheet(l, opts) {
    const o = opts || {};
    SB.ui.sheet(o.fresh ? 'Read me when things get hard' : `Letter ${l.no}`, (body, close) => {
      body.append(h('div', { class: 'kicker', style: { marginBottom: '8px' } }, `Letter ${l.no} · ${dateLabel(l)}`), ...letterNodes(l));
      if (o.fresh) {
        body.append(h('div', { class: 'row', style: { marginTop: '8px', flexWrap: 'wrap' } },
          h('button', { class: 'btn pink grow', onclick: () => { close(); setTimeout(() => app.openCapture(), 60); } }, icon('brain', 18), 'Park my thoughts'),
          h('button', { class: 'btn plain', onclick: () => { close(); app.go('diary'); } }, 'Write in my diary')),
          h('button', { class: 'link', style: { marginTop: '8px' }, onclick: () => { close(); app.go('letters'); } }, `All my letters (${app.S.letters.length})`));
      } else {
        body.append(h('div', { class: 'row', style: { marginTop: '8px' } },
          h('button', { class: 'btn pink grow', onclick: () => { close(); setTimeout(() => v.readLetter(), 60); } }, icon('mail', 18), 'Write me a new one'),
          h('button', { class: 'btn plain', onclick: async () => { await app.remove('letters', l.id); close(); } }, 'Delete')));
      }
    });
  }
  v.openSavedLetter = l => letterSheet(l);

  // Every read writes a brand-new letter, keeps it, and shows it.
  v.readLetter = async function () {
    const saved = sorted();
    const no = saved.reduce((m, l) => Math.max(m, l.no || 0), 0) + 1;
    const made = SB.newLetter(letterCtx(), saved, Date.now() ^ (no * 2654435761));
    const letter = { no, date: app.today(), createdAt: Date.now(), parts: made.parts, plain: made.plain };
    const id = SB.ui.newId('l');
    await app.put('letters', id, letter);
    letterSheet({ id, ...letter }, { fresh: true });
  };

  SB.views.letters = function () {
    const root = h('div', { class: 'view' });
    root.append(app.top('My letters', { back: 'home', plain: true }));
    const list = sorted();
    root.append(h('div', { class: 'card' },
      h('p', {}, 'Each time you open “Read me when things get hard”, a new letter is written just for you and kept here.'),
      h('button', { class: 'btn pink', onclick: () => v.readLetter() }, icon('mail', 18), 'Write me a new one')));
    const card = h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, 'Saved letters'), h('span', { class: 'chip' }, String(list.length))));
    if (!list.length) card.append(SB.ui.empty('mail', 'No letters yet. Open “Read me” on Home, or tap the button above, and the first one will be kept here.'));
    list.forEach(l => card.append(h('button', { class: 'letter-row', onclick: () => v.openSavedLetter(l) },
      v.areaBadge({ color: 'var(--accent)', icon: 'mail' }, 38),
      h('span', { class: 'grow' }, h('span', { class: 'kicker' }, `Letter ${l.no} · ${dateLabel(l)}`), h('span', { class: 'lr-line' }, l.parts.opener)),
      icon('chevron-right', 18))));
    root.append(card);
    return root;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;
  const v = SB.v;
  let tab = 'today', cat = 'all', sub = 'all';

  const inScope = t => cat === 'all' || (SB.catOf(t) === cat && (cat !== 'uni' || sub === 'all' || SB.subOf(t) === sub));
  const scoped = () => v.openTasks().filter(inScope);
  const scopeName = () => cat === 'all' ? '' : cat === 'uni' && sub !== 'all' ? 'Uni · ' + SB.SUBS.find(s => s.id === sub).name : SB.CATS.find(c => c.id === cat).name;
  const newTask = () => v.taskSheet(null, cat === 'all' ? {} : { cat, sub: cat === 'uni' ? (sub === 'all' ? 'study' : sub) : null });

  // Category chips with counts, and the University type dropdown under them.
  function filters(root) {
    const open = v.openTasks();
    const count = id => open.filter(t => SB.catOf(t) === id).length;
    const chips = [{ id: 'all', name: 'All', n: open.length }, ...SB.CATS.filter(c => c.id !== 'other' || count('other') || cat === 'other').map(c => ({ id: c.id, name: c.short || c.name, icon: c.icon, n: count(c.id) }))];
    const row = h('div', { class: 'cats', role: 'tablist', 'aria-label': 'Task category' }, chips.map(c =>
      h('button', { class: 'cat-chip' + (cat === c.id ? ' on' : ''), role: 'tab', 'aria-selected': cat === c.id ? 'true' : 'false', onclick: () => { cat = c.id; sub = 'all'; app.render(); } },
        c.name, h('span', { class: 'n' }, String(c.n)))));
    root.append(row);
    if (cat === 'uni') {
      const uni = open.filter(t => SB.catOf(t) === 'uni');
      const sel = h('select', { class: 'sub-select', 'aria-label': 'Filter university tasks by type' },
        h('option', { value: 'all', selected: sub === 'all' }, `All university tasks (${uni.length})`),
        SB.SUBS.map(s => h('option', { value: s.id, selected: sub === s.id }, `${s.name} (${uni.filter(t => SB.subOf(t) === s.id).length})`)));
      sel.addEventListener('change', () => { sub = sel.value; app.render(); });
      root.append(h('div', { class: 'sub-row' }, icon('grad-cap', 18), sel));
    }
  }

  function todayPane(root) {
    const S = app.S, today = app.today(), e = v.energy(), c = v.checkin(today);
    const week = SB.addDays(today, 7);
    const plan = SB.planDay(scoped().filter(t => !t.deadline || t.deadline <= week), e, today);
    const doneToday = S.tasks.filter(t => t.done && t.doneAt === today && inScope(t));
    const total = doneToday.length + plan.musts.length;
    root.append(h('div', { class: 'card row', style: { gap: '16px' } },
      SB.ui.ring(total ? (doneToday.length / total) * 100 : 0, 68, 'var(--accent)', `${doneToday.length}/${total}`),
      h('div', { class: 'grow' }, h('h3', { style: { margin: 0 } }, 'Today’s plan'),
        h('div', { class: 'sub', style: { marginTop: '4px' } }, c ? `Planned for energy: body ${e.body}, mind ${e.mind}, heart ${e.heart}.` : 'Set your energy on the Mood tab and I will reorder this for you.'),
        h('button', { class: 'link', style: { padding: '4px 0' }, onclick: () => app.go('mood') }, c ? 'Change energy' : 'Check in'))));

    const card = h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, cat === 'all' ? 'Must-dos' : scopeName() + ' must-dos'), h('button', { class: 'btn small', onclick: newTask }, icon('plus', 16), 'Task')));
    if (plan.rest) card.append(h('p', {}, h('b', {}, 'Low-battery day. '), 'The kind plan is one tiny thing, water and rest. Everything else can wait.'));
    if (plan.musts.length) {
      card.append(h('div', { class: 'sub' }, plan.rest ? 'Just this one:' : 'Best first. The star marks where to start.'));
      plan.musts.forEach((t, i) => card.append(v.taskRow(t, { startHere: !plan.rest && i < 3 })));
    }
    const fold = (label, list) => { if (!list.length) return; const d = h('details', {}, h('summary', {}, `${label} (${list.length})`)); list.forEach(t => d.append(v.taskRow(t))); card.append(d); };
    fold('If you have energy left', plan.extras);
    fold('Saving for a better-energy day', plan.later);
    // Inside a category, show everything else open there too: applications and papers have long lead times.
    const upcoming = cat === 'all' ? [] : scoped().filter(t => !t.deadline || t.deadline > week).sort((a, b) => (a.deadline || '9999') < (b.deadline || '9999') ? -1 : 1);
    if (upcoming.length) { const d = h('details', { open: true }, h('summary', {}, `Coming up later (${upcoming.length})`)); upcoming.forEach(t => d.append(v.taskRow(t))); card.append(d); }
    if (!plan.musts.length && !plan.extras.length && !plan.later.length && !upcoming.length) card.append(SB.ui.empty('sun', cat === 'all' ? 'Nothing due in the next 7 days. Add a task, or drop thoughts into a brain dump.' : `No ${scopeName()} tasks due this week. Add one with the Task button.`));
    fold('Done today', doneToday);
    root.append(card);
  }

  function weekPane(root) {
    const S = app.S, today = app.today(), open = scoped();
    const overdue = open.filter(t => t.deadline && t.deadline < today).sort((a, b) => (a.deadline < b.deadline ? -1 : 1));
    if (overdue.length) {
      const c = h('div', { class: 'card tint-orange' }, h('h3', {}, `From earlier (${overdue.length})`), h('p', { class: 'sub' }, 'No stress. Pick one, move it to a new date, or drop it.'));
      overdue.forEach(t => c.append(v.taskRow(t)));
      root.append(c);
    }
    for (let i = 0; i < 7; i++) {
      const day = SB.addDays(today, i);
      const todo = open.filter(t => t.deadline === day);
      const done = S.tasks.filter(t => t.done && t.doneAt === day && t.deadline === day && inScope(t));
      const c = h('div', { class: 'card' + (i === 0 ? ' tint-yellow' : '') },
        h('div', { class: 'row between' }, h('h3', {}, (i === 0 ? 'Today, ' : '') + SB.ui.fmtDay(day)), done.length ? v.chip('check', `${done.length} done`) : null));
      if (!todo.length) c.append(h('div', { class: 'sub' }, 'Nothing due. Breathing room.'));
      todo.forEach(t => c.append(v.taskRow(t)));
      root.append(c);
    }
    const later = open.filter(t => t.deadline && t.deadline > SB.addDays(today, 6)).sort((a, b) => (a.deadline < b.deadline ? -1 : 1));
    const undated = open.filter(t => !t.deadline);
    if (later.length) { const d = h('details', { class: 'card' }, h('summary', {}, `Later (${later.length})`)); later.forEach(t => d.append(v.taskRow(t))); root.append(d); }
    if (undated.length) { const d = h('details', { class: 'card' }, h('summary', {}, `No date (${undated.length})`)); undated.forEach(t => d.append(v.taskRow(t))); root.append(d); }
  }

  function dumpPane(root) {
    const S = app.S, today = app.today();
    const dump = [...S.dump].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    const inbox = h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, 'Brain dump'), h('span', { class: 'chip' }, String(dump.length))));
    if (!dump.length) inbox.append(h('p', { class: 'sub' }, 'Empty head, empty inbox. Tap + any time something pops into your mind and it lands here.'));
    dump.forEach(d => inbox.append(h('div', { class: 'task' },
      h('div', { class: 'grow t-title' }, d.text),
      h('button', { class: 'icon-btn', 'aria-label': 'Delete this note', onclick: () => app.remove('dump', d.id) }, icon('trash', 17)))));
    inbox.append(h('div', { class: 'row', style: { marginTop: '10px', flexWrap: 'wrap' } },
      h('button', { class: 'btn', onclick: () => app.openCapture() }, icon('plus', 18), 'Dump something'),
      dump.length ? h('button', { class: 'btn pink', onclick: async () => {
        for (const d of dump) {
          const t = SB.sortDump(d.text, today);
          await app.put('tasks', SB.ui.newId('t'), { ...t, goal: null, done: false, doneAt: null, createdAt: Date.now() });
          await app.remove('dump', d.id);
        }
        SB.ui.toast(`Sorted ${dump.length} into tasks. Tweak any you like.`);
        app.bolt.react('task-add', { n: dump.length });
      } }, icon('sparkles', 18), 'Sort into tasks') : null));
    root.append(inbox);
  }

  SB.views.tasks = function () {
    const root = h('div', { class: 'view' });
    root.append(app.top('Tasks'));
    const seg = h('div', { class: 'seg full', role: 'tablist' }, [['today', 'Today'], ['week', 'This week'], ['dump', 'Brain dump']].map(([k, l]) =>
      h('button', { class: tab === k ? 'on' : '', role: 'tab', 'aria-selected': tab === k ? 'true' : 'false', onclick: () => { tab = k; app.render(); } }, l)));
    root.append(seg);
    if (tab !== 'dump') filters(root);
    ({ today: todayPane, week: weekPane, dump: dumpPane }[tab])(root);
    return root;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;
  const v = SB.v;

  const DIALS = [['body', 'Body', 'dumbbell', 'var(--good)'], ['mind', 'Mind', 'brain', 'var(--accent)'], ['heart', 'Heart', 'heart', 'var(--bad)']];
  const MOOD = ['', 'very low', 'low', 'okay', 'good', 'great'];

  function dial(label, ico, key, value, color) {
    const pips = h('div', { class: 'pips', role: 'radiogroup', 'aria-label': label + ' energy', style: { '--c': color } },
      [1, 2, 3, 4, 5].map(n => h('button', { class: 'pip' + (n === value ? ' on' : n < value ? ' fill' : ''), role: 'radio', 'aria-checked': n === value ? 'true' : 'false',
        'aria-label': `${label} energy ${n} of 5`, onclick: () => v.updateCheckin({ [key]: n }) }, String(n))));
    return h('div', { class: 'dial' }, h('b', {}, icon(ico, 18), label), pips);
  }
  const basics = (label, ico, value, opts, key) => h('div', { class: 'tile' }, h('span', { class: 'lbl' }, icon(ico, 16), label), SB.ui.stepper(value, opts, n => v.updateCheckin({ [key]: n })));

  SB.views.mood = function () {
    const S = app.S, today = app.today(), cfg = app.cfg();
    const root = h('div', { class: 'view' });
    root.append(app.top('Mood'));
    const c = v.checkin(today), e = v.energy(), seed = v.daySeed();

    root.append(h('div', { class: 'card' },
      h('div', { class: 'row between' }, h('h2', {}, 'How are you today?'), c ? h('span', { class: 'chip' }, icon('check', 14), 'saved') : h('span', { class: 'sub' }, 'tap to set')),
      h('div', { class: 'sub', style: { margin: '-2px 0 8px' } }, 'Your energy decides which tasks I put first.'),
      DIALS.map(([key, label, ico, color]) => dial(label, ico, key, e[key], color)),
      h('div', { class: 'sub', style: { margin: '12px 0 6px' } }, 'Overall mood'),
      h('div', { class: 'moods' }, [1, 2, 3, 4, 5].map(i => h('button', { class: 'mood' + (c && c.mood === i ? ' on' : ''), 'aria-label': 'Mood ' + i + ' of 5, ' + MOOD[i], onclick: () => v.updateCheckin({ mood: i }) }, icon('mood-' + i, 26))))));

    const moveMin = (c && c.move) || 0;
    root.append(h('div', { class: 'card' }, h('h2', {}, 'Daily basics'),
      h('div', { class: 'tiles' },
        basics('Sleep last night', 'moon', c ? c.sleepH : null, { step: 0.5, min: 0, max: 14, unit: 'h', digits: 1, start: 7 }, 'sleepH'),
        h('div', { class: 'tile' }, h('span', { class: 'lbl' }, icon('utensils', 16), 'Meals logged'),
          h('div', { class: 'row', style: { justifyContent: 'space-between', flexWrap: 'wrap', width: '100%' } }, h('b', { class: 'meal-count' }, `${v.mealCountToday()} of 3`),
            h('button', { class: 'btn small plain', onclick: () => v.mealSheet(null), 'aria-label': 'Log a meal' }, icon('plus', 14), 'Log'))),
        basics('Movement', 'activity', c ? c.move : null, { step: 10, min: 0, max: 300, unit: ' min', start: 0 }, 'move'))));

    root.append(v.waterCard());

    root.append(v.foodCard());

    root.append(h('div', { class: 'card tint-green' },
      h('div', { class: 'row' }, icon('activity', 20), h('h3', { style: { margin: 0 } }, 'Body time')),
      h('div', { class: 'task', style: { borderBottom: 'none', paddingBottom: 0 } },
        h('input', { type: 'checkbox', class: 'check', checked: moveMin >= 20, 'aria-label': 'Done: body time', onchange: ev => v.updateCheckin({ move: ev.target.checked ? Math.max(moveMin, 20) : 0 }) }),
        h('div', { class: 'grow t-title' }, SB.healthSuggestion(e.body, seed)))));

    // Trends
    const last14 = Array.from({ length: 14 }, (_, i) => SB.addDays(today, i - 13));
    const bars = h('div', { class: 'bars', role: 'img', 'aria-label': 'Mood over the last 14 days' }, last14.map(d => {
      const ci = v.checkin(d), m = ci && ci.mood;
      return h('div', { title: SB.ui.fmtDay(d) + (m ? ' ' + MOOD[m] : ''), style: { height: m ? m * 20 + '%' : '6%', background: m ? 'var(--accent)' : 'var(--surface-2)' } });
    }));
    const moods = last14.map(d => (v.checkin(d) || {}).mood).filter(Boolean);
    root.append(h('div', { class: 'card' }, h('h3', {}, 'Mood, last 14 days'), bars,
      h('div', { class: 'sub', style: { marginTop: '6px' } }, moods.length ? `Average ${(moods.reduce((a, b) => a + b, 0) / moods.length).toFixed(1)} of 5 over ${moods.length} logged days.` : 'Log your mood above and the trend shows up here.')));

    const last7 = Array.from({ length: 7 }, (_, i) => SB.addDays(today, i - 6));
    const sleeps = last7.map(d => (v.checkin(d) || {}).sleepH).filter(Number.isFinite);
    const avg = sleeps.length ? sleeps.reduce((a, b) => a + b, 0) / sleeps.length : null;
    const sug = SB.sleepSuggestion(cfg.classTime || '08:00');
    root.append(h('div', { class: 'card' }, h('h3', {}, 'Sleep'),
      h('p', {}, avg === null ? 'No sleep logged yet this week.' : `Average this week: ${avg.toFixed(1)} hours.` + (avg < 6.5 ? ' That is the first lever for your focus and mood.' : ' Nice, keep protecting it.')),
      h('p', { class: 'sub' }, `For your first class at ${cfg.classTime || '08:00'}: wake ${sug.wake}, in bed by ${sug.bed} (7.5 hours). Change the class time in Settings.`),
      (() => {
        const bed = h('input', { type: 'time', value: (c && c.sleepBed) || '', 'aria-label': 'Went to bed' }), wake = h('input', { type: 'time', value: (c && c.sleepWake) || '', 'aria-label': 'Woke up' });
        const out = h('span', { class: 'sub' }, c && Number.isFinite(c.sleepH) ? `${c.sleepH} h last night` : 'Add both times to work out last night');
        const upd = () => {
          const hrs = SB.sleepHours(bed.value, wake.value);
          out.textContent = hrs === null ? 'Add both times to work out last night' : `${hrs} h last night`;
          const patch = { sleepBed: bed.value || null, sleepWake: wake.value || null };
          if (hrs !== null) patch.sleepH = hrs;
          v.updateCheckin(patch);
        };
        bed.addEventListener('change', upd); wake.addEventListener('change', upd);
        return h('div', { class: 'sleep-times' }, h('label', { class: 'field' }, 'Went to bed', bed), h('label', { class: 'field' }, 'Woke up', wake), out);
      })()));

    root.append(v.stepsCard());
    root.append(v.screenCard());
    root.append(v.drainsCard());

    const w = c && Number.isFinite(c.weight) ? c.weight : null;
    const tk = Number.isFinite(cfg.targetKg) ? cfg.targetKg : (SB.DEFAULTS && SB.DEFAULTS.targetKg) || null;
    root.append(h('div', { class: 'card' }, h('h3', {}, 'Weight (optional)'),
      h('div', { class: 'row between' }, h('div', { style: { width: '190px' } }, SB.ui.stepper(w, { step: 0.5, min: 30, max: 200, unit: ' kg', digits: 1, start: tk || 70 }, n => v.updateCheckin({ weight: n }))),
        h('span', { class: 'sub' }, !tk ? 'Set a target in Settings if you want one' : w === null ? `Target ${tk} kg` : (w > tk ? `${(w - tk).toFixed(1)} kg to your ${tk} kg target` : `At or under your ${tk} kg target`))),
      h('p', { class: 'sub' }, 'Bodies fluctuate daily. Look at the trend, not one number.')));

    root.append(h('div', { class: 'card tint-purple' }, h('h3', {}, 'When it is more than tired'),
      h('p', {}, 'Feeling numb, stuck or flat for weeks is worth taking seriously. It does not mean you are failing. A counsellor or doctor can help, and talking to someone you trust helps too.'),
      h('p', { class: 'sub' }, 'If you ever feel unsafe or think about hurting yourself, contact your local emergency number or a crisis line right away, or go to someone near you now.')));

    root.append(h('button', { class: 'btn', onclick: () => v.funSheet(null) }, icon('party', 18), 'Log something fun'));
    return root;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, svg, icon } = SB.ui;
  const app = SB.app;
  const v = SB.v;

  const LABELS = { work: 'Work', health: 'Move', social: 'People', rest: 'Rest', fun: 'Fun' };
  const TARGETS = { work: 10, health: 5, social: 3, rest: 3, fun: 2 };
  const SLICE_KIND = { health: 'move', social: 'people', rest: 'rest', fun: 'play' };

  // Log something fun (or edit an entry). A few taps: what, which kind, which day.
  v.funSheet = function (entry, prefill) {
    const e = entry || { kind: 'play', title: '', note: '', date: app.today(), ...(prefill || {}) };
    SB.ui.sheet(entry ? 'Edit entry' : 'Log something fun', (body, close) => {
      const title = h('input', { type: 'text', value: e.title, placeholder: 'What did you do?', maxlength: 120, 'aria-label': 'What did you do' });
      let kind = SB.funKind(e.kind).id;
      const kinds = h('div', { class: 'kinds', role: 'radiogroup', 'aria-label': 'Kind of fun' });
      const draw = () => kinds.replaceChildren(...SB.FUN_KINDS.map(k => h('button', { class: 'kind' + (kind === k.id ? ' on' : ''), role: 'radio', 'aria-checked': kind === k.id ? 'true' : 'false', style: { '--c': k.color }, onclick: () => { kind = k.id; draw(); } }, icon(k.icon, 18), k.name)));
      draw();
      const date = h('input', { type: 'date', value: e.date, max: app.today(), 'aria-label': 'Date' });
      const note = h('textarea', { placeholder: 'How was it? (optional)', 'aria-label': 'Note', maxlength: 500, style: { minHeight: '84px' } }, e.note || '');
      const save = async () => {
        const text = title.value.trim();
        if (!text) { title.focus(); return; }
        const id = entry ? entry.id : SB.ui.newId('f');
        await app.put('fun', id, { ...e, kind, title: text, note: note.value.trim(), date: date.value || app.today(), createdAt: e.createdAt || Date.now() });
        if (!entry) { SB.ui.toast('Logged. That counts toward your balance.'); app.bolt.react('fun'); }
        close();
      };
      body.append(SB.ui.field('What did you do?', title), SB.ui.field('What kind?', kinds), SB.ui.field('When', date), SB.ui.field('Note', note),
        h('div', { class: 'row' }, h('button', { class: 'btn pink grow', onclick: save }, 'Save'),
          entry ? h('button', { class: 'btn plain', onclick: async () => { await app.remove('fun', entry.id); close(); } }, 'Delete') : null));
      setTimeout(() => { if (!entry) title.focus(); }, 60);
    });
  };

  const dayName = d => {
    const today = app.today();
    if (d === today) return 'Today';
    if (d === SB.addDays(today, -1)) return 'Yesterday';
    return SB.ui.fmtDay(d);
  };

  function wheel(bal) {
    const keys = Object.keys(LABELS);
    const cx = 150, cy = 150, R = 100;
    const pt = (i, frac) => { const a = (-90 + i * (360 / keys.length)) * Math.PI / 180; return [cx + Math.cos(a) * R * frac, cy + Math.sin(a) * R * frac]; };
    const poly = frac => keys.map((_, i) => pt(i, frac).join(',')).join(' ');
    const kids = [0.25, 0.5, 0.75, 1].map(f => svg('polygon', { points: poly(f), fill: 'none', class: 'wheel-line', 'stroke-width': 1.5 }));
    keys.forEach((k, i) => { const [x, y] = pt(i, 1); kids.push(svg('line', { x1: cx, y1: cy, x2: x, y2: y, class: 'wheel-line' })); });
    kids.push(svg('polygon', { points: keys.map((k, i) => pt(i, Math.max(0.04, bal.wheel[k] / 100)).join(',')).join(' '), class: 'wheel-shape', 'stroke-width': 3 }));
    keys.forEach((k, i) => { const [x, y] = pt(i, 1.2); const t = svg('text', { x, y, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, class: 'wheel-label' }); t.textContent = LABELS[k]; kids.push(t); });
    return svg('svg', { viewBox: '0 0 300 300', width: '100%', role: 'img', 'aria-label': 'Balance wheel: ' + keys.map(k => `${LABELS[k]} ${bal.wheel[k]} percent`).join(', ') }, ...kids);
  }

  SB.views.fun = function () {
    const S = app.S, today = app.today();
    const root = h('div', { class: 'view' });
    root.append(app.top('Fun log'));
    root.append(h('p', { class: 'sub lead' }, 'Work is not the whole year. Log the good stuff you do, and your balance wheel fills itself in.'));

    const counts = SB.weekCounts({ tasks: S.tasks, checkins: S.checkins, fun: S.fun }, today);
    const bal = SB.balanceScore(counts);
    const week = Array.from({ length: 7 }, (_, i) => SB.addDays(today, i - 6));
    const inWeek = S.fun.filter(f => f.date >= week[0] && f.date <= today);
    const strip = h('div', { class: 'strip', role: 'img', 'aria-label': `Days with something fun logged this week: ${week.filter(d => S.fun.some(f => f.date === d)).length} of 7` },
      week.map(d => h('div', { class: 'strip-day' + (S.fun.some(f => f.date === d) ? ' on' : '') + (d === today ? ' today' : '') },
        h('span', { class: 'dot' }, S.fun.some(f => f.date === d) ? icon('check', 14) : null), h('small', {}, ['S', 'M', 'T', 'W', 'T', 'F', 'S'][new Date(d + 'T00:00:00').getDay()]))));
    root.append(h('div', { class: 'card' },
      h('div', { class: 'row between' }, h('h2', {}, 'Your balance'), h('span', { class: 'chip' }, `${inWeek.length} logged this week`)),
      h('div', { class: 'wheel-box' }, wheel(bal)), h('p', {}, bal.advice), strip));

    // Quick log: one tap per kind.
    root.append(h('div', { class: 'card' }, h('h3', {}, 'What did you do?'),
      h('div', { class: 'kind-tiles' }, SB.FUN_KINDS.map(k => h('button', { class: 'kind-tile', style: { '--c': k.color }, onclick: () => v.funSheet(null, { kind: k.id }) },
        h('span', { class: 'kt-ico' }, icon(k.icon, 22)), h('b', {}, k.name), h('small', {}, k.hint))))));

    // One idea, for the lowest slice.
    const slices = ['health', 'social', 'rest', 'fun'];
    const low = slices.reduce((a, b) => (bal.wheel[b] < bal.wheel[a] ? b : a), slices[0]);
    if (bal.wheel[low] < 100) {
      const ideas = SB.FUN_IDEAS[low], idea = ideas[v.daySeed() % ideas.length];
      root.append(h('div', { class: 'card tint-green' }, h('div', { class: 'row' }, icon('sparkles', 20), h('h3', { style: { margin: 0 } }, `An idea for ${LABELS[low].toLowerCase()}`)),
        h('p', {}, idea), h('button', { class: 'btn small', onclick: () => v.funSheet(null, { kind: SLICE_KIND[low], title: idea.replace(/\.$/, '') }) }, icon('check', 16), 'I did this')));
    }

    // The log itself, newest first.
    const log = [...S.fun].sort((a, b) => (a.date === b.date ? (b.createdAt || 0) - (a.createdAt || 0) : a.date < b.date ? 1 : -1));
    const entry = f => {
      const k = SB.funKind(f.kind);
      return h('div', { class: 'fun-entry' }, v.areaBadge(k, 38),
        h('div', { class: 'grow' }, h('button', { class: 't-title', style: { background: 'none', border: 'none', padding: 0, textAlign: 'left' }, onclick: () => v.funSheet(f) }, f.title),
          f.note ? h('div', { class: 'sub' }, f.note) : null, h('div', { class: 't-meta' }, v.chip(k.icon, k.name))),
        h('button', { class: 'icon-btn', 'aria-label': 'Edit: ' + f.title, onclick: () => v.funSheet(f) }, icon('pencil', 17)));
    };
    const groups = list => {
      const out = []; let cur = null;
      list.forEach(f => { if (!cur || cur.date !== f.date) { cur = { date: f.date, items: [] }; out.push(cur); } cur.items.push(f); });
      return out.map(gp => h('div', { class: 'fun-day-group' }, h('div', { class: 'day-head' }, dayName(gp.date)), gp.items.map(entry)));
    };
    const cutoff = SB.addDays(today, -13);
    const recent = log.filter(f => f.date >= cutoff), older = log.filter(f => f.date < cutoff);
    const card = h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, 'The log'), h('span', { class: 'chip' }, String(log.length))));
    if (!log.length) card.append(SB.ui.empty('party', 'Nothing logged yet. Tap a tile above whenever you do something good for you: a dance, a walk, time with friends.'));
    card.append(...groups(recent));
    if (older.length) { const d = h('details', {}, h('summary', {}, `Earlier (${older.length})`)); d.append(...groups(older)); card.append(d); }
    root.append(card);

    const list = h('details', { class: 'card' }, h('summary', {}, 'How the wheel is counted'));
    Object.keys(LABELS).forEach(k => list.append(h('div', { class: 'row between', style: { marginBottom: '8px' } }, h('span', {}, LABELS[k]), h('span', { class: 'sub' }, `${counts[k]} of ${TARGETS[k]} a week`), h('div', { style: { width: '90px' } }, SB.ui.progress(bal.wheel[k], 'var(--accent)')))));
    list.append(h('p', { class: 'sub' }, 'Work: tasks you finished in Masters, Jobs and Uni. Move, People and Rest: days you logged them (or 20+ minutes of movement and 7+ hours of sleep on the Mood tab). Fun: days with play, outdoors or creating logged.'));
    root.append(list);
    return root;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;
  const v = SB.v;

  const opts = () => { const c = app.cfg(); return { rate: c.foodRate !== 'off', kcal: c.foodKcal === 'on', warn: c.foodWarn !== 'off' }; };
  const fmtK = n => Number(n).toLocaleString('en-US');
  const CAL_TEXT = {
    early: c => `about ${fmtK(c.total)} kcal so far. Too early to judge.`,
    unsure: c => `about ${fmtK(c.total)} kcal, but I cannot say if that is safe: ${c.unknown ? 'some foods are not in my list' : 'a meal or calories are missing'}.`,
    ok: c => `about ${fmtK(c.total)} kcal, inside a typical safe range for most adults (about 1,200 to 3,000). Your own needs depend on your size, age and activity.`,
    low: c => `about ${fmtK(c.total)} kcal looks low. Under about 1,200 is less than most adults need day after day. It may be unlogged food. Do not eat less to hit a number.`,
    high: c => `about ${fmtK(c.total)} kcal looks high. One big day is normal and nothing to fix. A pattern of them is worth a look.`,
  };
  const nowHM = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

  // Log one meal or snack: which one, how it happened (cooked, ate out, skipped), what, and when.
  v.mealSheet = function (entry, prefill) {
    const t0 = entry ? entry.time : nowHM();
    const e = entry || { type: SB.mealTypeAt(t0), how: 'cooked', text: '', time: t0, date: app.today(), ...(prefill || {}) };
    SB.ui.sheet(entry ? 'Edit meal' : 'Log what you ate', (body, close) => {
      const o = opts();
      let type = e.type, how = e.how || 'cooked', full = Number.isFinite(e.full) ? e.full : null, q = ['good', 'okay', 'treat'].includes(e.q) ? e.q : null;
      const typeBox = h('div', { class: 'kinds', role: 'radiogroup', 'aria-label': 'Meal' });
      const howBox = h('div', { class: 'kinds', role: 'radiogroup', 'aria-label': 'How' });
      const text = h('input', { type: 'text', value: e.text || '', maxlength: 200, placeholder: 'Dal, rice, a banana…', 'aria-label': 'What you ate' });
      const time = h('input', { type: 'time', value: e.time || t0, 'aria-label': 'Time' });
      const date = h('input', { type: 'date', value: e.date, max: app.today(), 'aria-label': 'Date' });
      const sugBox = h('div', { class: 'kinds', 'aria-label': 'Foods you have logged before' });
      const qBox = h('div', { class: 'kinds', role: 'radiogroup', 'aria-label': 'Rating' });
      const fullBox = h('div', { class: 'kinds', role: 'radiogroup', 'aria-label': 'How full' });
      const kcalIn = h('input', { type: 'number', inputmode: 'numeric', min: 0, max: 5000, step: 5, value: Number.isFinite(e.kcal) ? e.kcal : '', 'aria-label': 'Calories' });
      const preview = h('p', { class: 'sub', role: 'status', 'aria-live': 'polite', style: { marginTop: '-4px' } });
      const foodField = SB.ui.field('What did you have?', text), timeField = SB.ui.field('Time', time);
      const fullField = SB.ui.field('How full did you feel? (1 to 5)', fullBox);
      const rateField = SB.ui.field('How would you rate it?', qBox), kcalField = SB.ui.field('Calories (optional)', kcalIn);
      const sugWrap = h('div', { style: { marginTop: '-4px', marginBottom: '12px' } }, h('div', { class: 'sub', style: { marginBottom: '6px' } }, 'Tap to add from what you have logged before'), sugBox);
      const drawSug = () => {
        const have = SB.splitFoods(text.value).map(s => s.toLowerCase());
        const list = SB.foodSuggestions(app.S.meals, type).filter(f => !have.includes(f.toLowerCase()));
        sugBox.replaceChildren(...list.map(f => h('button', { type: 'button', class: 'kind small', onclick: () => {
          text.value = (text.value.trim() ? text.value.trim().replace(/,$/, '') + ', ' : '') + f; drawSug(); text.focus();
        } }, icon('plus', 14), f)));
        sugWrap.style.display = how === 'skipped' || !list.length ? 'none' : '';
      };
      const drawQ = () => {
        qBox.replaceChildren(...[[null, 'Auto'], ['good', 'Good'], ['okay', 'Okay'], ['treat', 'Treat']].map(([id, name]) => h('button', { type: 'button', class: 'kind small' + (q === id ? ' on' : ''), role: 'radio', 'aria-checked': q === id ? 'true' : 'false',
          onclick: () => { q = id; drawQ(); drawPreview(); } }, name)));
      };
      const drawFull = () => {
        fullBox.replaceChildren(...SB.FULLNESS.map(f => h('button', { type: 'button', class: 'kind small' + (full === f.v ? ' on' : ''), role: 'radio', 'aria-checked': full === f.v ? 'true' : 'false', 'aria-label': `${f.v}, ${f.name}`,
          onclick: () => { full = full === f.v ? null : f.v; drawFull(); drawPreview(); } }, h('b', {}, String(f.v)), f.name)));
      };
      const drawPreview = () => {
        const info = SB.foodInfo(text.value), have = info.count > 0;
        const bits = [];
        if (o.rate && have) bits.push(q ? `You rated it ${SB.QUALITY[q].name.toLowerCase()}` : info.quality ? `Looks ${SB.QUALITY[info.quality].name.toLowerCase()}` : 'No rating yet');
        if (o.kcal && info.kcal !== null) { const r = SB.mealResult({ text: text.value, full, how: 'cooked' }); bits.push(`about ${r.kcal} kcal (rough estimate${r.adjusted ? ', adjusted for how full you felt' : ''})`); }
        if (have && info.unknown.length) bits.push(`not in my food list: ${info.unknown.join(', ')}`);
        preview.textContent = bits.join(' · ');
        kcalIn.placeholder = o.kcal && info.kcal !== null ? String(SB.mealResult({ text: text.value, full, how: 'cooked' }).kcal) : '';
        preview.style.display = bits.length && how !== 'skipped' ? '' : 'none';
      };
      const draw = () => {
        typeBox.replaceChildren(...SB.MEAL_TYPES.map(k => h('button', { type: 'button', class: 'kind' + (type === k.id ? ' on' : ''), role: 'radio', 'aria-checked': type === k.id ? 'true' : 'false', 'aria-label': k.name,
          onclick: () => { type = k.id; draw(); } }, icon(k.icon, 16), k.name)));
        howBox.replaceChildren(...SB.MEAL_HOW.map(k => h('button', { type: 'button', class: 'kind' + (how === k.id ? ' on' : ''), role: 'radio', 'aria-checked': how === k.id ? 'true' : 'false', 'aria-label': k.name,
          onclick: () => { how = k.id; draw(); } }, icon(k.icon, 16), k.name)));
        const sk = how === 'skipped';
        foodField.style.display = sk ? 'none' : ''; timeField.style.display = sk ? 'none' : '';
        fullField.style.display = sk ? 'none' : ''; rateField.style.display = sk || !o.rate ? 'none' : ''; kcalField.style.display = sk || !o.kcal ? 'none' : '';
        drawSug(); drawPreview();
      };
      text.addEventListener('input', () => { drawSug(); drawPreview(); });
      drawQ(); drawFull();
      // Picking a time suggests the meal, until she picks one herself.
      let typeTouched = !!entry || !!(prefill && prefill.type);
      typeBox.addEventListener('click', () => { typeTouched = true; });
      time.addEventListener('change', () => { if (!typeTouched) { type = SB.mealTypeAt(time.value); draw(); } });
      draw();
      const save = async () => {
        const skipped = how === 'skipped', foods = SB.splitFoods(text.value).join(', ');
        if (!skipped && !foods) { text.focus(); SB.ui.toast('Add what you had, or choose Skipped.'); return; }
        const id = entry ? entry.id : SB.ui.newId('m');
        const kc = Number(kcalIn.value), rec = { id, date: date.value || app.today(), type, how, text: skipped ? '' : foods, time: skipped ? null : (time.value || t0), createdAt: e.createdAt || Date.now() };
        if (!skipped && q) rec.q = q;
        if (!skipped && full) rec.full = full;
        if (!skipped && kcalIn.value !== '' && Number.isFinite(kc) && kc >= 0) rec.kcal = Math.round(kc);
        await app.put('meals', id, rec);
        if (!entry) v.reactToMeal(rec);
        close();
      };
      body.append(SB.ui.field('Which meal?', typeBox), SB.ui.field('How?', howBox), foodField, sugWrap, preview, fullField, rateField, kcalField, timeField, SB.ui.field('Date', date),
        h('div', { class: 'row' }, h('button', { class: 'btn pink grow', onclick: save }, 'Save'),
          entry ? h('button', { class: 'btn plain', onclick: async () => { await app.remove('meals', entry.id); close(); } }, 'Delete') : null));
      setTimeout(() => { if (!entry && how !== 'skipped') text.focus(); }, 60);
    });
  };

  // Bolt reacts to the meal itself, and now and then to a pattern. He never comments on a single meal's quality.
  v.reactToMeal = function (rec) {
    const o = opts(), cfg = app.cfg(), today = app.today();
    let warn = null;
    if (o.warn && rec.date === today) {
      const p = SB.foodPattern(app.S.meals, today), key = p.warnings.find(w => w === 'skipping' || o.rate) || (o.rate && p.goodRun === 3 ? 'good-run' : null);
      if (key && !(cfg.foodWarned && cfg.foodWarned.date === today && cfg.foodWarned.key === key)) { warn = key; app.saveCfg({ foodWarned: { date: today, key } }); }
    }
    app.bolt.react('meal', { how: rec.how, warn });
  };

  const row = m => {
    const t = SB.mealType(m.type), how = SB.mealHow(m.how);
    return h('button', { class: 'meal-row' + (m.how === 'skipped' ? ' skipped' : ''), onclick: () => v.mealSheet(m), 'aria-label': `Edit ${t.name}${m.time ? ' at ' + m.time : ''}` },
      h('span', { class: 'meal-ico' }, icon(t.icon, 18)),
      h('span', { class: 'meal-main' }, h('b', {}, t.name, m.time ? h('span', { class: 'meal-time' }, ' ' + m.time) : null),
        h('span', { class: 'meal-text' }, m.how === 'skipped' ? 'Skipped' : m.text),
        m.how === 'skipped' ? null : h('span', { class: 'meal-tags' }, h('span', { class: 'chip' }, icon(how.icon, 13), how.name),
        (() => { const o = opts(), r = SB.mealResult(m), tags = [];
          if (SB.fullness(m.full)) tags.push(h('span', { class: 'chip' }, `Full ${m.full}/5`));
          if (o.rate && r.quality) tags.push(h('span', { class: 'chip q-' + r.quality }, SB.QUALITY[r.quality].name));
          if (o.kcal && r.kcal !== null) tags.push(h('span', { class: 'chip' }, `${Number.isFinite(m.kcal) ? '' : '~'}${r.kcal} kcal`));
          return tags.length ? h('span', { class: 'meal-tags' }, ...tags) : null; })())));
  };

  // Today's food, laid out as breakfast, lunch, dinner and snacks, plus the last few days.
  v.foodCard = function () {
    const meals = app.S.meals || [], today = app.today();
    const todays = SB.mealsOn(meals, today), card = h('div', { class: 'card', id: 'food-card' });
    card.append(h('div', { class: 'row between' }, h('h2', {}, 'What I ate'), h('button', { class: 'btn small', onclick: () => v.mealSheet(null) }, icon('plus', 16), 'Log')));
    const slots = h('div', { class: 'meal-list' });
    for (const id of ['breakfast', 'lunch', 'dinner']) {
      const mine = todays.filter(m => m.type === id);
      if (mine.length) mine.forEach(m => slots.append(row(m)));
      else slots.append(h('button', { class: 'meal-row empty', onclick: () => v.mealSheet(null, { type: id }), 'aria-label': `Log ${SB.mealType(id).name}` },
        h('span', { class: 'meal-ico' }, icon(SB.mealType(id).icon, 18)), h('span', { class: 'meal-main' }, h('b', {}, SB.mealType(id).name), h('span', { class: 'meal-text' }, 'Not logged yet')), icon('plus', 16)));
    }
    todays.filter(m => m.type === 'snack').forEach(m => slots.append(row(m)));
    card.append(slots, h('button', { class: 'btn plain', style: { marginTop: '8px' }, onclick: () => v.mealSheet(null, { type: 'snack' }) }, icon('sparkles', 16), 'Add a snack'));

    const o = opts();
    if (o.rate || o.kcal) {
      const p = SB.foodPattern(meals, today), lines = [];
      if (o.rate) lines.push(p.week < 3 ? 'Log a few meals and your weekly pattern shows up here.' : `Last 7 days: ${p.counts.good} good, ${p.counts.okay} okay, ${p.counts.treat} ${p.counts.treat === 1 ? 'treat' : 'treats'}.`);
      const fl = meals.filter(m => m.date >= SB.addDays(today, -6) && m.date <= today && SB.fullness(m.full));
      if (fl.length >= 3) lines.push(`Fullness this week: ${(fl.reduce((a, m) => a + m.full, 0) / fl.length).toFixed(1)} of 5 on average (3 is enough).`);
      if (o.kcal) {
        const tk = todays.reduce((a, m) => a + (SB.mealResult(m).kcal || 0), 0), now = nowHM();
        lines.push(tk ? `Today so far: about ${tk} kcal. A rough estimate, only for foods I recognise, scaled by how full you felt.` : 'Today so far: nothing with a calorie estimate yet.');
        const days = [today, SB.addDays(today, -1)].map(d => ({ d, c: SB.dayCalorieCheck(meals, d, today, now) })).filter(x => x.c.verdict !== 'none');
        days.forEach(({ d, c }) => lines.push(h('p', { class: 'sub cal-verdict v-' + c.verdict, id: 'cal-' + (d === today ? 'today' : 'yesterday') }, h('b', {}, d === today ? 'Today: ' : 'Yesterday: '), CAL_TEXT[c.verdict](c))));
        if (SB.lowCalorieRun(meals, today, now) >= 3) lines.push(h('p', { class: 'sub cal-verdict v-low', id: 'cal-run' }, 'Three days in a row look low. If that is real and not just unlogged food, please talk to a doctor or dietitian. Do not try to eat less to hit a number.'));
      }
      card.append(h('div', { class: 'food-monitor' }, ...lines.map(t => typeof t === 'string' ? h('p', { class: 'sub' }, t) : t),
        o.rate && p.week >= 3 ? h('div', { class: 'qbar', role: 'img', 'aria-label': 'Good, okay and treat meals this week' }, ['good', 'okay', 'treat'].map(k => p.counts[k] ? h('span', { class: 'q-' + k, style: { flex: String(p.counts[k]) } }) : null)) : null));
    }
    const days = Array.from({ length: 6 }, (_, i) => SB.addDays(today, -(i + 1))).filter(d => SB.mealsOn(meals, d).length);
    if (days.length) card.append(h('details', { class: 'earlier' }, h('summary', {}, `Earlier this week (${days.length} ${days.length === 1 ? 'day' : 'days'})`),
      days.map(d => h('div', { class: 'day-block' }, h('div', { class: 'day-head' }, SB.ui.fmtDay(d)), SB.mealsOn(meals, d).map(row)))));
    card.append(h('p', { class: 'sub', style: { marginTop: '10px' } }, 'A record of what and when, so you can spot patterns. Ratings and calories are optional, in Settings. Private: never sent to AI.'));
    return card;
  };

  v.mealCountToday = () => SB.mealsOn(app.S.meals || [], app.today()).filter(m => m.how !== 'skipped' && m.type !== 'snack').length;
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;
  const v = SB.v;

  // One tap per drain per day, tap again to undo. Quiet by design: collapsed, no popups, no Bolt, never sent to AI.
  v.toggleDrain = async function (label, preset) {
    const today = app.today(), key = label.trim().toLowerCase();
    const have = SB.drainsOn(app.S.drains, today).find(d => d.label.toLowerCase() === key);
    if (have) { await app.remove('drains', have.id); return; }
    const id = SB.ui.newId('d');
    await app.put('drains', id, { id, date: today, label: label.trim().slice(0, 60), preset: preset || null, createdAt: Date.now() });
  };

  v.drainsCard = function () {
    const S = app.S, today = app.today(), todays = SB.drainsOn(S.drains, today);
    const pats = SB.drainPatterns(S.drains, S.checkins, today);
    const open = sessionStorageGet('sb-drains-open') === '1';
    const det = h('details', { class: 'card drains', id: 'drains-card' });
    if (open || todays.length) det.open = true;
    det.addEventListener('toggle', () => sessionStorageSet('sb-drains-open', det.open ? '1' : '0'));
    det.append(h('summary', {}, h('span', { class: 'row', style: { gap: '10px' } }, icon('bolt', 18), h('b', {}, 'What is draining me?'), todays.length ? h('span', { class: 'chip' }, `${todays.length} today`) : h('span', { class: 'sub' }, 'optional'))));
    det.append(h('p', { class: 'sub' }, 'Tap whatever is wearing you down today. Tap again to undo. Patterns show up below, and any repeat offender can become a habit to break.'));
    const chips = h('div', { class: 'kinds', 'aria-label': 'Drains today' });
    const customs = [...new Set(pats.filter(p => !p.id).map(p => p.label).concat(todays.filter(d => !d.preset).map(d => d.label)))];
    const all = SB.DRAINS.map(d => ({ label: d.label, id: d.id })).concat(customs.map(l => ({ label: l, id: null })));
    all.forEach(d => { const on = todays.some(t => t.label.toLowerCase() === d.label.toLowerCase());
      chips.append(h('button', { type: 'button', class: 'kind small' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', onclick: () => v.toggleDrain(d.label, d.id) }, on ? icon('check', 14) : null, d.label)); });
    const own = h('input', { type: 'text', maxlength: 60, placeholder: 'Something else', 'aria-label': 'Add your own drain' });
    const addOwn = async () => { const t = own.value.trim(); if (!t) return; own.value = ''; await v.toggleDrain(t, null); };
    own.addEventListener('keydown', e => { if (e.key === 'Enter') addOwn(); });
    det.append(chips, h('div', { class: 'row', style: { marginTop: '10px' } }, own, h('button', { class: 'btn small plain', onclick: addOwn, 'aria-label': 'Add drain' }, icon('plus', 14), 'Add')));
    if (pats.length) {
      det.append(h('h4', { style: { margin: '14px 0 6px' } }, 'Last 14 days'));
      pats.slice(0, 4).forEach(p => {
        const habit = (SB.DRAINS.find(d => d.id === p.id) || {}).habit || `Less of this: ${p.label.toLowerCase()}`;
        det.append(h('div', { class: 'drain-row' }, h('div', { class: 'meal-main' }, h('b', {}, p.label), h('span', { class: 'sub' }, `${p.days} ${p.days === 1 ? 'day' : 'days'}` + (p.avgOn !== null ? `. Energy averaged ${p.avgOn} on those days, ${p.avgOff} on others.` : ''))),
          p.days >= 2 ? h('button', { class: 'btn small plain', onclick: () => v.habitSheet(null, { name: habit, kind: 'break', area: 'mental' }) }, icon('x', 14), 'Break it') : null));
      });
      det.append(h('p', { class: 'sub', style: { marginTop: '8px' } }, 'These tend to go together with low energy. They do not prove a cause. Private: never sent to AI.'));
    }
    return det;
  };

  // sessionStorage can throw in some contexts, and the preview may not keep it.
  function sessionStorageGet(k) { try { return g.sessionStorage.getItem(k); } catch (e) { return null; } }
  function sessionStorageSet(k, val) { try { g.sessionStorage.setItem(k, val); } catch (e) { /* ignore */ } }
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;
  const v = SB.v;

  // Screen time is typed in by hand: a web page cannot read the phone's own totals. One number a day is enough to see a pattern.
  v.screenCard = function () {
    const S = app.S, today = app.today(), c = v.checkin(today), cur = c && Number.isFinite(c.screenH) ? c.screenH : null;
    const st = SB.screenStats(S.checkins, today);
    const days = Array.from({ length: 7 }, (_, i) => SB.addDays(today, i - 6));
    const bars = h('div', { class: 'bars', role: 'img', 'aria-label': 'Screen hours over the last 7 days' }, days.map(d => {
      const x = (v.checkin(d) || {}).screenH, hasV = Number.isFinite(x);
      return h('div', { title: SB.ui.fmtDay(d) + (hasV ? ` ${x} h` : ''), style: { height: hasV ? Math.max(6, Math.min(100, x / 12 * 100)) + '%' : '6%', background: hasV ? (x >= st.threshold ? '#C4861A' : 'var(--accent)') : 'var(--surface-2)' } });
    }));
    const lines = [st.avg7 === null ? 'Add today\'s number and your weekly average shows up here.' : `Average ${st.avg7} h a day over ${st.days7} logged ${st.days7 === 1 ? 'day' : 'days'}.`];
    if (st.heavyE !== null) lines.push(`On days with ${st.threshold} h or more, your energy averaged ${st.heavyE}. On lighter days it averaged ${st.lightE}. These tend to go together, which is not proof of a cause.`);
    const bedBox = h('input', { type: 'checkbox', class: 'check', checked: !!(c && c.phoneInBed), 'aria-label': 'Phone in bed last night', onchange: ev => v.updateCheckin({ phoneInBed: ev.target.checked }) });
    return h('div', { class: 'card', id: 'screen-card' },
      h('div', { class: 'row between' }, h('div', { class: 'row' }, icon('phone', 20), h('h3', { style: { margin: 0 } }, 'Screen time')), h('span', { class: 'sub' }, 'optional')),
      h('div', { class: 'row between', style: { margin: '10px 0' } }, h('div', { style: { width: '190px' } }, SB.ui.stepper(cur, { step: 0.5, min: 0, max: 18, unit: ' h', digits: 1, start: 4 }, n => v.updateCheckin({ screenH: n }))),
        h('span', { class: 'sub' }, 'Total for today')),
      h('label', { class: 'task', style: { borderBottom: 'none', padding: '4px 0' } }, bedBox, h('div', { class: 'grow t-title' }, 'I scrolled in bed last night')),
      bars, h('div', { class: 'sub', style: { marginTop: '6px' } }, lines.join(' ')),
      h('p', { class: 'sub', style: { marginTop: '6px' } }, 'Where to find the number: iPhone, Settings, Screen Time. Android, Settings, Digital Wellbeing. Private: never sent to AI.'));
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;
  const v = SB.v;

  const fmt = n => Number(n).toLocaleString('en-US');
  const goalOf = () => { const c = app.cfg(); return Number.isFinite(c.stepGoal) ? c.stepGoal : SB.DEFAULT_STEP_GOAL; };

  // Sets today's total. Crossing the goal is the one moment Bolt cheers; nothing else about steps is ever flagged.
  v.setSteps = async function (n) {
    const before = SB.stepStats(app.S.checkins, app.today(), goalOf()).today, goal = goalOf();
    const next = n === null ? null : Math.max(0, Math.min(99999, Math.round(n)));
    await v.updateCheckin({ steps: next });
    if (next !== null && before < goal && next >= goal) app.bolt.react('steps-goal');
  };

  // Steps are typed in or added in chunks: a web page cannot read the phone's step counter.
  v.stepsCard = function () {
    const S = app.S, today = app.today(), goal = goalOf(), st = SB.stepStats(S.checkins, today, goal);
    const input = h('input', { type: 'number', inputmode: 'numeric', min: 0, max: 99999, step: 1, placeholder: 'Total from your phone', 'aria-label': 'Set total steps' });
    const setTotal = () => { const n = Number(input.value); if (input.value === '' || !Number.isFinite(n) || n < 0) { input.focus(); return; } input.value = ''; v.setSteps(n); };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') setTotal(); });
    const bars = h('div', { class: 'bars', role: 'img', 'aria-label': 'Steps over the last 7 days' }, st.week.map(d => {
      const has = d.steps !== null && d.steps > 0;
      return h('div', { title: SB.ui.fmtDay(d.date) + (has ? ` ${fmt(d.steps)} steps` : ''), style: { height: has ? Math.max(6, Math.min(100, d.steps / (goal * 1.5) * 100)) + '%' : '6%', background: has ? (d.steps >= goal ? 'var(--good)' : 'var(--accent)') : 'var(--surface-2)' } });
    }));
    const lines = [st.avg7 === null ? 'Log today\'s steps and your weekly picture shows up here.' : `Average ${fmt(st.avg7)} steps over ${st.loggedDays} logged ${st.loggedDays === 1 ? 'day' : 'days'}. Best day ${fmt(st.best)}. Goal reached on ${st.daysHit} ${st.daysHit === 1 ? 'day' : 'days'}.`];
    return h('div', { class: 'card', id: 'steps-card' },
      h('div', { class: 'row between' }, h('div', { class: 'row' }, icon('mountain', 20), h('h3', { style: { margin: 0 } }, 'Steps')), h('span', { class: 'sub' }, `goal ${fmt(goal)}`)),
      h('div', { class: 'steps-now' }, h('b', { id: 'steps-today' }, fmt(st.today)), h('span', { class: 'sub' }, st.today >= goal ? 'goal reached today' : `${fmt(goal - st.today)} to go`)),
      h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': goal, 'aria-valuenow': Math.min(st.today, goal), 'aria-label': 'Steps today' }, h('span', { style: { width: st.pct + '%' } })),
      h('div', { class: 'kinds', style: { margin: '12px 0' } }, [500, 1000, 2500].map(n => h('button', { type: 'button', class: 'kind small', onclick: () => v.setSteps(st.today + n) }, icon('plus', 14), fmt(n)))),
      h('div', { class: 'row' }, input, h('button', { class: 'btn small', onclick: setTotal }, 'Set'), st.today > 0 ? h('button', { class: 'btn small plain', onclick: () => v.setSteps(null), 'aria-label': 'Reset today' }, 'Reset') : null),
      h('div', { style: { marginTop: '12px' } }, bars), h('div', { class: 'sub', style: { marginTop: '6px' } }, lines.join(' ')),
      h('p', { class: 'sub', style: { marginTop: '6px' } }, 'Starts fresh every day. Past days are saved in your history. Read the total from iPhone Health, Google Fit or Samsung Health. Private: never sent to AI.'));
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;
  const v = SB.v;
  const NS = 'http://www.w3.org/2000/svg';

  const goalOf = () => { const c = app.cfg(); return Number.isFinite(c.waterGoal) ? c.waterGoal : SB.DEFAULT_WATER_GOAL; };
  const el = (tag, attrs, ...kids) => { const n = document.createElementNS(NS, tag); Object.entries(attrs || {}).forEach(([k, val]) => n.setAttribute(k, val)); kids.forEach(k => n.appendChild(k)); return n; };

  // One glass: an outline with water rising inside it. A small wave drifts along the top of the water.
  let uid = 0;
  function glass(full) {
    const id = 'gl' + (++uid), lvl = full ? 0 : 50;
    const svg = el('svg', { viewBox: '0 0 40 56', width: '100%', 'aria-hidden': 'true', focusable: 'false' },
      el('defs', {}, el('clipPath', { id }, el('path', { d: 'M6 6h28l-3.2 44a3 3 0 01-3 2.7H12.2a3 3 0 01-3-2.7z' }))),
      el('g', { 'clip-path': `url(#${id})` },
        el('rect', { x: 0, y: 0, width: 40, height: 56, fill: 'rgba(43,149,201,.08)' }),
        el('g', { class: 'water-lvl', style: `transform:translateY(${lvl}px)` },
          el('rect', { x: 0, y: 14, width: 40, height: 60, fill: '#2B95C9' }),
          el('path', { class: 'water-wave', d: 'M-40 14q10-6 20 0t20 0 20 0 20 0 20 0v6H-40z', fill: '#58B6E3' }))),
      el('path', { d: 'M6 6h28l-3.2 44a3 3 0 01-3 2.7H12.2a3 3 0 01-3-2.7z', fill: 'none', stroke: full ? '#2B95C9' : 'currentColor', 'stroke-width': '2', 'stroke-linejoin': 'round', opacity: full ? 1 : .45 }));
    return svg;
  }

  // Tap glass n to fill up to it. Tap the last full glass again to empty it.
  v.setWater = async function (n) {
    const goal = goalOf(), before = SB.waterStats(app.S.checkins, app.today(), goal).today, next = Math.max(0, Math.min(24, n));
    await v.updateCheckin({ water: next });
    if (before < goal && next >= goal) app.bolt.react('water-goal');
  };

  v.waterCard = function () {
    const goal = goalOf(), st = SB.waterStats(app.S.checkins, app.today(), goal), shown = Math.max(goal, st.today + (st.today >= goal ? 1 : 0));
    const row = h('div', { class: 'glasses', role: 'group', 'aria-label': 'Glasses of water today' });
    for (let i = 1; i <= Math.min(shown, 24); i++) {
      const full = i <= st.today;
      row.append(h('button', { type: 'button', class: 'glass' + (full ? ' full' : '') + (i > goal ? ' extra' : ''), 'aria-pressed': full ? 'true' : 'false', 'aria-label': `Glass ${i}${i > goal ? ' bonus' : ` of ${goal}`}, ${full ? 'full' : 'empty'}`,
        onclick: ev => { const b = ev.currentTarget; if (i > st.today) { b.classList.add('pop'); } v.setWater(i === st.today ? i - 1 : i); } }, glass(full)));
    }
    const dots = h('div', { class: 'wk-dots', role: 'img', 'aria-label': `Water goal reached on ${st.daysHit} of the last 7 days` }, st.week.map(d => h('span', { class: d.hit ? 'on' : '', title: SB.ui.fmtDay(d.date) + ` ${d.glasses} glasses` })));
    return h('div', { class: 'card water-card', id: 'water-card' },
      h('div', { class: 'row between' }, h('div', { class: 'row' }, icon('droplet', 20), h('h3', { style: { margin: 0 } }, 'Water')),
        h('span', { class: 'chip' + (st.hit ? ' q-good' : '') }, st.hit ? 'goal reached' : `${st.today} of ${goal}`)),
      row,
      h('div', { class: 'row between', style: { marginTop: '8px' } }, h('span', { class: 'sub', id: 'water-litres' }, `${st.litres} L so far`),
        h('div', { class: 'row', style: { gap: '8px' } }, st.streak >= 2 ? h('span', { class: 'chip' }, icon('flame', 13), `${st.streak} day streak`) : null, dots)),
      h('p', { class: 'sub', style: { marginTop: '6px' } }, `Tap a glass to fill it, tap the last full one to empty it. One glass is about ${SB.GLASS_ML} ml. Dots show the last 7 days.`));
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;

  const PROMPTS = [
    'What took the most energy today, and what gave me energy?',
    'What am I proud of today, even if it is small?',
    'What is looping in my head, and what is one tiny step on it?',
    'Who made me feel good today? Who do I want to message?',
    'What did my body need today, and did I listen?',
    'What would future-me in December 2027 want me to know tonight?',
    'What am I afraid of right now, and what is the kindest thing I can say to myself about it?',
  ];

  function editorSheet(entry) {
    SB.ui.sheet(SB.ui.fmtDay(entry.id), (body) => {
      const save = SB.ui.debounce(val => app.put('diary', entry.id, { ...entry, kind: 'day', text: val }), 700);
      const ta = h('textarea', { 'aria-label': 'Diary entry', style: { minHeight: '220px' }, oninput: e => save(e.target.value) });
      ta.value = entry.text || '';
      body.append(ta);
    });
  }

  SB.views.diary = function () {
    const S = app.S, today = app.today();
    const root = h('div', { class: 'view' });
    root.append(app.top('Diary'));
    root.append(h('p', { class: 'sub' }, 'Private to you. Your diary is never sent to AI or shown to anyone.'));

    const cur = S.diary.find(d => d.id === today) || { id: today, kind: 'day', text: '', wins: '' };
    const prompt = PROMPTS[SB.ui.hashSeed(today) % PROMPTS.length];
    let pending = {};
    const flush = SB.ui.debounce(() => {
      const p = pending; pending = {};
      app.put('diary', today, { ...(app.S.diary.find(d => d.id === today) || cur), kind: 'day', ...p });
    }, 700);
    const patch = p => { Object.assign(pending, p); flush(); };

    const text = h('textarea', { 'aria-label': 'Today’s entry', placeholder: 'Write whatever comes. No rules.', style: { minHeight: '180px' }, oninput: e => patch({ text: e.target.value }) });
    text.value = cur.text || '';
    const wins = h('textarea', { 'aria-label': 'Today’s wins', placeholder: 'Three tiny wins: 1) 2) 3)', style: { minHeight: '80px' }, oninput: e => patch({ wins: e.target.value }) });
    wins.value = cur.wins || '';
    const mic = SB.extras && SB.extras.micButton ? SB.extras.micButton(text, patch) : null;

    root.append(h('div', { class: 'card' },
      h('div', { class: 'sub' }, SB.ui.fmtDay(today)),
      h('div', { class: 'card tint-yellow', style: { margin: '8px 0', boxShadow: 'none' } }, h('i', {}, 'Tonight’s prompt: ' + prompt)),
      text, mic ? h('div', { style: { marginTop: '8px' } }, mic) : null,
      h('div', { class: 'row', style: { marginTop: '14px', marginBottom: '6px' } }, icon('trophy', 18), h('h3', { style: { margin: 0 } }, 'Wins')), wins));

    const mondayOf = d => { const [y, m, dd] = d.split('-').map(Number); const wd = new Date(Date.UTC(y, m - 1, dd)).getUTCDay(); return SB.addDays(d, -((wd + 6) % 7)); };
    const counts = SB.weekCounts({ tasks: S.tasks, checkins: S.checkins, fun: S.fun }, today);
    const bal = SB.balanceScore(counts);
    const wkId = 'wk-' + mondayOf(today), wk = S.diary.find(x => x.id === wkId);
    const saveWk = SB.ui.debounce(val => app.put('diary', wkId, { kind: 'week', text: val, date: mondayOf(today) }), 700);
    const wta = h('textarea', { 'aria-label': 'Weekly review', placeholder: 'What went well this week? What drained me? One thing to change next week?', oninput: e => saveWk(e.target.value) });
    wta.value = wk ? wk.text || '' : '';
    root.append(h('div', { class: 'card' }, h('h2', {}, 'Weekly review'), h('p', { class: 'sub' }, 'Work-life balance check: ' + bal.advice), wta,
      h('button', { class: 'link', onclick: () => app.go('fun') }, 'See my balance wheel and fun log')));

    const past = S.diary.filter(d => d.kind === 'day' && d.id !== today && (d.text || d.wins)).sort((a, b) => (a.id < b.id ? 1 : -1));
    const list = h('div', { class: 'card' }, h('h3', {}, 'Earlier entries'));
    if (!past.length) list.append(h('div', { class: 'sub' }, 'Nothing yet. Tonight’s entry will be the first.'));
    past.slice(0, 60).forEach(d => list.append(h('button', { class: 'task', style: { width: '100%', background: 'none', border: 'none', borderBottom: '1px solid var(--line)', textAlign: 'left' }, onclick: () => editorSheet(d) },
      h('div', { class: 'grow' }, h('div', { class: 't-title' }, SB.ui.fmtDay(d.id)), h('div', { class: 'sub' }, ((d.text || d.wins || '').split('\n')[0] || '').slice(0, 90))))));
    root.append(list);
    return root;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;

  SB.views.more = function () {
    const root = h('div', { class: 'view' });
    root.append(app.top('Menu', { back: 'home', plain: true }));
    const items = [
      ['bucket', 'globe', 'Life bucket'], ['letters', 'mail', 'My letters'],
      ['pics', 'images', 'Add pictures'], ['dump', 'brain', 'Brain dump'], ['settings', 'sliders', 'Settings'],
    ];
    const go = id => id === 'pics' ? SB.v.addPictures(null) : id === 'dump' ? app.openCapture() : app.go(id);
    root.append(h('div', { class: 'grid2' }, items.map(([id, ico, label]) => h('button', { class: 'menu-item', onclick: () => go(id) }, h('span', { class: 'big' }, icon(ico, 22)), label))));
    return root;
  };

  function seg(options, current, onPick) {
    const el = h('div', { class: 'seg' });
    const draw = cur => el.replaceChildren(...options.map(([k, l, ic]) => h('button', { class: cur === k ? 'on' : '', onclick: () => { draw(k); onPick(k); } }, ic ? icon(ic, 16) : null, l)));
    draw(current);
    return el;
  }

  SB.views.settings = function () {
    const cfg = app.cfg();
    const root = h('div', { class: 'view' });
    root.append(app.header('Settings', 'more'));

    const text = (label, key, extra) => {
      const input = h('input', Object.assign({ type: 'text', value: cfg[key] || '', maxlength: 40, 'aria-label': label }, extra || {}));
      input.addEventListener('change', () => app.saveCfg({ [key]: input.value.trim() || cfg[key] }));
      return SB.ui.field(label, input);
    };
    const classTime = h('input', { type: 'time', value: cfg.classTime || '08:00', 'aria-label': 'First class time' });
    classTime.addEventListener('change', () => { if (classTime.value) app.saveCfg({ classTime: classTime.value }); });

    root.append(h('div', { class: 'card' }, h('h3', {}, 'You'), text('Your name', 'name'), SB.ui.field('First class time on a typical day (for your sleep target)', classTime)));

    root.append(h('div', { class: 'card' }, h('h3', {}, 'Your buddy'), text('Buddy name', 'buddyName'),
      SB.ui.field('How spicy should it get when you slip?', seg([['gentle', 'Gentle', 'feather'], ['medium', 'Medium', 'smile'], ['spicy', 'Spicy', 'flame']], cfg.intensity, k => app.saveCfg({ intensity: k }))),
      SB.ui.field('How chatty should he be?', seg([['always', 'Often'], ['actions', 'On actions'], ['off', 'Quiet'], ['hidden', 'Hide']], cfg.buddyFreq || 'always', k => app.saveCfg({ buddyFreq: k }))),
      h('p', { class: 'sub' }, 'Your buddy teases choices, never you, and stays kind on low-energy days whatever you pick. He waits in the bottom-right corner and talks when you add, tick or log things. Quiet keeps him there without speech.')));

    root.append(h('div', { class: 'card' }, h('h3', {}, 'Daily message voice'),
      seg([['mix', 'Mix', 'shuffle'], ['hype', 'Hype friend', 'party'], ['calm', 'Calm', 'wave'], ['coach', 'Coach', 'dumbbell'], ['warm', 'Warm', 'heart']], cfg.voice, k => app.saveCfg({ voice: k }))));

    const tkNow = Number.isFinite(cfg.targetKg) ? cfg.targetKg : (SB.DEFAULTS && SB.DEFAULTS.targetKg) || null;
    root.append(h('div', { class: 'card' }, h('h3', {}, 'Target weight (optional)'),
      h('p', { class: 'sub' }, 'Used only on the Mood tab. Leave it empty if you would rather not track a target.'),
      h('div', { style: { width: '190px' } }, SB.ui.stepper(tkNow, { step: 0.5, min: 30, max: 200, unit: ' kg', digits: 1, start: 70 }, n => app.saveCfg({ targetKg: n })))));

    root.append(h('div', { class: 'card' }, h('h3', {}, 'Food log'),
      SB.ui.field('Rate each meal as good, okay or treat', seg([['on', 'On'], ['off', 'Off']], cfg.foodRate || 'on', k => app.saveCfg({ foodRate: k }))),
      SB.ui.field('Estimate calories automatically', seg([['off', 'Off'], ['on', 'On']], cfg.foodKcal || 'off', k => app.saveCfg({ foodKcal: k }))),
      SB.ui.field('Let Bolt speak up about patterns', seg([['on', 'On'], ['off', 'Off']], cfg.foodWarn || 'on', k => app.saveCfg({ foodWarn: k }))),
      h('p', { class: 'sub' }, 'Ratings and calories come from a small food list on your device and are rough: right for common foods, a guess for mixed dishes. You can always set your own rating or calories on a meal. One pizza is never flagged. Bolt only speaks up about streaks, such as treats several meals in a row, or skipped meals on more than one day. If numbers ever feel stressful, leave calories off. Your food log never goes to AI.')));

    root.append(h('div', { class: 'card' }, h('h3', {}, 'Daily step goal'),
      h('div', { style: { width: '220px' } }, SB.ui.stepper(Number.isFinite(cfg.stepGoal) ? cfg.stepGoal : SB.DEFAULT_STEP_GOAL, { step: 500, min: 1000, max: 30000, unit: ' steps' }, n => app.saveCfg({ stepGoal: n })))));

    root.append(h('div', { class: 'card' }, h('h3', {}, 'Daily water goal'),
      h('div', { style: { width: '220px' } }, SB.ui.stepper(Number.isFinite(cfg.waterGoal) ? cfg.waterGoal : SB.DEFAULT_WATER_GOAL, { step: 1, min: 4, max: 16, unit: ' glasses' }, n => app.saveCfg({ waterGoal: n })))));

    const cloudMsg = SB.web ? 'Saved to your private Firebase space, synced across your devices, and kept on this device for offline use.' : 'Saved privately to your account and synced across your devices.';
    const status = h('div', { class: 'row', style: { alignItems: 'flex-start' } }, icon(app.mode === 'cloud' ? 'lock' : 'alert', 20), h('span', {}, app.mode === 'cloud' ? cloudMsg : 'Not saving right now. Download a backup below to keep your data.'));
    const file = h('input', { type: 'file', accept: 'application/json,.json', style: { display: 'none' } });
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0]; if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        const n = await app.store.importAll(data);
        SB.ui.toast(`Restored ${n} items.`);
      } catch (e) { SB.ui.toast("That doesn't look like a backup file."); }
    });
    root.append(h('div', { class: 'card tint-yellow' }, h('h3', {}, 'Your data'), status,
      h('div', { class: 'row', style: { flexWrap: 'wrap' } },
        h('button', { class: 'btn', onclick: () => {
          const json = JSON.stringify({ app: 'second-brain-2027', exportedAt: new Date().toISOString(), ...app.store.exportAll() }, null, 2);
          SB.extras.saveFile('second-brain-2027-backup.json', json);
        } }, icon('download', 18), 'Download backup'),
        h('button', { class: 'btn plain', onclick: () => file.click() }, icon('upload', 18), 'Restore from backup'), file),
      h('div', { class: 'row', style: { marginTop: '10px', flexWrap: 'wrap' } }, SB.v.starterCount() ? h('button', { class: 'btn plain', onclick: () => SB.v.clearStarters() }, icon('image', 18), 'Clear starter pictures') : null, SB.SEED.goals.length ? [h('button', { class: 'btn plain', onclick: () => app.seedMissing({}) }, icon('reset', 18), 'Reload my 2027 answers'), h('span', { class: 'sub' }, 'Only adds what is missing. Nothing you changed is overwritten.')] : null),
      SB.extras.installButton(),
      SB.web ? SB.web.accountRow() : null,
      h('p', { class: 'sub' }, 'Optional AI buttons (like "break this goal down") only run when you tap them and show exactly what they will send. Your diary, mood and health entries are never sent.')));
    return root;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;
  const ex = (SB.extras = {});

  // ---- Voice (optional): only where dictation exists. Typing always works. ----
  let micTarget = null, micOnText = null, micWired = false, micBtn = null;
  ex.micButton = function (textarea, onText) {
    const d = app.caps.dictation;
    if (!d) return null;
    if (!micWired) {
      micWired = true;
      d.onFinal(({ text }) => {
        if (!micTarget || !text) return;
        const sep = micTarget.value && !/\s$/.test(micTarget.value) ? ' ' : '';
        micTarget.value += sep + text.trim();
        micTarget.dispatchEvent(new Event('input', { bubbles: true }));
        if (micOnText) micOnText({ text: micTarget.value });
      });
      d.onState(({ state }) => { if (micBtn) { micBtn.dataset.on = state === 'listening' ? '1' : ''; micBtn.replaceChildren(icon(state === 'listening' ? 'stop' : 'mic', 16), state === 'listening' ? 'Stop' : 'Speak'); } });
    }
    const btn = h('button', { class: 'btn small plain', type: 'button', 'aria-label': 'Dictate with your voice' }, icon('mic', 16), 'Speak');
    btn.addEventListener('click', () => {
      micTarget = textarea; micOnText = onText || null; micBtn = btn;
      if (btn.dataset.on === '1') { d.stop().catch(() => {}); return; }
      d.start().catch(e => { if (e && e.code === 'not_granted') btn.remove(); else SB.ui.toast('Voice is not available right now. Typing works too.'); });
    });
    return btn;
  };

  // ---- Save a file: use the platform's save when present, else a normal download. ----
  ex.saveFile = async function (filename, text) {
    const d = app.caps.downloads;
    if (d) {
      try { await d.save({ filename, data: text }); SB.ui.toast('Saved.'); }
      catch (e) { if (!e || e.code !== 'declined') SB.ui.toast("Couldn't save the file here. Try opening the app in a browser."); }
      return;
    }
    SB.ui.download(filename, text);
  };

  // ---- Desktop install (only where the desktop app offers it) ----
  ex.installButton = function () {
    const box = h('div', {});
    const d = app.caps.desktop;
    if (d && d.install && typeof d.install.state === 'function') {
      d.install.state().then(st => {
        if (st === 'available') box.append(h('button', { class: 'btn blue', style: { marginTop: '10px' }, onclick: () => d.install.request() }, 'Install as a desktop app'));
        else if (st === 'installed' && d.install.open) box.append(h('button', { class: 'btn plain', style: { marginTop: '10px' }, onclick: () => d.install.open() }, 'Open desktop app'));
      }).catch(() => {});
    }
    return box;
  };

  // ---- Optional AI: break a goal into steps. Only on tap, shows exactly what is sent. ----
  ex.goalAI = function (goal) {
    const sample = app.caps.sample;
    if (!sample) return null;
    return h('button', { class: 'btn small plain', onclick: () => openGoalAI(goal, sample) }, icon('sparkles', 16), 'Break it down');
  };

  function openGoalAI(goal, sample) {
    SB.ui.sheet('Break this goal into steps', (body, close) => {
      const ms = (goal.milestones || []).map(m => '- ' + m.title).join('\n');
      const payload = `Goal: ${goal.title}\nWhy it matters: ${goal.why || '(not given)'}\nExisting milestones:\n${ms || '(none)'}`;
      const prompt = 'You help a final-year engineering student turn a goal into small concrete tasks. Reply with ONLY a JSON array of 3 to 6 short task titles (each under 90 characters, starting with a verb), no commentary.\n\n' + payload;
      const out = h('div', {});
      body.append(h('p', {}, 'This will be sent to Claude, and nothing else (no diary, mood or health data):'),
        h('pre', { style: { whiteSpace: 'pre-wrap', background: '#fff', border: '3px solid var(--ink)', borderRadius: '14px', padding: '10px', fontSize: '13px' } }, payload),
        h('button', { class: 'btn pink', id: 'ai-go', onclick: async e => {
          e.target.disabled = true; e.target.textContent = 'Thinking…';
          try {
            const arr = await sample.json(prompt, { modelTier: 'quick' });
            const steps = (Array.isArray(arr) ? arr : []).filter(s => typeof s === 'string' && s.trim()).map(s => s.trim().slice(0, 120)).slice(0, 6);
            if (!steps.length) throw { code: 'empty' };
            showSteps(steps);
            e.target.remove();
          } catch (err) {
            e.target.disabled = false; e.target.textContent = 'Try again';
            const code = err && err.code;
            SB.ui.toast(code === 'not_granted' ? 'AI is not enabled for this page.' : code === 'rate_limited' ? 'Slow down a little, then try again.' : "Couldn't get steps this time. Try again.");
          }
        } }, 'Send to Claude'), out);

      function showSteps(steps) {
        const boxes = steps.map(s => ({ s, el: h('input', { type: 'checkbox', class: 'check', checked: true, 'aria-label': s }) }));
        out.replaceChildren(h('h3', { style: { marginTop: '12px' } }, 'Suggested steps'),
          ...boxes.map(b => h('div', { class: 'task' }, b.el, h('div', { class: 'grow t-title' }, b.s))),
          h('button', { class: 'btn green', style: { marginTop: '10px' }, onclick: async () => {
            const chosen = boxes.filter(b => b.el.checked).map(b => b.s);
            for (const title of chosen) {
              const t = SB.sortDump(title, app.today());
              await app.put('tasks', SB.ui.newId('t'), { ...t, area: goal.area, goal: goal.id, deadline: null, done: false, doneAt: null, createdAt: Date.now() });
            }
            SB.ui.toast(`Added ${chosen.length} tasks.`);
            close();
          } }, 'Add selected as tasks'));
      }
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h } = SB.ui;
  const app = SB.app;

  // Bolt lives in the bottom-right corner all the time, bobbing and waving his pom-poms.
  // When she adds, ticks or logs something, a speech bubble pops up from him.
  let el = null, bubble = null, face = null, mood = 'idle', hideTimer = 0, lastShow = 0, lastCheckin = 0, n = 0;
  const reduced = () => g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const freq = () => app.cfg().buddyFreq || 'always';
  const size = () => (g.innerWidth >= 980 ? 96 : 72);

  function draw(m) {
    mood = m;
    face.replaceChildren(SB.ui.robot(m, size()));
    face.classList.remove('hop');
    if (m === 'celebrate' && !reduced()) { void face.offsetWidth; face.classList.add('hop'); }
  }

  function mount() {
    if (el || !document.body) return;
    face = h('div', { class: 'bolt-char', role: 'img', 'aria-label': 'Bolt, your buddy, cheering you on' });
    bubble = h('div', { class: 'bolt-bubble', role: 'status', 'aria-live': 'polite' });
    bubble.addEventListener('click', hide);
    face.addEventListener('click', poke);
    el = h('div', { id: 'bolt', class: 'bolt' }, bubble, face);
    document.body.appendChild(el);
    draw('idle');
  }

  function hide() {
    clearTimeout(hideTimer);
    if (!el) return;
    el.classList.remove('talking');
    if (mood !== 'idle') setTimeout(() => { if (!el.classList.contains('talking')) draw('idle'); }, 260);
  }

  function show(m, text) {
    mount();
    if (!el || freq() === 'hidden') return;
    clearTimeout(hideTimer);
    bubble.replaceChildren(h('b', {}, app.cfg().buddyName), h('span', {}, text));
    el.classList.remove('talking');
    draw(m);
    void el.offsetWidth;
    el.classList.add('talking');
    lastShow = Date.now();
    hideTimer = setTimeout(hide, Math.min(8000, 3600 + text.length * 45));
  }

  function context() {
    const S = app.S, today = app.today(), cfg = app.cfg();
    const ctx = SB.buddyContext({ tasks: S.tasks, checkins: S.checkins, settings: cfg, hour: new Date().getHours() }, today);
    return { ...ctx, intensity: cfg.intensity, name: cfg.buddyName, doneToday: S.tasks.filter(t => t.done && t.doneAt === today).length, seed: Math.floor(Math.random() * 1e6) + (n++) };
  }

  // Tap Bolt himself and he cheers or comments on how you are doing.
  function poke() {
    if (freq() === 'hidden') return;
    const say = SB.buddySay({ ...context() });
    show(say.mood === 'cheer' ? 'celebrate' : say.mood, say.text);
  }

  app.bolt = {
    mount,
    show,
    hide,
    // Called after every paint: keeps him mounted, hidden or shown to match the setting.
    sync() { mount(); if (el) { el.style.display = freq() === 'hidden' ? 'none' : ''; if (mood === 'idle') { const s = face.firstChild; if (s && Number(s.getAttribute('width')) !== size()) draw('idle'); } } },
    // event: task-add, task-done, task-undo, habit-done, habit-undo, checkin, fun, pictures, dump, milestone
    react(event, data) {
      mount();
      if (freq() === 'off' || freq() === 'hidden') return;
      if (event === 'checkin') { if (Date.now() - lastCheckin < 6000) return; lastCheckin = Date.now(); }
      const r = SB.buddyReact(event, { ...context(), ...(data || {}) });
      if (r) show(r.mood, r.text);
    },
  };

  // Now and then, after an ordinary tap, he says something that fits the moment (late night, short sleep, overdue pile, or a cheer).
  document.addEventListener('click', e => {
    if (freq() !== 'always') return;
    const t = e.target;
    if (!t || !t.closest || !t.closest('button, a, [role=tab], .card, .pin, .rcard') || t.closest('#bolt')) return;
    const at = Date.now();
    setTimeout(() => {
      if (lastShow > at - 50 || at - lastShow < 25000) return;
      if (document.querySelector('.overlay') || document.querySelector('input:focus, textarea:focus')) return;
      if (Math.random() > 0.3) return;
      const say = SB.buddySay({ ...context() });
      show(say.mood, say.text);
    }, 380);
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})(typeof globalThis !== 'undefined' ? globalThis : this);

;
(function (g) {
  const SB = g.SB;
  const { h, icon } = SB.ui;
  const app = SB.app;
  const web = (SB.web = { user: null });

  // ---------- install as an app (Chrome, Edge, Android) and hints (iPhone, iPad) ----------
  let deferredInstall = null;
  g.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
  const nav = g.navigator || {};
  const standalone = () => (g.matchMedia && g.matchMedia('(display-mode: standalone)').matches) || nav.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  web.installCap = {
    install: {
      state: async () => (standalone() ? 'installed' : deferredInstall ? 'available' : 'unavailable'),
      request: async () => { if (!deferredInstall) return; deferredInstall.prompt(); try { await deferredInstall.userChoice; } catch (e) { /* closed */ } deferredInstall = null; },
    },
  };
  if (SB.extras && SB.extras.installButton) {
    const orig = SB.extras.installButton;
    SB.extras.installButton = function () {
      const box = orig();
      if (!standalone()) {
        box.append(h('p', { class: 'sub', style: { marginTop: '8px' } }, isIOS
          ? 'To install on iPhone or iPad: tap Share, then Add to Home Screen.'
          : 'To install: use the install icon in your browser address bar, or Add to Home Screen on your phone.'));
      }
      return box;
    };
  }

  // ---------- voice (the browser's own speech recognition, where it exists) ----------
  function makeDictation() {
    const SR = g.SpeechRecognition || g.webkitSpeechRecognition;
    if (!SR) return null;
    let rec = null; const finals = [], states = [];
    const emit = (list, x) => list.forEach(f => { try { f(x); } catch (e) { console.error(e); } });
    return {
      onFinal: f => finals.push(f),
      onState: f => states.push(f),
      async start() {
        rec = new SR(); rec.lang = nav.language || 'en-US'; rec.interimResults = false; rec.continuous = true;
        rec.onstart = () => emit(states, { state: 'listening' });
        rec.onend = () => emit(states, { state: 'idle' });
        rec.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) emit(finals, { text: e.results[i][0].transcript }); };
        rec.onerror = e => { emit(states, { state: 'idle' }); if (e && e.error === 'not-allowed') SB.ui.toast('Microphone permission was declined. Typing works too.'); };
        rec.start();
      },
      async stop() { if (rec) rec.stop(); },
    };
  }

  // ---------- screens shown before the app opens ----------
  const view = () => document.getElementById('view');
  function screen(...kids) {
    document.body.classList.add('signed-out');
    const v = view(); if (!v) return;
    v.replaceChildren(h('div', { class: 'gate' }, h('div', { class: 'gate-card' }, SB.ui.robot('cheer', 92), ...kids)));
  }

  const MESSAGES = {
    'auth/invalid-credential': "That email or password isn't right.",
    'auth/wrong-password': "That email or password isn't right.",
    'auth/user-not-found': "That email or password isn't right.",
    'auth/invalid-email': 'That email address does not look right.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
    'auth/network-request-failed': "Can't reach Firebase. Check your connection and try again.",
    'auth/unauthorized-domain': "This site's address is not authorised in Firebase yet. Add it under Authentication, Settings, Authorized domains.",
    'auth/operation-not-allowed': 'That sign-in method is not switched on in Firebase yet (Authentication, Sign-in method).',
    'auth/user-disabled': 'That account has been disabled.',
  };
  const say = e => MESSAGES[e && e.code] || `Something went wrong (${(e && (e.code || e.message)) || 'unknown'}).`;

  const configOf = () => (g.SB_CONFIG && g.SB_CONFIG.firebase) || {};
  const configured = () => { const c = configOf(); return !!(c.apiKey && c.projectId && c.appId) && !/PASTE|YOUR_|REPLACE/i.test([c.apiKey, c.projectId, c.appId].join(' ')); };

  function showSetup() {
    screen(h('h1', {}, 'One more step'),
      h('p', {}, 'This site is not connected to a Firebase project yet, so there is nowhere private to keep your data.'),
      h('ol', { class: 'gate-steps' },
        h('li', {}, 'Create a free Firebase project and add a web app.'),
        h('li', {}, 'Copy its config into firebase-config.js in this site.'),
        h('li', {}, 'Switch on Google sign-in, publish the security rules, and add this address to Authorized domains.')),
      h('p', { class: 'sub' }, 'The README that came with this site walks through each step.'));
  }

  function showMessage(title, text) { screen(h('h1', {}, title), h('p', {}, text)); }

  // The one place that talks to Firebase sign-in. Resolves with a verified user.
  function signInFlow(FB, auth) {
    return new Promise(resolve => {
      let done = false;
      const proceed = u => { if (done) return; done = true; web.user = u; resolve(u); };

      FB.auth.getRedirectResult(auth).catch(e => { showSignIn(say(e)); });

      function showSignIn(err) {
        const email = h('input', { type: 'email', autocomplete: 'username', 'aria-label': 'Email', placeholder: 'Email', inputmode: 'email' });
        const pass = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Password', placeholder: 'Password' });
        const msg = h('p', { class: 'gate-err', role: 'alert' }, err || '');
        const busy = on => view().querySelectorAll('button').forEach(b => { b.disabled = on; });
        const run = async fn => { msg.textContent = ''; busy(true); try { await fn(); } catch (e) { if (e && e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') msg.textContent = say(e); } finally { busy(false); } };
        const google = () => run(async () => {
          const provider = new FB.auth.GoogleAuthProvider();
          try { await FB.auth.signInWithPopup(auth, provider); }
          catch (e) {
            if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e && e.code)) await FB.auth.signInWithRedirect(auth, provider);
            else throw e;
          }
        });
        const withPassword = () => run(async () => {
          if (!email.value.trim() || !pass.value) { msg.textContent = 'Enter your email and password.'; return; }
          await FB.auth.signInWithEmailAndPassword(auth, email.value.trim(), pass.value);
        });
        const reset = () => run(async () => {
          if (!email.value.trim()) { msg.textContent = 'Type your email above first.'; return; }
          await FB.auth.sendPasswordResetEmail(auth, email.value.trim());
          msg.textContent = 'If that email has an account, a reset link is on its way.';
        });
        const form = h('form', { class: 'gate-form', onsubmit: e => { e.preventDefault(); withPassword(); } }, email, pass,
          h('button', { class: 'btn pink', type: 'submit' }, 'Sign in with email'),
          h('button', { class: 'link', type: 'button', onclick: reset }, 'Forgot your password?'));
        screen(h('h1', {}, 'Your 2027 second brain'),
          h('p', {}, 'Private to you. Sign in to open it on this device.'),
          h('button', { class: 'btn pink', type: 'button', onclick: google }, 'Continue with Google'),
          h('div', { class: 'gate-or' }, h('span', {}, 'or')), form, msg);
      }

      function showVerify(u) {
        const msg = h('p', { class: 'gate-err', role: 'status' });
        let sent = false;
        const send = async () => { try { await FB.auth.sendEmailVerification(u); msg.textContent = 'Verification email sent. Check your inbox and spam folder.'; sent = true; } catch (e) { msg.textContent = say(e); } };
        const check = async () => {
          msg.textContent = '';
          try { await u.reload(); await u.getIdToken(true); } catch (e) { msg.textContent = say(e); return; }
          if (u.emailVerified) proceed(u); else msg.textContent = 'Not verified yet. Click the link in the email first.';
        };
        screen(h('h1', {}, 'Verify your email'),
          h('p', {}, `For your privacy, this app only opens for a verified email. We sent a link to ${u.email}.`),
          h('button', { class: 'btn pink', type: 'button', onclick: check }, 'I have verified it'),
          h('button', { class: 'btn plain', type: 'button', onclick: send }, 'Send the email again'),
          h('button', { class: 'link', type: 'button', onclick: () => FB.auth.signOut(auth) }, 'Use a different account'), msg);
        if (!sent) send();
      }

      showMessage('Opening your second brain…', '');
      FB.auth.onAuthStateChanged(auth, u => {
        if (done) { if (!u) g.location.reload(); return; }
        if (!u) { showSignIn(); return; }
        if (!u.emailVerified) { showVerify(u); return; }
        proceed(u);
      });
    });
  }

  // ---------- Firestore, in the small shape the store expects ----------
  function makeDb(FB, fbApp, uid) {
    const fs = FB.fs;
    let db;
    try { db = fs.initializeFirestore(fbApp, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) }); }
    catch (e) { db = fs.getFirestore(fbApp); }   // private browsing or an old browser: works, just no offline copy
    const flag = 'sb-synced-' + uid;
    const known = () => { try { return g.localStorage.getItem(flag) === '1'; } catch (e) { return false; } };
    const mark = () => { try { g.localStorage.setItem(flag, '1'); } catch (e) { /* ignore */ } };
    let lastToast = 0;
    const failed = e => {
      if (e && e.code === 'permission-denied') { web.denied(); return; }
      if (Date.now() - lastToast > 4000) {
        lastToast = Date.now();
        SB.ui.toast(e && e.code === 'invalid-argument' ? 'That item is too big to save. Try a smaller picture.' : "Couldn't save that. It is kept on this device and will retry.");
      }
    };
    // A device that has synced before holds a full copy, so its cache counts as confirmed (this is what makes offline use work).
    const wrap = snap => ({
      docs: snap.docs.map(d => ({ id: d.id, exists: true, data: () => d.data() })),
      metadata: { fromCache: snap.metadata.fromCache && !known() },
    });
    const colRef = col => fs.collection(db, 'users', uid, col);
    return {
      doc: () => ({
        collection: col => ({
          get: async () => { const s = await fs.getDocs(colRef(col)); if (!s.metadata.fromCache) mark(); return wrap(s); },
          onSnapshot: (cb, errCb) => fs.onSnapshot(colRef(col), { includeMetadataChanges: true },
            s => { if (!s.metadata.fromCache) mark(); cb(wrap(s)); },
            e => { failed(e); if (errCb) errCb(e); }),
          doc: id => ({
            // Resolve as soon as the write is queued on this device, so saving never hangs while offline.
            set: body => { fs.setDoc(fs.doc(db, 'users', uid, col, id), body).catch(failed); return Promise.resolve(); },
            delete: () => { fs.deleteDoc(fs.doc(db, 'users', uid, col, id)).catch(failed); return Promise.resolve(); },
          }),
        }),
      }),
    };
  }

  // ---------- public bits ----------
  web.signOut = async () => {
    try { if (web.FB && web.auth) await web.FB.auth.signOut(web.auth); } catch (e) { /* ignore */ }
    g.location.reload();
  };
  web.accountRow = () => h('div', { class: 'row between', style: { marginTop: '12px', flexWrap: 'wrap', gap: '8px' } },
    h('span', { class: 'sub' }, web.user && web.user.email ? 'Signed in as ' + web.user.email : 'Signed in'),
    h('button', { class: 'btn plain', onclick: web.signOut }, icon('lock', 16), 'Sign out'));
  web.denied = () => {
    if (document.getElementById('denied')) return;
    document.body.appendChild(h('div', { id: 'denied', class: 'gate gate-overlay' }, h('div', { class: 'gate-card' }, SB.ui.robot('nudge', 92),
      h('h1', {}, "This account can't open the data"),
      h('p', {}, web.user && web.user.email ? `${web.user.email} could not open its data. The Firebase rules may not be published yet.` : 'Firebase refused access.'),
      h('p', { class: 'sub' }, 'If you run this app, check that the rules from the README are published in Firebase. Nothing was lost.'),
      h('button', { class: 'btn pink', onclick: web.signOut }, 'Sign out and try another account'))));
  };

  // Home screen card when a signed-in space is empty (first run on a new project).
  web.emptyCard = () => {
    const file = h('input', { type: 'file', accept: 'application/json,.json', style: { display: 'none' } });
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0]; if (!f) return;
      try { const n = await app.store.importAll(JSON.parse(await f.text())); SB.ui.toast(`Restored ${n} items.`); }
      catch (e) { SB.ui.toast("That doesn't look like a backup file."); }
    });
    return h('div', { class: 'card tint-yellow' }, h('h3', {}, 'Welcome. This space is empty.'),
      h('p', {}, 'If you already use the Claude version, open Settings there, choose Download backup, then restore that file here. Your goals, pictures, diary and habits come across as they were.'),
      h('div', { class: 'row', style: { flexWrap: 'wrap' } },
        h('button', { class: 'btn pink', onclick: () => file.click() }, icon('upload', 18), 'Restore from backup'), file,
        h('button', { class: 'btn plain', onclick: () => app.go('goals') }, icon('target', 18), 'Start fresh')));
  };

  SB.webPlatform = async function () {
    const caps = { desktop: web.installCap };
    const dict = makeDictation(); if (dict) caps.dictation = dict;
    if (!configured()) { showSetup(); await new Promise(() => {}); }
    const FB = g.SBFirebase;
    if (!FB) { showMessage('Could not open', 'The sign-in files did not load. Check your connection and reload.'); await new Promise(() => {}); }
    web.FB = FB;
    const fbApp = FB.app.initializeApp(configOf());
    const auth = FB.auth.getAuth(fbApp); web.auth = auth;
    const user = await signInFlow(FB, auth);
    document.body.classList.remove('signed-out');
    return { db: makeDb(FB, fbApp, user.uid), uid: user.uid, caps };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

;SB.app.boot();
