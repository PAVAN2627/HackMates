import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

const HACKATHON_THEMES = [
  'AI / Machine Learning', 'Web Development', 'Mobile Apps',
  'Blockchain / Web3', 'IoT / Hardware', 'Cybersecurity',
  'Data Science', 'Cloud Computing', 'HealthTech', 'FinTech',
  'EdTech', 'AgriTech', 'CleanTech / Sustainability', 'Social Impact',
  'Game Development', 'AR / VR', 'Open Innovation',
  'UI/UX Design', 'DevOps', 'Robotics', 'Space Tech',
  'Smart Cities', 'LegalTech', 'HRTech', 'RetailTech', 'Other',
];

function getFirebaseAdmin() {
  if (getApps().length === 0) {
    const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (rawJson) {
      initializeApp({ credential: cert(JSON.parse(rawJson)) });
    } else {
      const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
      const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
      const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

      if (!projectId || !clientEmail || !privateKey) {
        throw new Error('Missing Firebase Admin credentials (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY)');
      }

      initializeApp({
        credential: cert({ projectId, clientEmail, privateKey }),
      });
    }
  }
  return { db: getFirestore(), auth: getAuth() };
}

async function isAuthorized(req: any, db: FirebaseFirestore.Firestore, auth: ReturnType<typeof getAuth>): Promise<boolean> {
  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return false;

  if (process.env.CRON_SECRET && token === process.env.CRON_SECRET) {
    return true;
  }

  try {
    const decoded = await auth.verifyIdToken(token);
    const userDoc = await db.collection('users').doc(decoded.uid).get();
    return userDoc.exists && userDoc.data()?.isAdmin === true;
  } catch {
    return false;
  }
}

interface SearchItem {
  title: string;
  link: string;
  snippet: string;
  ogImage?: string;
}

async function searchWithSerpApi(apiKey: string): Promise<SearchItem[]> {
  const year = new Date().getFullYear();
  const nextYear = year + 1;
  const queries = [
    `site:devpost.com -inurl:/hackathons -inurl:/software hackathon ${year} OR ${nextYear}`,
    `site:unstop.com/hackathons ${year} OR ${nextYear}`,
    `site:hack2skill.com/hack ${year} OR ${nextYear}`,
    `site:devfolio.co -inurl:devfolio.co/hackathons hackathon ${year} OR ${nextYear}`,
  ];

  const isGenericDirectory = (link: string) => {
    try {
      const u = new URL(link);
      const path = u.pathname.replace(/\/+$/, '');
      if (!path) {
        return ['devpost.com', 'www.devpost.com', 'devfolio.co', 'www.devfolio.co', 'unstop.com', 'www.unstop.com', 'hack2skill.com', 'www.hack2skill.com'].includes(u.hostname);
      }
      return ['/hackathons', '/hackathons/open', '/hackathons/past', '/software'].includes(path);
    } catch {
      return true;
    }
  };

  const perQueryBuckets: SearchItem[][] = [];
  const seenUrls = new Set<string>();

  for (const q of queries) {
    const url = new URL('https://serpapi.com/search.json');
    url.searchParams.set('engine', 'google');
    url.searchParams.set('q', q);
    url.searchParams.set('gl', 'in');
    url.searchParams.set('hl', 'en');
    url.searchParams.set('api_key', apiKey);

    const resp = await fetch(url.toString());
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`SerpApi error (${resp.status}): ${errText}`);
    }

    const data = await resp.json();
    const bucket: SearchItem[] = [];
    for (const item of data.organic_results || []) {
      const link = String(item.link || '').split('#')[0].trim();
      if (!link || seenUrls.has(link) || isGenericDirectory(link)) continue;
      seenUrls.add(link);

      bucket.push({
        title: String(item.title || ''),
        link,
        snippet: String(item.snippet || ''),
        ogImage: String(item.thumbnail || ''),
      });
    }
    perQueryBuckets.push(bucket);
  }

  // Round-robin interleave so every sync gets a balanced mix from Devpost, Unstop, Hack2Skill, and Devfolio
  const results: SearchItem[] = [];
  const maxLen = Math.max(0, ...perQueryBuckets.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) {
    for (const bucket of perQueryBuckets) {
      if (bucket[i]) results.push(bucket[i]);
    }
  }

  return results;
}

