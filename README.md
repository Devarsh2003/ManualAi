# ManualAI

**AI-powered product manual Q&A platform** — upload a manual, let customers ask anything.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)
![Groq](https://img.shields.io/badge/AI-Groq%20LLaMA-F55036?logo=meta&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue)

---

## Overview

ManualAI bridges the gap between product documentation and end users. Product owners upload PDF or Markdown manuals; customers then ask questions in plain language — by text, voice, or by uploading a photo — and the AI answers directly from the manual content using RAG (Retrieval-Augmented Generation).

**Three roles:**
| Role | What they do |
|------|-------------|
| **Owner** | Upload products and manuals, track usage |
| **Customer** | Chat with the AI about any product |
| **Admin** | Manage users, view platform stats |

---

## Features

- **Text, voice, and image Q&A** grounded in the uploaded manual
- **RAG pipeline** — PDF/Markdown parsing, chunking, BM25 retrieval
- **Web search fallback** when the answer isn't in the manual
- **Google OAuth + email/password** authentication
- **Role-based access** — customer, owner, admin
- **Admin panel** — user management, ban/suspend, platform stats
- **Conversation history** with feedback (thumbs up/down)

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js 18+ |
| Framework | Express |
| Database | MongoDB Atlas |
| Auth | Passport.js (Local + Google OAuth), JWT |
| AI — Text | Groq `llama-3.3-70b-versatile` |
| AI — Vision | Groq `meta-llama/llama-4-scout-17b-16e-instruct` |
| PDF Parsing | pdf-parse |
| Frontend | Vanilla HTML / CSS / JavaScript |

---

## Local Setup

### Prerequisites

- **Node.js 18+** — [download](https://nodejs.org)
- **MongoDB Atlas account** (free) — [sign up](https://www.mongodb.com/atlas)
- **Groq API key** (free) — [get one](https://console.groq.com)

### 1. Clone the repo

```bash
git clone https://github.com/YOUR_USERNAME/manualai.git
cd manualai
```

### 2. Install dependencies

```bash
npm install
```

### 3. Set up MongoDB Atlas

1. Go to [cloud.mongodb.com](https://cloud.mongodb.com) → create a free **M0** cluster
2. Click **Connect → Drivers** → copy the connection string
3. Replace `<password>` in the connection string with your database user's password

### 4. Configure environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in:

| Variable | Where to get it |
|----------|----------------|
| `MONGODB_URI` | MongoDB Atlas → Connect → Drivers |
| `JWT_SECRET` | Run: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` |
| `SESSION_SECRET` | Run the command above again for a second value |
| `GROQ_API_KEY` | [console.groq.com](https://console.groq.com) |
| `GOOGLE_CLIENT_ID` | [Google Cloud Console](https://console.cloud.google.com) *(optional)* |
| `GOOGLE_CLIENT_SECRET` | Google Cloud Console *(optional)* |

> Google OAuth is optional — the app works without it. Just leave those fields as placeholders.

### 5. Create upload directories

```bash
mkdir -p uploads/pdfs uploads/images
```

### 6. Start the app

```bash
# Production mode
npm start

# Development mode (auto-reload on file changes)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Project Structure

```
manualai/
├── server/
│   ├── index.js                  # Express entry point
│   ├── config/                   # DB + Passport config
│   ├── middleware/               # Auth + file upload
│   ├── models/                   # Mongoose schemas
│   ├── routes/                   # API endpoints
│   └── services/                 # AI, RAG, PDF parser, email
├── client/
│   ├── landing.html              # Public landing page
│   ├── auth.html                 # Login / register
│   ├── dashboard.html            # Customer chat UI
│   ├── owner.html                # Owner product management
│   ├── admin.html                # Admin panel
│   ├── js/                       # Frontend modules
│   └── css/
├── uploads/                      # Uploaded files (git-ignored)
├── .env.example                  # Environment variable template
└── package.json
```

---

## Google OAuth Setup (Optional)

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create a project → **APIs & Services → Credentials → Create OAuth 2.0 Client**
3. Set **Authorized redirect URIs** to `http://localhost:3000/api/auth/google/callback`
4. Copy **Client ID** and **Client Secret** into your `.env`

---

## License

MIT © 2026
