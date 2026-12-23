const fs = require("fs").promises;
const path = require("path");
const { readCliAuth } = require("./cliAuth");
const { readRepoConfig } = require("./remote");
const { readCommitMetadata, listCommitFiles } = require("./log");

async function walkFiles(dirPath, baseDir = dirPath, list = []) {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      await walkFiles(fullPath, baseDir, list);
    } else {
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, "/");
      list.push({ fullPath, relPath });
    }
  }
  return list;
}

async function push() {
  const cwd = process.cwd();
  const repoPath = path.join(cwd, ".git");
  const commitsPath = path.join(repoPath, "commits");

  try {
    try {
      await fs.access(commitsPath);
    } catch {
      console.error("No commits directory found. Initialize and commit first.");
      return;
    }

    const repoConfig = await readRepoConfig(cwd);
    const auth = await readCliAuth();
    const commitDirs = await fs.readdir(commitsPath);
    const commitPayloads = [];

    // 1. Upload to AWS S3 (if credentials are configured)
    let uploadedCount = 0;
    const hasAws = Boolean(
      process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
    );
    const s3Cfg = hasAws ? require("../config/aws-config") : null;
    const s3Prefix = repoConfig.repoId
      ? `repos/${repoConfig.repoId}/commits`
      : "commits";

    for (const commitDir of commitDirs) {
      const commitPath = path.join(commitsPath, commitDir);
      const stats = await fs.stat(commitPath);
      if (!stats.isDirectory()) continue;

      if (s3Cfg) {
        const files = await walkFiles(commitPath);
        for (const { fullPath, relPath } of files) {
          const fileContent = await fs.readFile(fullPath);
          await s3Cfg.s3
            .upload({
              Bucket: s3Cfg.S3_BUCKET,
              Key: `${s3Prefix}/${commitDir}/${relPath}`,
              Body: fileContent,
            })
            .promise();
          uploadedCount++;
        }
      }

      // Collect commit payload for live web push
      const meta = await readCommitMetadata(commitPath, commitDir);
      const relFiles = await listCommitFiles(commitPath);
      const loadedFiles = [];
      for (const rel of relFiles) {
        const content = await fs.readFile(path.join(commitPath, rel), "utf8");
        loadedFiles.push({ path: rel, content });
      }
      commitPayloads.push({
        commitId: meta.id,
        message: meta.message,
        author: auth?.user?.username || "cli",
        date: meta.date || new Date().toISOString(),
        files: loadedFiles,
      });
    }

    if (s3Cfg) {
      console.log(`S3 sync complete (${uploadedCount} file(s) uploaded to ${s3Cfg.S3_BUCKET})`);
    }

    // 2. Push directly to live RepoX Web API (like git push -> GitHub)
    if (auth?.token && repoConfig.repoId) {
      const apiUrl = (repoConfig.apiUrl || auth.apiUrl).replace(/\/+$/, "");
      const res = await fetch(`${apiUrl}/repos/${repoConfig.repoId}/push-commits`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${auth.token}`,
        },
        body: JSON.stringify({ commits: commitPayloads }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.error(`Web push failed: ${data.message || res.statusText}`);
      } else if (data.pushedCount === 0) {
        console.log(
          `Everything up-to-date on web repository ${repoConfig.owner}/${repoConfig.repoName}.`
        );
      } else {
        console.log(
          `Pushed ${data.pushedCount} new commit(s) to web repository ${repoConfig.owner}/${repoConfig.repoName}!`
        );
      }
    } else if (!auth?.token) {
      console.log("Tip: Run `repox login` and `repox remote <repoName>` so `repox push` also updates the web app.");
    } else {
      console.log("Tip: Run `repox remote <repoName>` to link this folder to a web repository.");
    }
  } catch (err) {
    console.error("Error pushing commits:", err.message || err);
  }
}

module.exports = { push };
