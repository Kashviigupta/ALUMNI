// Deterministic seed data generator for Alumniverse.
// Produces three branded institutions with students, alumni, faculty, Q&A, jobs, events, projects...
import { hashPassword } from './auth.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CITIES = {
  Pune: [18.52, 73.86, 'India'], Mumbai: [19.07, 72.88, 'India'], Bengaluru: [12.97, 77.59, 'India'],
  Hyderabad: [17.38, 78.48, 'India'], Delhi: [28.61, 77.21, 'India'], Chennai: [13.08, 80.27, 'India'],
  Dubai: [25.2, 55.27, 'UAE'], 'San Francisco': [37.77, -122.42, 'USA'], Seattle: [47.61, -122.33, 'USA'],
  London: [51.5, -0.12, 'UK'], Singapore: [1.35, 103.82, 'Singapore'], Toronto: [43.65, -79.38, 'Canada'],
  Berlin: [52.52, 13.4, 'Germany'], Sydney: [-33.86, 151.2, 'Australia'], Jaipur: [26.91, 75.78, 'India'],
  Nagpur: [21.14, 79.08, 'India'],
};

const FIRST = ['Aarav','Anaya','Vihaan','Diya','Arjun','Isha','Kabir','Meera','Rohan','Saanvi','Aditya','Kavya','Neha','Rahul','Priya','Siddharth','Tanvi','Varun','Ritika','Karan','Sneha','Manav','Pooja','Yash','Ananya','Harsh','Nisha','Dev','Shreya','Ishaan','Aditi','Nikhil','Riya','Omkar','Pallavi','Tushar','Mansi','Gaurav','Simran','Akash','Lakshmi','Farhan','Zoya','Imran','Sana','Jasleen','Gurpreet','Thomas','Joseph','Ashwin'];
const LAST = ['Sharma','Verma','Patil','Kulkarni','Deshmukh','Iyer','Nair','Reddy','Gupta','Mehta','Joshi','Singh','Kapoor','Bhatt','Menon','Rao','Chatterjee','Banerjee','Khan','Shaikh','Pillai','Jain','Agarwal','Malhotra','Saxena','Yadav','Thakur','More','Gokhale','Dsouza'];

export const BRANCHES = ['CSE', 'IT', 'AI & DS', 'ECE', 'Mechanical', 'Civil'];
const CLUSTERS = {
  swe: { label: 'Software Engineer at a product company', skills: ['System Design', 'DSA', 'React', 'Node.js', 'Java', 'Go', 'Cloud'], tags: ['dsa', 'intern', 'oss', 'project', 'mock'] },
  data: { label: 'Data Scientist / ML Engineer', skills: ['Python', 'Machine Learning', 'SQL', 'Statistics', 'PyTorch', 'MLOps'], tags: ['python', 'kaggle', 'intern', 'project', 'paper'] },
  higher: { label: 'MS / PhD abroad', skills: ['GRE', 'Research', 'SOP Writing', 'Python', 'Statistics'], tags: ['gre', 'research', 'sop', 'paper', 'scholar'] },
  startup: { label: 'Startup founder', skills: ['Product', 'Fundraising', 'Growth', 'Design', 'Sales'], tags: ['hackathon', 'mvp', 'pitch', 'intern', 'funding'] },
  core: { label: 'Core engineering leader', skills: ['CAD', 'Robotics', 'Embedded', 'Thermal', 'Project Management'], tags: ['gate', 'intern', 'project', 'cert', 'mock'] },
  govt: { label: 'PSU / UPSC / civil services', skills: ['GATE', 'UPSC', 'Policy', 'Structures', 'Aptitude'], tags: ['gate', 'upsc', 'mock', 'cert', 'intern'] },
};
export const CLUSTER_LABELS = Object.fromEntries(Object.entries(CLUSTERS).map(([k, v]) => [k, v.label]));

