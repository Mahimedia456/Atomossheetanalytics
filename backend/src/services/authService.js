import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

const buildDemoUsers = () => {
  return [
    {
      id: "1",
      name: "Atomos Admin",
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
      role: "admin",
      permissions: [
        "dashboard:view",
        "tickets:view",
        "satisfaction:view",
        "rma:view",
        "agents:view",
        "rush-rma:view",
        "social:view",
        "admin:view",
      ],
    },
    {
      id: "2",
      name: "Atomos Viewer",
      email: process.env.VIEWER_EMAIL,
      password: process.env.VIEWER_PASSWORD,
      role: "viewer",
      permissions: [
        "dashboard:view",
        "tickets:view",
        "satisfaction:view",
        "rma:view",
        "agents:view",
        "rush-rma:view",
        "social:view",
      ],
    },
  ];
};

export async function loginUser({ email, password }) {
  const users = buildDemoUsers();
  const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
  const ownerHash = String(process.env.OWNER_PASSWORD_HASH || "").trim();
  if (ownerEmail && ownerHash) {
    users.push({
      id: `owner:${ownerEmail}`,
      name: "Private Owner",
      email: ownerEmail,
      passwordHash: ownerHash,
      role: "owner",
      permissions: ["dashboard:view", "tickets:view", "satisfaction:view", "rma:view", "agents:view", "rush-rma:view", "social:view", "admin:view", "controls:manage"],
    });
  }

  const user = users.find(
    (item) => item.email?.toLowerCase() === email?.toLowerCase()
  );

  if (!user) {
    throw new Error("Invalid email or password");
  }

  const isValid = user.role === "owner"
    ? await bcrypt.compare(String(password || ""), user.passwordHash)
    : password === user.password;

  if (!isValid) {
    throw new Error("Invalid email or password");
  }

  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      permissions: user.permissions,
    },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );

  const { password: hiddenPassword, passwordHash: hiddenHash, ...safeUser } = user;

  return {
    token,
    user: safeUser,
  };
}

export function verifyToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET);
}

// ATOMOS_OWNER_MODULE_CONTROLS_V1
