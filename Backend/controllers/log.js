const fs = require("fs").promises;
const path = require("path");

const METADATA_FILES = ["commit.json", "commit", "commits"];

async function readCommitMetadata(commitDir, commitId) {
  for (const name of METADATA_FILES) {
    const metaPath = path.join(commitDir, name);
    try {
      const raw = await fs.readFile(metaPath, "utf8");
      const parsed = JSON.parse(raw);
      return {
        id: parsed.id || commitId,
        message: parsed.message || "(no message)",
        date: parsed.date || null,
        files: Array.isArray(parsed.files) ? parsed.files : null,
      };
    } catch {
      // Try next metadata filename
    }
  }
  return { id: commitId, message: "(metadata unavailable)", date: null, files: null };
}

async function listCommitFiles(dirPath, baseDir = dirPath, files = []) {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (METADATA_FILES.includes(entry.name)) {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      await listCommitFiles(fullPath, baseDir, files);
    } else {
      files.push(path.relative(baseDir, fullPath).replace(/\\/g, "/"));
    }
  }
  return files;
}

async function log() {
  const commitsPath = path.join(process.cwd(), ".git", "commits");

  try {
    try {
      await fs.access(commitsPath);
    } catch {
      console.error("Not a RepoX repository or no commits directory found.");
      return;
    }

    const entries = await fs.readdir(commitsPath, { withFileTypes: true });
    const commits = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }
      const commitDir = path.join(commitsPath, entry.name);
      const meta = await readCommitMetadata(commitDir, entry.name);
      if (!meta.files) {
        meta.files = await listCommitFiles(commitDir);
      }
      commits.push(meta);
    }

    commits.sort((a, b) => {
      const ta = a.date ? new Date(a.date).getTime() : 0;
      const tb = b.date ? new Date(b.date).getTime() : 0;
      return tb - ta;
    });

    if (commits.length === 0) {
      console.log("No commits yet.");
      return;
    }

    for (const c of commits) {
      console.log(`commit ${c.id}`);
      if (c.date) {
        console.log(`Date:   ${c.date}`);
      }
      console.log(`Message: ${c.message}`);
      console.log(`Files:  ${c.files.join(", ") || "(none)"}`);
      console.log("");
    }
  } catch (err) {
    console.error("Error reading commit log:", err.message || err);
  }
}

module.exports = { log, readCommitMetadata, listCommitFiles };
