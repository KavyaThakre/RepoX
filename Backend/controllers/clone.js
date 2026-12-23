const fs = require("fs").promises;
const path = require("path");
const { readCliAuth, DEFAULT_API_URL } = require("./cliAuth");
const { writeRepoConfig } = require("./remote");

async function resolveTargetRepo(target, apiUrl, headers) {
  if (/^[a-f\d]{24}$/i.test(target)) {
    const res = await fetch(`${apiUrl}/repos/${target}`, { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Repository not found");
    return data;
  }

  const res = await fetch(`${apiUrl}/repos`, { headers });
  const list = await res.json().catch(() => []);
  if (!res.ok) throw new Error(list.message || "Failed to list repositories");

  let matched = null;
  if (target.includes("/")) {
    const [ownerPart, namePart] = target.split("/", 2);
    matched = list.find(
      (r) =>
        r.name.toLowerCase() === namePart.toLowerCase() &&
        r.owner?.username?.toLowerCase() === ownerPart.toLowerCase()
    );
  } else {
    matched = list.find((r) => r.name.toLowerCase() === target.toLowerCase());
  }

  if (!matched) {
    throw new Error(`Repository "${target}" not found or is private.`);
  }

  const detailRes = await fetch(`${apiUrl}/repos/${matched._id}`, { headers });
  const detail = await detailRes.json().catch(() => ({}));
  if (!detailRes.ok) throw new Error(detail.message || "Failed to fetch repository");
  return detail;
}

async function cloneRepo(target, dirArg) {
  try {
    const auth = await readCliAuth();
    const apiUrl = ((auth && auth.apiUrl) || DEFAULT_API_URL).replace(/\/+$/, "");
    const headers = auth?.token ? { Authorization: `Bearer ${auth.token}` } : {};

    const repo = await resolveTargetRepo(target, apiUrl, headers);
    const folderName = dirArg || repo.name;
    const destRoot = path.resolve(process.cwd(), folderName);

    try {
      const existing = await fs.readdir(destRoot);
      if (existing.length > 0) {
        console.error(`Destination directory "${folderName}" already exists and is not empty.`);
        return;
      }
    } catch {
      // Directory doesn't exist yet
    }

    await fs.mkdir(destRoot, { recursive: true });
    await fs.mkdir(path.join(destRoot, ".git", "staging"), { recursive: true });
    await fs.mkdir(path.join(destRoot, ".git", "commits"), { recursive: true });

    const files = repo.content || [];
    for (const file of files) {
      const cleanRel = String(file.path || "").replace(/^\/+/, "");
      if (!cleanRel) continue;
      const outPath = path.join(destRoot, cleanRel);
      await fs.mkdir(path.dirname(outPath), { recursive: true });
      await fs.writeFile(outPath, file.content || "", "utf8");
    }

    for (const c of repo.commits || []) {
      const cDir = path.join(destRoot, ".git", "commits", c.commitId);
      await fs.mkdir(cDir, { recursive: true });
      const fileNames = [];
      for (const f of c.files || []) {
        const cleanRel = String(f.path || "").replace(/^\/+/, "");
        if (!cleanRel) continue;
        const fPath = path.join(cDir, cleanRel);
        await fs.mkdir(path.dirname(fPath), { recursive: true });
        await fs.writeFile(fPath, f.content || "", "utf8");
        fileNames.push(cleanRel.replace(/\\/g, "/"));
      }
      await fs.writeFile(
        path.join(cDir, "commit.json"),
        JSON.stringify(
          {
            id: c.commitId,
            message: c.message,
            date: c.date,
            files: fileNames,
          },
          null,
          2
        )
      );
    }

    await writeRepoConfig(
      {
        bucket: process.env.S3_BUCKET || "s3",
        repoId: repo._id,
        repoName: repo.name,
        owner: repo.owner?.username || "unknown",
        apiUrl,
      },
      destRoot
    );

    console.log(
      `Cloned ${repo.owner?.username || "user"}/${repo.name} into ./${folderName} (${files.length} file(s), ${(repo.commits || []).length} commit(s))`
    );
  } catch (err) {
    console.error("Clone failed:", err.message || err);
  }
}

module.exports = { cloneRepo };
