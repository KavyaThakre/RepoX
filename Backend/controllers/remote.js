const fs = require("fs").promises;
const path = require("path");
const { readCliAuth, DEFAULT_API_URL } = require("./cliAuth");

async function readRepoConfig(cwd = process.cwd()) {
  const configPath = path.join(cwd, ".git", "commits", "config.json");
  try {
    const raw = await fs.readFile(configPath, "utf8");
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function writeRepoConfig(config, cwd = process.cwd()) {
  const commitsPath = path.join(cwd, ".git", "commits");
  await fs.mkdir(commitsPath, { recursive: true });
  await fs.writeFile(
    path.join(commitsPath, "config.json"),
    JSON.stringify(config, null, 2)
  );
}

async function linkRemote(target) {
  const cwd = process.cwd();
  const repoDir = path.join(cwd, ".git");

  try {
    try {
      await fs.access(repoDir);
    } catch {
      console.error("Not a RepoX repository. Run `repox init` first.");
      return;
    }

    const auth = await readCliAuth();
    if (!auth || !auth.token || !auth.user?._id) {
      console.error("Not logged in. Run `repox login` first.");
      return;
    }

    const apiUrl = (auth.apiUrl || DEFAULT_API_URL).replace(/\/+$/, "");
    const res = await fetch(`${apiUrl}/repos/user/${auth.user._id}`, {
      headers: { Authorization: `Bearer ${auth.token}` },
    });

    const repos = await res.json().catch(() => []);
    if (!res.ok) {
      console.error(`Failed to fetch your repositories: ${repos.message || res.status}`);
      return;
    }

    const matched = repos.find(
      (r) => r._id === target || r.name.toLowerCase() === target.toLowerCase()
    );

    if (!matched) {
      console.error(`Repository "${target}" not found under ${auth.user.username}.`);
      if (repos.length > 0) {
        console.log("Your repositories:", repos.map((r) => r.name).join(", "));
      }
      return;
    }

    const current = await readRepoConfig(cwd);
    const updated = {
      ...current,
      bucket: current.bucket || process.env.S3_BUCKET || "s3",
      repoId: matched._id,
      repoName: matched.name,
      owner: auth.user.username,
      apiUrl,
    };

    await writeRepoConfig(updated, cwd);
    console.log(`Linked local repo to ${auth.user.username}/${matched.name} (${matched._id})`);
  } catch (err) {
    console.error("Error linking remote:", err.message || err);
  }
}

module.exports = { linkRemote, readRepoConfig, writeRepoConfig };
