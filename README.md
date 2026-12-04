# Luma — Pastel Social Media Platform

A lightweight, pastel iOS-inspired social media web application built with **HTML5, CSS3, and Vanilla JavaScript** on the frontend, **Node.js & Express** on the backend, and **Supabase (PostgreSQL)** for persistent storage.

## Features

* **Authentication & Sessions:** Account registration, sign-in, and sign-out with `bcryptjs` password hashing, JWT tokens, and `HttpOnly` session cookies.
* **Moments Feed & Composer:** Publish posts with captions, optional image URLs, and mood tags (`Cozy`, `Daily`, `Inspo`), plus delete your own posts.
* **Social Interactions:** Follow/unfollow creators, like posts, reply with comments, and bookmark/save posts (`Saved` filter + `localStorage` / `bookmarks` table support).
* **Discover People & Search:** Horizontal **Discover People** strip, live search by `@username` or caption text, and filter tabs (`All`, `Following`, `Saved`, `Cozy`, `Daily`, `Inspo`).
* **Profile Panel & Activity Drawer:** View user profiles, edit display name/bio/avatar, inspect followers/following lists, check a recent post grid, and open the **Activity** drawer for likes, comments, and new followers.

## Project Structure

```text
luma-social/
├── public/
│   ├── css/
│   │   └── styles.css
│   ├── js/
│   │   └── app.js
│   └── index.html
├── src/
│   ├── config/
│   │   └── supabase.js
│   ├── middleware/
│   │   ├── auth.js
│   │   └── validate.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── posts.js
│   │   └── users.js
│   └── utils/
│       └── sanitize.js
├── supabase/
│   └── schema.sql
├── .env
├── package.json
├── README.md
└── server.js
```

## Setup & Run Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Set up Supabase tables:**
   * Open your project's **SQL Editor** in Supabase and run `supabase/schema.sql`.
   * Optionally create the `bookmarks` table if you want saved bookmarks persisted in PostgreSQL alongside `localStorage`.

3. **Configure environment variables:**
   Create a `.env` file in the project root:
   ```env
   PORT=3000
   SUPABASE_URL=[https://your-project-ref.supabase.co](https://your-project-ref.supabase.co)
   SUPABASE_SERVICE_ROLE_KEY=your_secret_or_service_role_key
   JWT_SECRET=your_strong_jwt_secret_key_here
   NODE_ENV=development
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

## Testing Multi-Account Interactions

* Open `http://localhost:3000` in a normal browser window and a second **Incognito / Private** window.
* Sign in with two different accounts to test real-time **Follow / Unfollow**, **Likes**, **Comments**, **Saved** filtering, and **Activity** notifications.