function cleanText(value, maxLen = 500) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, maxLen);
}

function isValidUsername(username) {
  return /^[a-z0-9_.]{3,24}$/.test(username);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120;
}

function isSafeImageUrl(url) {
  if (!url) return true;
  if (url.startsWith("data:image/")) {
    return url.length <= 450000;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

module.exports = {
  cleanText,
  isValidUsername,
  isValidEmail,
  isSafeImageUrl
};