// Roadmap blueprint per cluster: semester-wise milestones tied to tags found in alumni career data.
export const ROADMAP = {
  swe: [
    { sem: 1, title: 'Build strong programming fundamentals', tag: 'dsa', resource: 'C/Java basics + 50 easy problems' },
    { sem: 2, title: 'Start DSA practice and a first project', tag: 'project', resource: 'Weekly contest habit; one GitHub project' },
    { sem: 4, title: 'Contribute to open source or a club project', tag: 'oss', resource: 'Good-first-issue labels; campus dev club' },
    { sem: 5, title: 'Summer internship at a product team', tag: 'intern', resource: 'Referral via alumni; resume review' },
    { sem: 6, title: 'System design basics and mock interviews', tag: 'mock', resource: 'Alumni mock interview drive' },
    { sem: 7, title: 'Placement season: company-wise prep', tag: 'dsa', resource: 'Placement War Room experiences' },
  ],
  data: [
    { sem: 2, title: 'Learn Python, statistics and SQL', tag: 'python', resource: 'Python + NumPy/Pandas + SQL joins' },
    { sem: 3, title: 'Complete an end-to-end ML project', tag: 'project', resource: 'Public dataset, deployed demo' },
    { sem: 4, title: 'Compete on Kaggle / hackathons', tag: 'kaggle', resource: 'Team up with seniors' },
    { sem: 5, title: 'Data / ML internship', tag: 'intern', resource: 'Alumni referral + portfolio' },
    { sem: 6, title: 'Publish or present a paper or case study', tag: 'paper', resource: 'Faculty guide + alumni reviewer' },
    { sem: 7, title: 'Specialise and prepare for interviews', tag: 'dsa', resource: 'ML system design questions' },
  ],
  higher: [
    { sem: 2, title: 'Pick target field and start research exposure', tag: 'research', resource: 'Meet a faculty guide' },
    { sem: 4, title: 'Research project with a faculty guide', tag: 'research', resource: 'Summer research programme' },
    { sem: 5, title: 'Prepare GRE / English test', tag: 'gre', resource: '3-month study plan from seniors' },
    { sem: 6, title: 'Write a research paper or strong thesis', tag: 'paper', resource: 'Faculty co-guidance' },
    { sem: 7, title: 'Statement of purpose and recommendations', tag: 'sop', resource: 'SOP review by alumni abroad' },
    { sem: 8, title: 'Apply for scholarships and funding', tag: 'scholar', resource: 'Higher Studies & Abroad Desk' },
  ],
  startup: [
    { sem: 2, title: 'Join a hackathon and form a team', tag: 'hackathon', resource: 'Incubation cell events' },
    { sem: 3, title: 'Ship an MVP to real users', tag: 'mvp', resource: 'Alumni founders as advisors' },
    { sem: 4, title: 'Intern at an early-stage startup', tag: 'intern', resource: 'Startup & Incubation Corner' },
    { sem: 5, title: 'Pitch to alumni founders and angels', tag: 'pitch', resource: 'Monthly pitch night' },
    { sem: 6, title: 'Apply for incubation and seed funding', tag: 'funding', resource: 'College angel network' },
  ],
  core: [
    { sem: 2, title: 'Master core subjects and CAD tools', tag: 'cert', resource: 'SolidWorks / MATLAB certification' },
    { sem: 4, title: 'Hands-on project in a student team', tag: 'project', resource: 'Formula student / robotics club' },
    { sem: 5, title: 'Core industry internship', tag: 'intern', resource: 'Alumni plant visits' },
    { sem: 6, title: 'GATE preparation or core placement prep', tag: 'gate', resource: 'Alumni GATE toppers' },
    { sem: 7, title: 'Mock technical interviews', tag: 'mock', resource: 'Mock interview pool' },
  ],
  govt: [
    { sem: 2, title: 'Decide between GATE/PSU and UPSC tracks', tag: 'cert', resource: 'Career services desk' },
    { sem: 4, title: 'Start structured GATE / UPSC prep', tag: 'gate', resource: 'Alumni study plans' },
    { sem: 5, title: 'Internship in a public-sector organisation', tag: 'intern', resource: 'PSU alumni referrals' },
    { sem: 6, title: 'Take full-length mock tests', tag: 'mock', resource: 'Weekly mock series' },
    { sem: 7, title: 'UPSC prelims / PSU applications', tag: 'upsc', resource: 'Alumni who cleared' },
  ],
};

const COMPANIES = {
  swe: ['Google', 'Microsoft', 'Atlassian', 'Flipkart', 'Razorpay', 'Adobe', 'Uber', 'Amazon', 'Zerodha', 'Postman'],
  data: ['Swiggy', 'Mu Sigma', 'Fractal', 'Amazon', 'Meesho', 'PhonePe', 'NVIDIA', 'Sarvam AI', 'Walmart Labs'],
  higher: ['Carnegie Mellon', 'Georgia Tech', 'TU Munich', 'University of Toronto', 'Stanford', 'ETH Zurich', 'NUS'],
  startup: ['Stealth Startup', 'Krishi Labs', 'Neon Pay', 'GreenGrid', 'LoopCare', 'Cartly'],
  core: ['Tata Motors', 'L&T', 'Bosch', 'Siemens', 'ISRO', 'Bajaj Auto', 'Mahindra', 'Ather Energy'],
  govt: ['ONGC', 'NTPC', 'Indian Railways', 'IAS - Maharashtra Cadre', 'BHEL', 'PWD'],
};
const TITLES = {
  swe: ['Software Engineer', 'Senior Software Engineer', 'Staff Engineer', 'Engineering Manager'],
  data: ['Data Analyst', 'Data Scientist', 'Senior ML Engineer', 'Head of Data'],
  higher: ['MS Student', 'Research Assistant', 'PhD Researcher', 'Research Scientist'],
  startup: ['Co-founder', 'Founder & CEO', 'Founder & CEO', 'Serial Founder'],
  core: ['Graduate Engineer Trainee', 'Design Engineer', 'Senior Engineer', 'Plant Head'],
  govt: ['Probationer Officer', 'Assistant Engineer', 'Deputy Director', 'Director'],
};
const BACKGROUNDS = ['First-generation learner', 'Hindi-medium schooling', 'Tier-2 city', 'Career switch', 'Scholarship student', 'Rural background', 'Hostel life', 'Late bloomer'];
const HELP = ['Answer questions', 'Mentor', 'Review resumes', 'Mock interviews', 'Guest lecture', 'Post jobs', 'Refer candidates', '15-min calls'];

