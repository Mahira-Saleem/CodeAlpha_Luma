const jwt = require("jsonwebtoken");

const COOKIE_NAME = "luma_session";

function signToken(payload) {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("JWT_SECRET must be set and at least 16 characters long.");
  }
  return jwt.sign(payload, secret, { expiresIn: "7d" });
}

function setSessionCookie(res, token, req = {}) {
  const headers = req?.headers || {};
  const isHttps = Boolean(req?.secure || headers["x-forwarded-proto"] === "https");

  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && isHttps,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/"
  });
}

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: "/" });
}

function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) {
    return res.status(401).json({ error: "Please log in first." });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: decoded.id, username: decoded.username };
    return next();
  } catch {
    clearSessionCookie(res);
    return res.status(401).json({ error: "Session expired. Please log in again." });
  }
}

function optionalAuth(req, _res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return next();
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: decoded.id, username: decoded.username };
  } catch {
    req.user = null;
  }
  return next();
}

module.exports = {
  signToken,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  optionalAuth
};