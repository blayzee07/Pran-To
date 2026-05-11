import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import cookieParser from 'cookie-parser';
import cookieSession from 'cookie-session';
import dotenv from 'dotenv';
import { google } from 'googleapis';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());
  app.use(cookieParser());
  app.use(cookieSession({
    name: 'session',
    keys: [process.env.SESSION_SECRET || 'emon-tube-secret'],
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    secure: true,
    sameSite: 'none'
  }));

  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    `${process.env.APP_URL}/auth/callback`
  );

  // Auth Routes
  app.get('/api/auth/url', (req, res) => {
    const scopes = [
      'https://www.googleapis.com/auth/youtube.readonly',
      'https://www.googleapis.com/auth/userinfo.profile'
    ];
    const url = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      prompt: 'consent'
    });
    res.json({ url });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const { code } = req.query;
    try {
      const { tokens } = await oauth2Client.getToken(code as string);
      (req as any).session.tokens = tokens;
      
      res.send(`
        <html>
          <body>
            <script>
              if (window.opener) {
                window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, '*');
                window.close();
              } else {
                window.location.href = '/';
              }
            </script>
            <p>Authentication successful. This window should close automatically.</p>
          </body>
        </html>
      `);
    } catch (error) {
      console.error('OAuth error:', error);
      res.status(500).send('Authentication failed');
    }
  });

  app.get('/api/auth/status', (req, res) => {
    res.json({ isAuthenticated: !!(req as any).session.tokens });
  });

  app.post('/api/auth/logout', (req, res) => {
    (req as any).session = null;
    res.json({ success: true });
  });

  // YouTube API Proxy
  app.get('/api/youtube/playlists', async (req, res) => {
    const tokens = (req as any).session.tokens;
    if (!tokens) return res.status(401).json({ error: 'Unauthorized' });

    oauth2Client.setCredentials(tokens);
    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

    try {
      const response = await youtube.playlists.list({
        part: ['snippet', 'contentDetails'],
        mine: true,
        maxResults: 50
      });
      res.json(response.data);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch playlists' });
    }
  });

  app.get('/api/youtube/playlistItems', async (req, res) => {
    const tokens = (req as any).session.tokens;
    const { playlistId } = req.query;
    if (!tokens) return res.status(401).json({ error: 'Unauthorized' });

    oauth2Client.setCredentials(tokens);
    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

    try {
      const response = await youtube.playlistItems.list({
        part: ['snippet', 'contentDetails'],
        playlistId: playlistId as string,
        maxResults: 50
      });
      res.json(response.data);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch playlist items' });
    }
  });

  // Featured Channels Feed (Public or Configured)
  // For the "selected channels" feature, we can have a default list
  const SELECTED_CHANNELS = ['UC_x5XG1OV2P6uYZ5gzMCURQ', 'UCO1cgjhGzsSYAbW80ceA-A']; // Example IDs

  app.get('/api/youtube/feed', async (req, res) => {
    // This could be from a list in Firestore too
    // For now, fetching latest from a few top channels or specified ones
    // Using simple API Key search if not logged in, or oauth if available
    const authToUse = (req as any).session.tokens ? oauth2Client : process.env.GEMINI_API_KEY; // Note: GEMINI_API_KEY is not a YT key, users should provide one or I use a service account pattern if possible.
    // Actually, I'll just use the OAuth client if available.
    
    if (!(req as any).session.tokens) {
        return res.status(401).json({ error: 'Please login to see your feed' });
    }

    oauth2Client.setCredentials((req as any).session.tokens);
    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

    try {
      // Mocking a feed for now: fetch from specific channels
      const videos = [];
      for (const channelId of SELECTED_CHANNELS) {
          const resp = await youtube.search.list({
              part: ['snippet'],
              channelId: channelId,
              order: 'date',
              type: ['video'],
              maxResults: 5
          });
          if (resp.data.items) videos.push(...resp.data.items);
      }
      res.json({ items: videos });
    } catch (error) {
        console.error(error);
      res.status(500).json({ error: 'Failed to fetch feed' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