const INSTITUTIONS = [
  { slug: 'aurora', name: 'Aurora Institute of Technology', short: 'Aurora', tagline: 'Where curiosity meets the cosmos', city: 'Pune', emailDomain: 'aurora.edu', colors: { brand: '#8b5cf6', brand2: '#22d3ee' }, glyph: 'A', founded: 1994 },
  { slug: 'meridian', name: 'Meridian University', short: 'Meridian', tagline: 'Lines of longitude, lifelines of learning', city: 'Bengaluru', emailDomain: 'meridian.edu', colors: { brand: '#f59e0b', brand2: '#f43f5e' }, glyph: 'M', founded: 1987 },
  { slug: 'northgate', name: 'Northgate College of Engineering', short: 'Northgate', tagline: 'Build the north star', city: 'Delhi', emailDomain: 'northgate.edu', colors: { brand: '#10b981', brand2: '#3b82f6' }, glyph: 'N', founded: 2001 },
];

export function seedDatabase() {
  const db = {
    meta: { version: 1, seededAt: new Date().toISOString() },
    institutions: [], users: [], questions: [], jobs: [], applications: [], events: [], rsvps: [],
    projects: [], facultyRequests: [], mentorships: [], slots: [], messages: [], groups: [],
    posts: [], announcements: [], thanks: [], audit: [], progress: [], reports: [], pledges: [],
  };
  let uid = 1; const id = (p) => `${p}${uid++}`;
  const demoHash = hashPassword('alumni123');
  const now = Date.now(); const DAY = 86400000;

  INSTITUTIONS.forEach((inst, ii) => {
    const R = rng(1000 + ii * 77);
    const pick = (a) => a[Math.floor(R() * a.length)];
    const chance = (p) => R() < p;
    const institution = { id: id('i'), ...inst, createdAt: new Date(now - 800 * DAY).toISOString(), logo: null, theme: 'dark' };
    db.institutions.push(institution);
    const iid = institution.id;
    const used = new Set();
    const mkName = () => { for (;;) { const n = `${pick(FIRST)} ${pick(LAST)}`; if (!used.has(n)) { used.add(n); return n; } } };
    const emailOf = (n, extra = '') => `${n.toLowerCase().replace(/[^a-z]+/g, '.')}${extra}@${inst.emailDomain}`;
    const mkBackground = () => { const k = chance(0.5) ? 2 : chance(0.5) ? 1 : 0; const out = new Set(); while (out.size < k) out.add(pick(BACKGROUNDS)); return [...out]; };
    const branchCluster = (b) => {
      const table = { CSE: ['swe', 'swe', 'data', 'higher', 'startup'], IT: ['swe', 'swe', 'data', 'startup'], 'AI & DS': ['data', 'data', 'higher', 'swe', 'startup'], ECE: ['core', 'swe', 'higher', 'data'], Mechanical: ['core', 'core', 'govt', 'higher', 'startup'], Civil: ['govt', 'core', 'higher', 'startup'] };
      return pick(table[b]);
    };

    // Admin + demo accounts
    const mkUser = (o) => { const u = { id: id('u'), instId: iid, passwordHash: demoHash, verified: true, createdAt: new Date(now - R() * 600 * DAY).toISOString(), lastActive: now - R() * 20 * DAY, avatarHue: Math.floor(R() * 360), consent: { directory: true, contact: false, newsletter: true }, ...o }; db.users.push(u); return u; };
    mkUser({ role: 'admin', name: `${inst.short} Alumni Cell`, email: `admin@${inst.emailDomain}`, demo: true, title: 'Alumni Relations Office', city: inst.city, branch: '-' });

    // Alumni
    const alumni = [];
    const N_ALUMNI = 46;
    for (let k = 0; k < N_ALUMNI; k++) {
      const name = k === 0 ? 'Meera Kulkarni' : mkName();
      const branch = k === 0 ? 'CSE' : pick(BRANCHES);
      const cluster = k === 0 ? 'swe' : branchCluster(branch);
      const batch = k === 0 ? 2012 : 2004 + Math.floor(R() * 21);
      const cityName = k === 0 ? 'Bengaluru' : pick(Object.keys(CITIES));
      const [lat, lon, country] = CITIES[cityName];
      const c = CLUSTERS[cluster];
      const tagSet = c.tags.filter(() => chance(0.7));
      const years = 2026 - batch;
      const tt = TITLES[cluster]; const level = Math.min(tt.length - 1, Math.floor(years / 5));
      const comps = COMPANIES[cluster];
      const first = pick(comps);
      const cur = pick(comps);
      const events = [];
      events.push({ year: batch - 4, type: 'education', title: `B.Tech ${branch}`, org: inst.name, tag: null });
      tagSet.forEach((t, x) => events.push({ year: batch - 3 + Math.min(3, x), type: t === 'intern' ? 'intern' : 'milestone', title: ({ dsa: 'Competitive programming', intern: 'Summer internship', oss: 'Open-source contributor', project: 'Capstone project', mock: 'Mock interview circuit', python: 'Python & data skills', kaggle: 'Kaggle competitions', paper: 'Published paper', gre: 'GRE / test prep', research: 'Research with faculty', sop: 'Strong SOP', scholar: 'Won scholarship', hackathon: 'Hackathon winner', mvp: 'Shipped an MVP', pitch: 'Pitched to angels', funding: 'Raised seed funding', gate: 'GATE qualified', cert: 'Industry certification', upsc: 'UPSC attempt' })[t] || t, org: t === 'intern' ? first : inst.short, tag: t }));
      if (cluster === 'higher') events.push({ year: batch, type: 'higher', title: 'MS / PhD', org: first, tag: null });
      else events.push({ year: batch, type: 'job', title: tt[0], org: first, tag: null });
      if (years > 3) events.push({ year: batch + 3, type: 'promotion', title: tt[Math.min(1, level)], org: first, tag: null });
      if (years > 6 && chance(0.6)) events.push({ year: batch + 6, type: 'switch', title: tt[Math.min(2, level)], org: cur, tag: null });
      if (years > 11) events.push({ year: batch + 11, type: 'promotion', title: tt[level], org: cur, tag: null });
      events.sort((a, b) => a.year - b.year);
      const lastJob = [...events].reverse().find((e) => ['job', 'promotion', 'switch', 'higher'].includes(e.type)) || events[events.length - 1];
      const skills = [...new Set([pick(c.skills), pick(c.skills), pick(c.skills), pick(c.skills)])];
      const help = [...new Set([pick(HELP), pick(HELP), pick(HELP)])];
      const u = mkUser({
        role: 'alumni', name, email: k === 0 ? `alumni@${inst.emailDomain}` : emailOf(name, String(batch).slice(2)), demo: k === 0,
        branch, batch, cluster, city: cityName, country, lat: lat + (R() - 0.5) * 0.3, lon: lon + (R() - 0.5) * 0.3,
        company: lastJob.org, title: lastJob.title, skills, help, background: mkBackground(),
        hoursPerMonth: pick([1, 2, 2, 3, 4]), hoursUsed: Math.floor(R() * 3), rating: +(4 + R()).toFixed(2), points: Math.floor(R() * 900) + (k === 0 ? 400 : 0), mentored: Math.floor(R() * 14),
        responseRate: Math.round(55 + R() * 45), careerPath: events, verified: k < N_ALUMNI - 4,
        bio: `${lastJob.title} at ${lastJob.org}. ${inst.short} '${String(batch).slice(2)}, ${branch}. Happy to help with ${help[0].toLowerCase()} and ${skills[0]}.`,
      });
      alumni.push(u);
    }

    // Students
    const students = [];
    for (let k = 0; k < 28; k++) {
      const name = k === 0 ? 'Aarav Patil' : mkName();
      const branch = k === 0 ? 'CSE' : pick(BRANCHES);
      const cluster = k === 0 ? 'swe' : branchCluster(branch);
      const year = 1 + Math.floor(R() * 4);
      const c = CLUSTERS[cluster];
      students.push(mkUser({
        role: 'student', name, email: k === 0 ? `student@${inst.emailDomain}` : emailOf(name, 's'), demo: k === 0, branch, year, cluster,
        goal: c.label, interests: [...new Set([pick(c.skills), pick(c.skills), pick(c.skills)])], skills: [pick(c.skills)],
        background: k === 0 ? ['First-generation learner', 'Tier-2 city'] : mkBackground(), city: inst.city, home: pick(['Nagpur', 'Jaipur', 'Pune', 'Delhi', 'Chennai']),
        profileComplete: Math.floor(40 + R() * 60), streak: Math.floor(R() * 12),
      }));
    }

    // Faculty
    const faculty = [];
    ['CSE', 'ECE', 'Mechanical', 'Civil', 'AI & DS'].forEach((b, k) => {
      const name = k === 0 ? 'Dr. Sunita Rao' : `Dr. ${mkName()}`;
      faculty.push(mkUser({ role: 'faculty', name, email: k === 0 ? `faculty@${inst.emailDomain}` : emailOf(name, 'f'), demo: k === 0, branch: b, title: `Professor, ${b}`, city: inst.city, skills: [pick(CLUSTERS.data.skills), pick(CLUSTERS.swe.skills)], coordinator: true }));
    });

    // Office-hour slots (next 10 days) for ~20 alumni
    alumni.filter((a) => a.verified).slice(0, 20).forEach((a) => {
      for (let d = 1; d <= 3; d++) {
        const start = new Date(now + (d * 2 + Math.floor(R() * 2)) * DAY); start.setHours(18 + Math.floor(R() * 3), chance(0.5) ? 0 : 30, 0, 0);
        db.slots.push({ id: id('s'), instId: iid, alumniId: a.id, start: start.getTime(), minutes: chance(0.6) ? 15 : 30, bookedBy: chance(0.15) ? pick(students).id : null, link: `https://meet.example.org/${a.id}-${d}` });
      }
    });

    // Q&A
    const QA = [
      ['placements', 'How should I prepare for placements in third year?', 'Start with a 3-month plan: DSA basics (arrays, strings, trees), 2 projects you can explain deeply, and one mock interview a week. Placement season rewards consistency over cramming. Use the Placement War Room experiences to see what companies actually ask.'],
      ['gate', 'Is GATE worth it if I want a core Mechanical job?', 'Yes if you want PSUs or M.Tech at an IIT. Even for private core jobs, a good GATE score opens doors. Start in sixth semester and use previous-year papers heavily. Do not drop your project work for it.'],
      ['abroad', 'When should I start preparing for MS abroad?', 'Begin research exposure in second year, GRE prep six months before applications, and SOP drafts three months before deadlines. Recommendation letters from faculty who supervised you matter more than a perfect GRE.'],
      ['startups', 'How do I find a co-founder as a student?', 'Hackathons and incubation cell events are the best places. Look for complementary skills and test the relationship by shipping a small MVP together before you commit to anything long term.'],
      ['placements', 'How do I write a resume with no work experience?', 'Lead with projects: problem, what you built, results. One page, no photo, links to GitHub. Ask an alum for a resume review before applications open.'],
      ['upsc', 'Can I prepare for UPSC along with engineering?', 'It is possible with discipline. Build a base in current affairs from second year, choose an optional by sixth semester, and keep a fallback like GATE or campus placement while you prepare.'],
      ['careers', 'How do I switch from core to software?', 'Many alumni did this. Learn Python and DSA basics, build two portfolio projects that apply code to your core domain, and look for roles in domain-heavy software such as simulation, IoT or analytics first.'],
      ['abroad', 'What GRE score do I really need?', 'Targets differ by programme, but a strong research profile often outweighs a few GRE points. Aim for the programme average and spend remaining time on papers, projects and the SOP.'],
      ['placements', 'How do I answer why should we hire you in interviews?', 'Connect one skill, one proof and one benefit to the team. Example: I build reliable APIs, I shipped X used by 200 students, and I can pick up your stack quickly.'],
      ['internships', 'How do I get an internship in first year?', 'Aim for projects and small startups, not big-name tags. Contribute to open source, join club projects, and message alumni with a clear, short ask. The Micro-mentoring slots are perfect for this.'],
    ];
    QA.forEach(([topic, q, a], k) => {
      const asker = pick(students); const ans = alumni.filter((x) => x.verified)[(k * 3) % 30];
      db.questions.push({ id: id('q'), instId: iid, topic, title: q, body: '', authorId: asker.id, createdAt: now - (k + 1) * 2 * DAY, votes: 3 + Math.floor(R() * 20), views: 40 + Math.floor(R() * 300), answers: [{ id: id('a'), authorId: ans.id, body: a, createdAt: now - (k + 1) * 2 * DAY + 3600000, votes: 5 + Math.floor(R() * 25), accepted: true }] });
    });


    // Insights: alumni blogs and quick takes
    const POSTS = [
      ['fintech', 'blog', 'How UPI-style payment rails actually work, in plain language', ['payments', 'upi', 'infrastructure'], 'A payment is just a message that moves a promise between two banks. Once you see it that way, most of fintech stops looking like magic.\n\nWhen you scan a code, your app asks your bank to approve a debit and asks the shop\'s bank to approve a credit. A shared switch in the middle routes those two messages, checks that both sides agree, and keeps a record so neither bank can deny it later. The user sees one tap. Underneath there are around five steps and a few seconds of waiting.\n\nIf you want a career here, learn three things well: how settlement and reconciliation work, how fraud rules are written and tuned, and how to design APIs that stay correct when a network call fails halfway. Interviews for payment teams spend more time on that last point than on anything fancy.'],
      ['ai', 'blog', 'What I wish I knew before my first machine learning job', ['ml', 'career', 'data'], 'My first project failed for a boring reason: we never agreed what "good" meant. The model was fine. The target was not.\n\nBefore training anything, write down the decision the model will change, who acts on it, and what a wrong answer costs. Then build the dumbest baseline you can, a rule or an average, and measure it. Half the time the baseline is good enough, and the other half it gives you a number the fancy model has to beat.\n\nThe skills that carried me were not exotic: clean SQL, careful train and test splits, and writing a one page note that a non-technical manager could act on. Spend your final year on those and one real dataset, not on collecting certificates.'],
      ['cyber', 'blog', 'Five security habits that stop most real-world attacks', ['security', 'basics', 'students'], 'Most breaches I have worked on did not use a clever exploit. They used a reused password, an unpatched server or a convincing email.\n\nHere is the short list. Use a password manager and turn on app-based two-factor everywhere that matters. Patch on a schedule, not when you remember. Give every account the least access it needs, and remove it when the person leaves. Back up what you cannot afford to lose and test the restore at least once. Treat any message that creates urgency as suspicious until you verify it another way.\n\nIf you are a student who wants to get into security, start by breaking things you own: set up a home lab, try a beginner capture-the-flag, and write up what you learned. Hiring managers read those write-ups.'],
      ['markets', 'blog', 'Reading a company\'s numbers without being an accountant', ['investing', 'basics', 'finance'], 'You do not need a finance degree to read a result announcement. You need five lines and a bit of patience.\n\nLook at revenue growth over several years, not one quarter. Check whether profit comes from the main business or a one-off gain. Compare debt to what the company earns each year. See whether cash from operations roughly matches reported profit, since big gaps are a warning. Finally, ask what could make the next three years worse and whether the price already reflects that.\n\nNone of this is advice to buy anything. Markets can stay irrational for a long time, and most people do better with low-cost diversified funds than with picking stocks. Treat this as a way to understand the businesses around you.'],
      ['tech', 'blog', 'Choosing between a startup and a big company for your first job', ['career', 'startups', 'decision'], 'I have worked at both, and the honest answer is that it depends on what you need in the first two years.\n\nBig companies give you structure, mentors, good tooling and a brand that opens doors. You learn how software is built at scale, but your slice of the work is small. Startups give you breadth and speed, and you will own things you are not yet ready for. That is where you learn fastest, and also where a weak manager can hurt you most.\n\nPick by the person you will report to and the problems you will touch, not by the logo. Ask to speak with someone who joined a year ago. If the answers are vague, that tells you something.'],
      ['startups', 'blog', 'Lessons from our first 100 customers', ['founders', 'sales', 'product'], 'We spent months building before talking to anyone. The first twenty conversations changed more than the first six months of code.\n\nTalk to customers before you write features, and ask about their last time they had the problem, not whether they would use your idea. Charge early, even a small amount, because a payment is the only honest signal. Write down every objection and group them weekly. Say no to custom work that only one customer wants.\n\nIf you are a student with an idea, try to sell it to five people before graduation. Whether they pay or not, you will learn more than from another feature.'],
      ['careers', 'blog', 'How to get a reply when you message an alum', ['networking', 'students', 'mentoring'], 'I read every request I get. The ones I answer all do the same three things.\n\nThey are specific: "I am preparing for backend roles and would love your view on my resume" beats "please guide me". They show they did homework by mentioning something from my profile. And they ask for something small and time-boxed, like fifteen minutes or one question.\n\nAfter the call, send a two-line thank-you and tell me what you did with the advice. That one habit is why I still keep in touch with students from years ago.'],
    ];
    const TAKES = [
      ['ai', 'Small models are getting good enough for most business tasks', ['llm', 'cost'], 'In several projects I have seen, a small model fine-tuned on a narrow task beat a huge general one on cost and speed, with similar accuracy. Worth testing before you reach for the biggest option.'],
      ['cyber', 'Phishing is moving from email to messaging apps', ['phishing', 'awareness'], 'Teams that train people on email only are missing where the attempts now arrive. Teach people to verify requests for money or access through a second channel, whatever the app.'],
      ['fintech', 'Reconciliation is the unglamorous skill every payments team needs', ['payments', 'ops'], 'If you can match two messy ledgers and explain every difference, you will be useful on day one at any fintech.'],
      ['markets', 'Index funds are still a sensible default for first-time investors', ['investing', 'basics'], 'Before picking individual stocks, build an emergency fund and learn what an index fund holds. Not advice, just the order I wish I had followed.'],
    ];
    const writers = alumni.filter((x) => x.verified);
    POSTS.forEach(([topic, kind, title, tags, body], k) => {
      const a = writers[(k * 5 + 1) % writers.length];
      db.posts.push({ id: id('p'), instId: iid, authorId: a.id, kind, title, summary: body.replace(/\s+/g, ' ').slice(0, 180) + '...', body, topic, tags, link: '', readMins: Math.max(1, Math.round(body.split(/\s+/).length / 200)), createdAt: now - (k * 0.9 + 0.2) * DAY, likes: [], saves: [], comments: [], views: 30 + Math.floor(R() * 220) });
    });
    TAKES.forEach(([topic, title, tags, body], k) => {
      const a = writers[(k * 7 + 3) % writers.length];
      db.posts.push({ id: id('p'), instId: iid, authorId: a.id, kind: 'take', title, summary: body, body, topic, tags, link: '', readMins: 1, createdAt: now - (k * 0.5 + 0.1) * DAY, likes: [], saves: [], comments: [], views: 20 + Math.floor(R() * 120) });
    });
    db.posts.filter((x) => x.instId === iid).forEach((x) => { const n = 2 + Math.floor(R() * 8); const pool = db.users.filter((u) => u.instId === iid); for (let i = 0; i < n; i++) { const u = pool[Math.floor(R() * pool.length)]; if (!x.likes.includes(u.id)) x.likes.push(u.id); } });

    // Jobs
    const JOBS = [
      ['Software Engineer Intern', 'internship', 'swe', ['React', 'Node.js']], ['Backend Engineer (0-2 yrs)', 'full-time', 'swe', ['Go', 'Cloud']],
      ['ML Engineer Intern', 'internship', 'data', ['Python', 'PyTorch']], ['Graduate Engineer Trainee', 'full-time', 'core', ['CAD', 'Embedded']],
      ['Product Design Intern', 'internship', 'startup', ['Design', 'Product']], ['Data Analyst', 'full-time', 'data', ['SQL', 'Statistics']],
    ];
    JOBS.forEach(([title, type, cl, sk], k) => {
      const poster = alumni.filter((x) => x.cluster === cl && x.verified)[0] || alumni[k];
      db.jobs.push({ id: id('j'), instId: iid, title, type, company: poster.company, city: poster.city, skills: sk, postedBy: poster.id, referral: chance(0.6), createdAt: now - k * 3 * DAY, description: `${poster.company} is hiring from ${inst.short}. Alumni referral available for matched candidates.`, tpLinked: chance(0.5) });
    });

    // Events
    const EVENTS = [
      ['Alumni Talk: Building for a billion users', 'webinar', 6], ['Batch of 2010 Reunion', 'reunion', 18], ['Bengaluru City Meetup', 'meetup', 10],
      ['Mock Interview Drive', 'mock', 4], ['Higher Studies & Abroad Q&A', 'webinar', 12], ['Startup Pitch Night', 'pitch', 24],
    ];
    EVENTS.forEach(([title, kind, d], k) => {
      db.events.push({ id: id('e'), instId: iid, title, kind, start: now + d * DAY, city: kind === 'meetup' ? 'Bengaluru' : 'Online', host: alumni[k].id, capacity: 100 + k * 20, description: `${title} - open to ${inst.short} students, alumni and faculty.`, recording: false });
    });

    // Projects
    const PROJ = [
      ['CampusPulse: real-time crowd analytics', ['Python', 'React', 'MQTT'], 'published'], ['AgroSense: low-cost soil monitoring', ['Embedded', 'IoT'], 'published'],
      ['Sahayak: vernacular study assistant', ['NLP', 'PyTorch'], 'published'], ['GridWise: smart load balancing', ['Python', 'Optimisation'], 'college verified'], ['ShelfLife: food waste marketplace', ['Flutter', 'Firebase'], 'guide approved'],
    ];
    PROJ.forEach(([title, stack, status], k) => {
      const owner = students[k + 1]; const g = faculty[k % faculty.length];
      db.projects.push({ id: id('p'), instId: iid, title, abstract: `${title}. A student-built system with a working demo, built with ${stack.join(', ')}. Looking for mentors and early feedback.`, stack, ownerId: owner.id, team: [owner.id, students[k + 6].id], guideId: g.id, status, badge: status === 'published' ? `${inst.short.slice(0, 3).toUpperCase()}-PRJ-${2026}-${100 + k}` : null, endorsements: status === 'published' ? [{ alumniId: alumni[k + 2].id, skill: stack[0], at: now - k * DAY }] : [], comments: [], seeking: pick(['Mentor', 'Internship', 'Funding', 'Incubation']), pledged: status === 'published' ? Math.floor(R() * 60000) : 0, createdAt: now - (k + 2) * 4 * DAY });
    });

    // Faculty-industry requests
    const FREQ = [['Guest lecture on cloud security', 'lecture'], ['Alumni reviewers for revised syllabus', 'curriculum'], ['Live problem statement for final-year projects', 'project'], ['Industry visit for faculty immersion', 'immersion'], ['Joint research on edge AI', 'research']];
    FREQ.forEach(([title, kind], k) => {
      const f = faculty[k % faculty.length];
      db.facultyRequests.push({ id: id('f'), instId: iid, title, kind, facultyId: f.id, branch: f.branch, description: `${f.name} (${f.branch}) is looking for alumni to support: ${title.toLowerCase()}.`, skills: [pick(CLUSTERS.swe.skills)], status: 'open', responses: k < 2 ? [{ alumniId: alumni[k + 4].id, note: 'Happy to help, available next month.', at: now - DAY }] : [], createdAt: now - k * 5 * DAY });
    });

    // Groups: batches, chapters, circles
    const GROUPS = [['Batch 2010', 'batch'], ['Batch 2018', 'batch'], ['Bengaluru Chapter', 'chapter'], ['Mumbai Chapter', 'chapter'], ['Startup & Incubation Corner', 'circle'], ['Higher Studies & Abroad Desk', 'circle'], ['Placement War Room', 'circle'], ['Women in Tech', 'circle']];
    GROUPS.forEach(([name, kind], k) => {
      const members = [...alumni, ...students].filter(() => chance(0.25)).map((x) => x.id);
      db.groups.push({ id: id('g'), instId: iid, name, kind, members, posts: [{ id: id('gp'), authorId: pick(alumni).id, body: `Welcome to ${name}! Introduce yourself and share one thing you can help with.`, at: now - (k + 1) * DAY }] });
    });

    db.announcements.push({ id: id('n'), instId: iid, title: 'Placement season mentoring cohort opens', body: 'Sign up for the 3-month first-year mentoring cohort and the Placement War Room.', at: now - 2 * DAY, by: 'admin' });

    // Mentorship requests (existing history for demo student)
    const demoStudent = students[0]; const demoAlum = alumni[0];
    db.mentorships.push({ id: id('m'), instId: iid, studentId: demoStudent.id, alumniId: alumni[3].id, kind: 'mentor', message: 'Hi, I am a CSE first-gen student aiming for product companies. Could you guide me on DSA planning?', status: 'accepted', createdAt: now - 5 * DAY, rating: null });
    db.mentorships.push({ id: id('m'), instId: iid, studentId: students[2].id, alumniId: demoAlum.id, kind: 'resume', message: 'Could you review my resume before placements?', status: 'pending', createdAt: now - DAY, rating: null });
    db.mentorships.push({ id: id('m'), instId: iid, studentId: students[3].id, alumniId: demoAlum.id, kind: 'micro', message: 'One question about system design interviews - 15 minutes please.', status: 'pending', createdAt: now - 2 * DAY, rating: null });
    db.messages.push({ id: id('c'), instId: iid, from: alumni[3].id, to: demoStudent.id, body: 'Happy to help. Let us start with a 15-minute call this week.', at: now - 4 * DAY, read: false });

    // Historical completed mentoring (last ~6 months) so analytics reflect real records
    const vAlumni = alumni.filter((a) => a.verified);
    for (let k = 0; k < 60; k++) {
      const a = pick(vAlumni); const st = pick(students);
      db.mentorships.push({ id: id('m'), instId: iid, studentId: st.id, alumniId: a.id, kind: pick(['mentor', 'resume', 'mock', 'micro']), message: 'Completed session (seeded history).', status: 'completed', createdAt: now - Math.floor(R() * 170) * DAY, rating: 3 + Math.floor(R() * 3) });
    }
    for (let k = 0; k < 14; k++) {
      const a = pick(alumni); a.lastActive = now - (chance(0.3) ? 100 + R() * 150 : R() * 25) * DAY;
    }

    // Thanks + recognition
    alumni.slice(0, 8).forEach((a, k) => db.thanks.push({ id: id('t'), instId: iid, alumniId: a.id, fromId: pick(students).id, note: pick(['Your mock interview changed how I prepare.', 'Thank you for the honest resume feedback!', 'The 15-min call cleared months of confusion.']), at: now - k * DAY }));
  });
  return db;
}
