# Al-HUDA Pre-booking & Admin Console

Official standalone pre-booking portal and administration console for **Al-HUDA** publication by **Darul Huda Students Union**.

## Deploy to Vercel (Step-by-Step)

### Option 1: GitHub + Vercel Dashboard (Recommended)
1. **Download the project ZIP** from AI Studio and extract it to a folder on your computer.
2. **Push the project to GitHub**:
   - Create a new repository on GitHub.
   - Upload/push all extracted files (make sure `firebase-applet-config.json`, `vercel.json`, `package.json`, `vite.config.ts`, `index.html`, and `src/` are included — `.gitignore` already excludes `node_modules/` and `dist/`).
3. **Import into Vercel**:
   - Go to [vercel.com/new](https://vercel.com/new) and select your GitHub repository.
   - Vercel reads `vercel.json` automatically:
     - **Framework Preset:** `Vite`
     - **Install Command:** `npm install`
     - **Build Command:** `npm run build`
     - **Output Directory:** `dist`
   - **Environment Variables:** None required (`firebase-applet-config.json` is already bundled).
   - Click **Deploy** and wait ~1 minute for your live `.vercel.app` URL.

### Option 2: Vercel CLI
```bash
npm install -g vercel
npm install
vercel --prod
```

## Post-Deploy Firebase Checklist
1. **Add your Vercel domain to Firebase Authorized Domains** *(required for Google Sign-In)*:
   - Open [Firebase Console](https://console.firebase.google.com/project/gen-lang-client-0300325245/authentication/settings) → **Authentication → Settings → Authorized domains**.
   - Click **Add domain** and enter your Vercel domain (e.g., `your-app.vercel.app`) and any custom domain.
2. **Verify Authentication & Storage**:
   - Ensure **Google** (and **Email/Password** if you want password logins) is enabled under **Authentication → Sign-in method**.
   - Ensure **Firebase Storage** is initialized (`storage.rules` is included in the project root if you deploy storage rules via Firebase CLI: `firebase deploy --only storage`).
3. **Claim first Admin access**:
   - Visit `https://your-app.vercel.app/admin/login`.
   - Sign in and click **Claim admin access** to register yourself as the first Super Admin and initialize default Firestore settings & sample campuses.

## Local Development

```bash
npm install
npm run dev
```
