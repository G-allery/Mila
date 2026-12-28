// Dynamic Open Graph Share Endpoint for WhatsApp / Instagram / Telegram / Twitter
// Reads the latest published social preview title, description, and image from Supabase
// (using strictly the public anon key) so edits in /admin appear in link previews!
// Real visitors are seamlessly redirected straight into '/'.

export default async function handler(
  _req: unknown,
  res: {
    setHeader: (k: string, v: string) => void;
    status: (code: number) => { send: (body: string) => void };
  }
) {
  let title = 'Mark & Milly — Stepping into 2027';
  let description =
    'Before the year begins... step into a private 3D New Year gallery crafted just for you.';
  let imageUrl = 'https://mila79.vercel.app/og-image.png';

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseAnon = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseAnon) {
    try {
      const endpoint =
        `${supabaseUrl.replace(/\/$/, '')}/rest/v1/text_entries` +
        `?key=in.(social.title,social.description,social.image_url)&select=key,published_value,is_published`;
      const resp = await fetch(endpoint, {
        headers: {
          apikey: supabaseAnon,
          Authorization: `Bearer ${supabaseAnon}`,
        },
      });
      if (resp.ok) {
        const rows = (await resp.json()) as Array<{
          key: string;
          published_value: string;
          is_published: boolean;
        }>;
        for (const r of rows) {
          if (!r.is_published || !r.published_value) continue;
          if (r.key === 'social.title') title = r.published_value;
          if (r.key === 'social.description') description = r.published_value;
          if (r.key === 'social.image_url') imageUrl = r.published_value;
        }
      }
    } catch {
      // Gracefully keep luxury static defaults
    }
  }

  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${esc(title)}</title>
  <link rel="icon" type="image/svg+xml" href="https://mila79.vercel.app/favicon.svg" />
  <meta name="description" content="${esc(description)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:image" content="${esc(imageUrl)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${esc(imageUrl)}" />
  <meta http-equiv="refresh" content="0;url=/" />
</head>
<body style="background:#160409;color:#fbf6ec;font-family:Georgia,serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0">
  <script>window.location.replace('/');</script>
  <p>Opening ${esc(title)}...</p>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  res.status(200).send(html);
}
