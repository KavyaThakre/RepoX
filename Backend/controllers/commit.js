const fs = require("fs").promises;
const path = require("path");
const { v4: uuidv4 } = require("uuid");

async function copyDirRecursive(srcDir, destDir, relBase = "", collected = []) {
  const entries = await fs.readdir(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    const relPath = relBase ? path.join(relBase, entry.name) : entry.name;

    if (entry.isDirectory()) {
      await fs.mkdir(destPath, { recursive: true });
      await copyDirRecursive(srcPath, destPath, relPath, collected);
    } else {
      await fs.mkdir(path.dirname(destPath), { recursive: true });
      await fs.copyFile(srcPath, destPath);
      collected.push(relPath.replace(/\\/g, "/"));
    }
  }
  return collected;
}

async function clearStaging(stagePath) {
  const entries = await fs.readdir(stagePath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(stagePath, entry.name);
    await fs.rm(fullPath, { recursive: true, force: true });
  }
}

async function commit(message) {
  const repoPath = path.resolve(process.cwd(), ".git");
  const stagePath = path.join(repoPath, "staging");
  const commitPath = path.join(repoPath, "commits");

  try {
    try {
      await fs.access(stagePath);
    } catch {
      console.log("Nothing to commit (staging area is empty).");
      return;
    }

    const stagedEntries = await fs.readdir(stagePath);
    if (stagedEntries.length === 0) {
      console.log("Nothing to commit (staging area is empty).");
      return;
    }

    const commitId = uuidv4();
    const commitDir = path.join(commitPath, commitId);
    await fs.mkdir(commitDir, { recursive: true });

    const files = await copyDirRecursive(stagePath, commitDir);
    const metadata = {
      id: commitId,
      message,
      date: new Date().toISOString(),
      files,
    };

    await fs.writeFile(
      path.join(commitDir, "commit.json"),
      JSON.stringify(metadata, null, 2)
    );

    await clearStaging(stagePath);
    console.log(`Commit ${commitId} created: "${message}" (${files.length} file(s))`);
  } catch (err) {
    console.error("Error in commit:", err.message || err);
  }
}

module.exports = { commit };
