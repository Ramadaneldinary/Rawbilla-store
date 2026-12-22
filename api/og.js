export default async function handler(req, res) {
  const { product } = req.query;

  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const protocol = host.includes('localhost') ? 'http' : 'https';
  
  let html = '';
  try {
    const urlToFetch = `${protocol}://${host}/index.html`;
    const response = await fetch(urlToFetch);
    html = await response.text();
    if (!html.includes('<div id="root">')) {
      throw new Error("Invalid HTML fetched");
    }
  } catch (err) {
    console.error("Failed to fetch index.html:", err);
    // Fallback: minimal valid HTML with a meta refresh just in case, but bots might not like it.
    // It's better to return the raw HTML if possible.
    html = '<!DOCTYPE html><html><head><title>Rawbilla Store</title></head><body><p>Loading...</p></body></html>';
  }

  if (product && html.includes('<meta property="og:image"')) {
    try {
      const supabaseUrl = process.env.VITE_SUPABASE_URL;
      const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;
      
      if (supabaseUrl && supabaseKey) {
        const productRes = await fetch(
          `${supabaseUrl}/rest/v1/menu_items?id=eq.${encodeURIComponent(product)}&select=name,description,images`,
          {
            headers: {
              'apikey': supabaseKey,
              'Authorization': `Bearer ${supabaseKey}`
            }
          }
        );

        if (productRes.ok) {
          const products = await productRes.json();
          if (Array.isArray(products) && products.length > 0) {
            const item = products[0];
            const escapeHtml = (val) =>
              String(val || '')
                .replace(/&/g, '&amp;')
                .replace(/"/g, '&quot;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');

            const ogImageUrl = `${protocol}://${host}/og-image.jpg`;
            const pageUrl = `${protocol}://${host}/?product=${encodeURIComponent(product)}`;

            const safeTitle = escapeHtml(item.name);
            const safeDesc = escapeHtml(item.description);
            const safeImg = escapeHtml(ogImageUrl);
            const safeUrl = escapeHtml(pageUrl);

            html = html.replace(/<meta property="og:title" content="[^"]*"\s*\/?>/g, `<meta property="og:title" content="${safeTitle}" />`);
            html = html.replace(/<meta property="og:description" content="[^"]*"\s*\/?>/g, `<meta property="og:description" content="${safeDesc}" />`);
            html = html.replace(/<meta property="og:url" content="[^"]*"\s*\/?>/g, `<meta property="og:url" content="${safeUrl}" />`);
            html = html.replace(/<meta property="og:image" content="[^"]*"\s*\/?>/g, `<meta property="og:image" content="${safeImg}" />`);
            html = html.replace(/<meta property="og:image:secure_url" content="[^"]*"\s*\/?>/g, `<meta property="og:image:secure_url" content="${safeImg}" />`);
            html = html.replace(/<meta property="og:image:alt" content="[^"]*"\s*\/?>/g, `<meta property="og:image:alt" content="${safeTitle}" />`);
            html = html.replace(/<title>[^<]*<\/title>/, `<title>${safeTitle} | Rawbilla Store</title>`);

            if (html.includes('<meta name="twitter:card"')) {
              html = html.replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/g, `<meta name="twitter:title" content="${safeTitle}" />`);
              html = html.replace(/<meta name="twitter:description" content="[^"]*"\s*\/?>/g, `<meta name="twitter:description" content="${safeDesc}" />`);
              html = html.replace(/<meta name="twitter:image" content="[^"]*"\s*\/?>/g, `<meta name="twitter:image" content="${safeImg}" />`);
            } else {
              html = html.replace('</head>', `
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta name="twitter:image" content="${safeImg}" />
  </head>`);
            }
          }
        }
      }
    } catch (e) {
      console.error("Error fetching product for OG tags:", e);
    }
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(html);
}
