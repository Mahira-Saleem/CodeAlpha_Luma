const express = require("express");
const bcrypt = require("bcryptjs");
const { supabase } = require("../config/supabase");
const { signToken, setSessionCookie, clearSessionCookie, requireAuth } = require("../middleware/auth");
const { cleanText, isValidUsername, isValidEmail } = require("../middleware/validate");

const router = express.Router();

const PASTEL_AVATARS = ["#f4a6b8", "#c8b6ff", "#a8dadc", "#ffd6a5", "#bde0fe", "#cdb4db"];

router.post("/register", async (req, res) => {
  try {
    const username = cleanText(req.body.username, 24).toLowerCase();
    const displayName = cleanText(req.body.display_name, 50) || username;
    const email = cleanText(req.body.email, 120).toLowerCase();
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!isValidUsername(username)) {
      return res.status(400).json({ error: "Username must be 3-24 chars (letters, numbers, _ or .)." });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: "Enter a valid email address." });
    }
    if (password.length < 6 || password.length > 72) {
      return res.status(400).json({ error: "Password must be at least 6 characters." });
    }

    const { data: existing, error: existingError } = await supabase
      .from("users")
      .select("id")
      .or(`username.eq.${username},email.eq.${email}`)
      .limit(1);

    if (existingError) {
      console.error("CHECK EXISTING ERROR:", existingError);
      return res.status(500).json({ error: existingError.message });
    }

    if (existing && existing.length > 0) {
      return res.status(409).json({ error: "Username or email is already taken." });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const accentColor = PASTEL_AVATARS[Math.floor(Math.random() * PASTEL_AVATARS.length)];

    const { data: created, error } = await supabase
      .from("users")
      .insert({
        username,
        display_name: displayName,
        email,
        password_hash: passwordHash,
        bio: "Sharing little everyday moments.",
        accent_color: accentColor
      })
      .select("id, username, display_name, email, bio, avatar_url, accent_color, created_at")
      .single();

    if (error) {
      console.error("INSERT USER ERROR:", error);
      return res.status(500).json({ error: error.message || "Could not create account. Check Supabase setup." });
    }

    const token = signToken({ id: created.id, username: created.username });
    setSessionCookie(res, token);
    return res.status(201).json({ user: created });
  } catch (err) {
    console.error("REGISTER CATCH ERROR:", err);
    return res.status(500).json({ error: err.message || "Registration failed." });
  }
});

router.post("/login", async (req, res) => {
  try {
    const password = typeof req.body.password === "string" ? req.body.password : "";
   const rawIdentifier = req.body.identifier ?? req.body.email ?? "";
   const identifier = cleanText(rawIdentifier, 120).toLowerCase();

    if (!identifier || !password) {
      return res.status(400).json({ error: "Enter your username/email and password." });
    }

    const column = identifier.includes("@") ? "email" : "username";
    const { data: user, error } = await supabase
      .from("users")
      .select("id, username, display_name, email, password_hash, bio, avatar_url, accent_color, created_at")
      .eq(column, identifier)
      .maybeSingle();

    if (error || !user) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    const { password_hash, ...safeUser } = user;
    const token = signToken({ id: safeUser.id, username: safeUser.username });
    setSessionCookie(res, token);
    return res.json({ user: safeUser });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Login failed." });
  }
});

router.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get("/me", requireAuth, async (req, res) => {
  const { data: user, error } = await supabase
    .from("users")
    .select("id, username, display_name, email, bio, avatar_url, accent_color, created_at")
    .eq("id", req.user.id)
    .single();

  if (error || !user) {
    setSessionCookie(req, res, token);
    return res.status(401).json({ error: "User not found." });
  }
  return res.json({ user });
});

module.exports = router;
