const fs = require("fs").promises;
const path = require("path");
const os = require("os");
const readline = require("readline");

const DEFAULT_API_URL =
  process.env.REPOX_API_URL || "https://repox-ix9n.onrender.com/api";
const RC_PATH = path.join(os.homedir(), ".repoxrc.json");

function askLine(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function readCliAuth() {
  try {
    const raw = await fs.readFile(RC_PATH, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function loginCli(identifierArg, passwordArg, apiUrlArg) {
  try {
    const apiUrl = (apiUrlArg || DEFAULT_API_URL).replace(/\/+$/, "");
    const identifier =
      identifierArg || (await askLine("Username or Email: "));
    const password =
      passwordArg || (await askLine("Password: "));

    if (!identifier || !password) {
      console.error("Username/email and password are required.");
      return;
    }

    const res = await fetch(`${apiUrl}/users/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, password }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`Login failed: ${data.message || res.statusText}`);
      return;
    }

    await fs.writeFile(
      RC_PATH,
      JSON.stringify(
        {
          apiUrl,
          token: data.token,
          user: {
            _id: data.user._id,
            username: data.user.username,
            email: data.user.email,
          },
        },
        null,
        2
      )
    );

    console.log(`Logged in as ${data.user.username} (${apiUrl})`);
  } catch (err) {
    console.error("Login error:", err.message || err);
  }
}

async function logoutCli() {
  try {
    await fs.rm(RC_PATH, { force: true });
    console.log("Logged out of RepoX CLI.");
  } catch (err) {
    console.error("Logout error:", err.message || err);
  }
}

module.exports = {
  loginCli,
  logoutCli,
  readCliAuth,
  DEFAULT_API_URL,
};
