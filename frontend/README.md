# CONSSOR demo

One Next.js app with the landing page and all three portals. There is no database or separate backend: the data is dummy data kept in the browser, and the AI is real.

```bash
npm install
cp .env.example .env.local   # then add your Groq API key
npm run dev     # http://localhost:3000
```

| Path | What it is |
| --- | --- |
| `/` | Landing page, with links to log in to each portal |
| `/client` | Client portal |
| `/consultant` | Consultant portal |
| `/admin` | Admin portal |

- The login forms are filled in already. Any password works.
- The portals share data. For example, a quote sent as the consultant appears for the client.
- Data is saved in `localStorage` and starts over after 7 days, or when you press **Reset demo** at the bottom of the landing page.
- Payments are simulated, and uploaded files are not kept (except signature images, in the browser).

## AI

All AI features use Groq through one server route, `src/app/api/ai/route.ts`, so the key never reaches the browser. Set `GROQ_API_KEY` in `.env.local`, and in your host's settings when you deploy. Get a key at https://console.groq.com/keys. Without a key, or if Groq is down, the app falls back to prepared answers and says why in the browser console.

Text people type in AI features, and the text of uploaded resumes, is sent to Groq.

The prompts are in `src/lib/ai/prompts.ts`. The dummy data is in `src/lib/mock/seed.ts`. The code that stands in for the server is in `src/lib/mock/api.ts`.
