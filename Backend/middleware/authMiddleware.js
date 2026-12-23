const jwt = require("jsonwebtoken");

function getJwtSecret() {
  return process.env.JWT_SECRET_KEY || process.env.JWT_SECRET || "repox-dev-secret-key";
}

function extractToken(req) {
  const authHeader = req.headers.authorization || "";
  if (authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return null;
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ message: "Authentication required" });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    req.user = decoded;
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}

function optionalAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return next();
  }

  try {
    req.user = jwt.verify(token, getJwtSecret());
  } catch {
    req.user = undefined;
  }
  return next();
}

module.exports = { requireAuth, optionalAuth, getJwtSecret };