async function searchGoogleHackathons(apiKey: string, cx: string): Promise<SearchItem[]> {
  const year = new Date().getFullYear();
  const nextYear = year + 1;
  const queries = [
    `upcoming hackathon registration open ${year} OR ${nextYear}`,
    `upcoming hackathon India ${year} OR ${nextYear}`,
    `online hackathon ${year} OR ${nextYear} prizes register`,
  ];

  const seenUrls = new Set<string>();
  const results: SearchItem[] = [];

  for (const q of queries) {
    const url = new URL('https://www.googleapis.com/customsearch/v1');
    url.searchParams.set('key', apiKey);
    url.searchParams.set('cx', cx);
    url.searchParams.set('q', q);
    url.searchParams.set('num', '10');

    const resp = await fetch(url.toString());
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Google Search API error (${resp.status}): ${errText}`);
    }

    const data = await resp.json();
    for (const item of data.items || []) {
      const link = (item.link || '').split('#')[0].trim();
      if (!link || seenUrls.has(link)) continue;
      seenUrls.add(link);

      const ogImage =
        item.pagemap?.metatags?.[0]?.['og:image'] ||
        item.pagemap?.cse_image?.[0]?.src ||
        '';

      results.push({
        title: item.title || '',
        link,
        snippet: item.snippet || '',
        ogImage,
      });
    }
  }

  return results;
}

async function fetchPageContext(url: string): Promise<{ text: string; ogImage: string }> {
  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HackMatesBot/1.0)' },
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) return { text: '', ogImage: '' };

    const html = await resp.text();
    const ogImageMatch =
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);

    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 4500);

    return { text, ogImage: ogImageMatch?.[1] || '' };
  } catch {
    return { text: '', ogImage: '' };
  }
}

interface ExtractedHackathon {
  isUpcomingHackathon: boolean;
  title: string;
  description: string;
  date: string;
  time: string;
  venue: string;
  city: string;
  mode: 'online' | 'offline' | 'hybrid';
  themes: string[];
  contactEmail: string;
}

function fallbackExtractFromSearchAndPage(
  item: SearchItem,
  pageText: string,
  today: string
): ExtractedHackathon | null {
  const combined = `${item.title} ${item.snippet} ${pageText}`;
  const lower = combined.toLowerCase();

  // Must actually look like a hackathon event, not a generic homepage
  if (!lower.includes('hackathon') && !lower.includes('hack')) return null;

  // Try to parse an explicit YYYY-MM-DD or Month DD, YYYY or DD Month YYYY date >= today
  let date = '';
  const isoMatch = combined.match(/\b(202[6-9]|203\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    date = isoMatch[0];
  } else {
    const months: Record<string, string> = {
      jan: '01', january: '01', feb: '02', february: '02', mar: '03', march: '03',
      apr: '04', april: '04', may: '05', jun: '06', june: '06',
      jul: '07', july: '07', aug: '08', august: '08', sep: '09', sept: '09', september: '09',
      oct: '10', october: '10', nov: '11', november: '11', dec: '12', december: '12',
    };
    const mdy = combined.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(202[6-9]|203\d)\b/i);
    const dmy = combined.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?),?\s+(202[6-9]|203\d)\b/i);
    if (mdy) {
      date = `${mdy[3]}-${months[mdy[1].toLowerCase()]}-${mdy[2].padStart(2, '0')}`;
    } else if (dmy) {
      date = `${dmy[3]}-${months[dmy[2].toLowerCase()]}-${dmy[1].padStart(2, '0')}`;
    } else {
      // Fallback: if future year (e.g. 2027) is explicitly in title/snippet, use upcoming placeholder date
      const yearMatch = `${item.title} ${item.snippet}`.match(/\b(202[7-9]|203\d)\b/);
      if (yearMatch) {
        date = `${yearMatch[1]}-01-15`;
      }
    }
  }

  if (!date || date < today) return null;

  const mode: 'online' | 'offline' | 'hybrid' = lower.includes('hybrid')
    ? 'hybrid'
    : lower.includes('in-person') || lower.includes('offline') || lower.includes('campus')
      ? 'offline'
      : 'online';

  const themes: string[] = [];
  if (/\b(ai|ml|machine learning|llm|genai)\b/i.test(combined)) themes.push('AI / Machine Learning');
  if (/\b(web3|blockchain|crypto)\b/i.test(combined)) themes.push('Blockchain / Web3');
  if (/\b(cloud|aws|gcp|azure)\b/i.test(combined)) themes.push('Cloud Computing');
  if (/\b(cyber|security)\b/i.test(combined)) themes.push('Cybersecurity');
  if (themes.length === 0) themes.push('Open Innovation');

  const emailMatch = combined.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const host = (() => {
    try { return new URL(item.link).hostname.replace(/^www\./, ''); } catch { return 'Online'; }
  })();

  return {
    isUpcomingHackathon: true,
    title: item.title.replace(/\s*[-|–].*$/, '').trim() || item.title.trim(),
    description: item.snippet || pageText.slice(0, 280),
    date,
    time: '09:00',
    venue: mode === 'online' ? `Online (${host})` : host,
    city: mode === 'online' ? 'N/A' : 'India',
    mode,
    themes: themes.slice(0, 3),
    contactEmail: emailMatch?.[0] || 'Not specified',
  };
}

async function extractWithGemini(
  geminiKey: string,
  item: SearchItem,
  pageText: string,
  today: string
): Promise<ExtractedHackathon | null> {
  const needsSearch = pageText.length < 400;
  const prompt = `You are a data extractor for HackMates.
Today's date is ${today}.
Analyze this search result and determine if it is a specific UPCOMING hackathon event (registration open or start/end date on or after ${today}).
If it is a generic listing page ("All hackathons", "Top 10 hackathons") with no single main event, set isUpcomingHackathon to false.
${needsSearch ? 'The page text could not be scraped (JS-rendered site). Use Google Search to verify the exact start date, venue, mode, and details of this hackathon.' : ''}

Search Title: ${item.title}
URL: ${item.link}
Snippet: ${item.snippet}
Page Text: ${pageText || '(unavailable)'}

Return ONLY valid JSON with this exact schema:
{
  "isUpcomingHackathon": boolean,
  "title": "concise event title",
  "description": "2-4 sentence summary of the hackathon, prizes, and eligibility",
  "date": "YYYY-MM-DD (upcoming start date >= ${today}; if only month/year known, use 1st of that month; empty string if past or unknown)",
  "time": "HH:MM (24h format, default '09:00' if not specified)",
  "venue": "venue name or platform (e.g. 'Online (Devpost)' or college/city venue)",
  "city": "city name or 'N/A' if online",
  "mode": "online" | "offline" | "hybrid",
  "themes": ["1 to 3 themes chosen ONLY from: ${HACKATHON_THEMES.join(', ')}"],
  "contactEmail": "organizer email if found, else 'Not specified'"
}`;

  const body: any = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.1,
      ...(needsSearch ? {} : { responseMimeType: 'application/json' }),
    },
    ...(needsSearch ? { tools: [{ google_search: {} }] } : {}),
  };

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  );

  if (!resp.ok) return null;
  const data = await resp.json();
  const rawText: string =
    data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') || '';
  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;

  try {
    return JSON.parse(jsonMatch[0]) as ExtractedHackathon;
  } catch {
    return null;
  }
}

async function searchWithGeminiGrounding(geminiKey: string, today: string): Promise<SearchItem[]> {
  const prompt = `Search Google for real, currently open or upcoming hackathons (especially in India and global online hackathons) with start dates on or after ${today}.
Focus on major platforms like Devfolio, Unstop, Devpost, MLH, Hack2Skill, and official university/company hackathon pages.
List up to 12 specific upcoming hackathon event URLs with their title and brief snippet.
Return ONLY valid JSON as an array of objects:
[
  { "title": "Hackathon Name", "link": "https://...", "snippet": "brief summary with date/location" }
]`;

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.2 },
      }),
    }
  );

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Gemini Search Grounding error (${resp.status}): ${errText}`);
  }

  const data = await resp.json();
  const rawText: string = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') || '';
  const jsonMatch = rawText.match(/\[[\s\S]*\]/);

  const items: SearchItem[] = [];
  const seen = new Set<string>();

  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      for (const entry of parsed) {
        const link = String(entry?.link || '').split('#')[0].trim();
        if (!link.startsWith('http') || seen.has(link)) continue;
        seen.add(link);
        items.push({
          title: String(entry?.title || ''),
          link,
          snippet: String(entry?.snippet || ''),
        });
      }
    } catch {
      // Fallback to groundingChunks below
    }
  }

  // Also include verified grounding URLs returned by Google Search if JSON parsing missed any
  const chunks = data?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  for (const chunk of chunks) {
    const link = String(chunk?.web?.uri || '').split('#')[0].trim();
    if (!link.startsWith('http') || seen.has(link)) continue;
    seen.add(link);
    items.push({
      title: String(chunk?.web?.title || ''),
      link,
      snippet: '',
    });
  }

  return items;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { db, auth } = getFirebaseAdmin();
    const authorized = await isAuthorized(req, db, auth);
    if (!authorized) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const serpApiKey = process.env.SERPAPI_KEY;
    const searchApiKey = process.env.GOOGLE_SEARCH_API_KEY || process.env.VITE_GOOGLE_SEARCH_API_KEY;
    const searchCx = process.env.GOOGLE_SEARCH_CX || process.env.VITE_GOOGLE_SEARCH_CX;
    const geminiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;

    if (!geminiKey && !serpApiKey) {
      return res.status(500).json({
        error: 'Missing required env var: SERPAPI_KEY or GEMINI_API_KEY',
      });
    }

    const today = new Date().toISOString().split('T')[0];

    // Load existing upcomingHackathons for deduplication
    const existingSnap = await db.collection('upcomingHackathons').get();
    const existingLinks = new Set<string>();
    const existingTitleDates = new Set<string>();

    existingSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (d.link) existingLinks.add(String(d.link).split('#')[0].trim().toLowerCase());
      if (d.title && d.date) {
        existingTitleDates.add(`${String(d.title).trim().toLowerCase()}::${d.date}`);
      }
    });

    let searchResults: SearchItem[] = [];
    let searchProvider: 'serpapi' | 'custom-search' | 'gemini-grounding' = 'gemini-grounding';

    if (serpApiKey) {
      try {
        searchResults = await searchWithSerpApi(serpApiKey);
        searchProvider = 'serpapi';
      } catch (err: any) {
        console.warn('SerpApi failed, falling back:', err?.message);
      }
    }

    if (searchResults.length === 0 && searchApiKey && searchCx) {
      try {
        searchResults = await searchGoogleHackathons(searchApiKey, searchCx);
        searchProvider = 'custom-search';
      } catch (err: any) {
        console.warn('Custom Search API failed, falling back to Gemini Google Search Grounding:', err?.message);
      }
    }

    if (searchResults.length === 0) {
      searchResults = await searchWithGeminiGrounding(geminiKey, today);
      searchProvider = 'gemini-grounding';
    }
    const candidates = searchResults
      .filter((item) => !existingLinks.has(item.link.toLowerCase()))
      .slice(0, 12); // Cap per run to fit serverless execution time

    const addedItems: { id: string; title: string; date: string; link: string }[] = [];
    const skippedReasons: { link: string; reason: string }[] = [];
    let skipped = 0;

    for (const item of candidates) {
      const { text, ogImage } = await fetchPageContext(item.link);
      let extracted = geminiKey ? await extractWithGemini(geminiKey, item, text, today) : null;
      if (!extracted) {
        extracted = fallbackExtractFromSearchAndPage(item, text, today);
      }

      if (!extracted) {
        skipped++;
        skippedReasons.push({ link: item.link, reason: 'no_upcoming_date_found' });
        continue;
      }
      if (!extracted.isUpcomingHackathon || !extracted.title) {
        skipped++;
        skippedReasons.push({ link: item.link, reason: 'not_upcoming_event' });
        continue;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(extracted.date) || extracted.date < today) {
        skipped++;
        skippedReasons.push({ link: item.link, reason: `invalid_or_past_date:${extracted.date}` });
        continue;
      }

      const titleDateKey = `${extracted.title.trim().toLowerCase()}::${extracted.date}`;
      if (existingTitleDates.has(titleDateKey)) {
        skipped++;
        skippedReasons.push({ link: item.link, reason: 'duplicate_title_date' });
        continue;
      }

      const validThemes = (extracted.themes || []).filter((t) => HACKATHON_THEMES.includes(t));
      const mode = ['online', 'offline', 'hybrid'].includes(extracted.mode) ? extracted.mode : 'online';

      const docRef = await db.collection('upcomingHackathons').add({
        title: extracted.title.trim(),
        description: extracted.description?.trim() || item.snippet,
        date: extracted.date,
        time: /^\d{2}:\d{2}$/.test(extracted.time) ? extracted.time : '09:00',
        venue: extracted.venue?.trim() || (mode === 'online' ? 'Online' : 'TBA'),
        city: extracted.city?.trim() || (mode === 'online' ? 'N/A' : ''),
        mode,
        themes: validThemes.length > 0 ? validThemes : ['Open Innovation'],
        contactEmail: extracted.contactEmail?.trim() || 'Not specified',
        link: item.link,
        imageUrl: ogImage || item.ogImage || '',
        creatorId: 'google-search-bot',
        isAutomated: true,
        source: 'google-search',
        createdAt: Timestamp.now(),
      });

      existingTitleDates.add(titleDateKey);
      addedItems.push({ id: docRef.id, title: extracted.title, date: extracted.date, link: item.link });
    }

    return res.status(200).json({
      ok: true,
      searchProvider,
      searched: searchResults.length,
      candidates: candidates.length,
      added: addedItems.length,
      skipped,
      skippedReasons,
      items: addedItems,
    });
  } catch (error: any) {
    console.error('sync-upcoming-hackathons error:', error);
    return res.status(500).json({ error: error?.message || 'Internal server error' });
  }
}
