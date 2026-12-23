const fs = require("fs").promises;
const path = require("path");

const METADATA_FILES = new Set(["commit", "commits", "commit.json"]);

async function restoreDirRecursive(srcDir, destDir, restored = []) {
  const entries = await fs.readdir(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (METADATA_FILES.has(entry.name)) {
      continue;
    }

    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);

    if (entry.isDirectory()) {
      await fs.mkdir(destPath, { recursive: true });
      await restoreDirRecursive(srcPath, destPath, restored);
    } else {
      await fs.mkdir(path.dirname(destPath), { recursive: true });
      await fs.copyFile(srcPath, destPath);
      restored.push(destPath);
    }
  }
  return restored;
}

async function revert(commitId) {
  const repoPath = path.join(process.cwd(), ".git");
  const commitPath = path.join(repoPath, "commits");
  const commitDir = path.join(commitPath, commitId);

  try {
    try {
      await fs.access(commitDir);
    } catch {
      console.error(`Commit ${commitId} not found.`);
      return;
    }

    const parentDir = path.join(repoPath, "..");
    const restored = await restoreDirRecursive(commitDir, parentDir);
    console.log(
      `Commit ${commitId} reverted successfully (${restored.length} file(s) restored)`
    );
  } catch (err) {
    console.error("Unable to revert:", err.message || err);
  }
}

module.exports = { revert };
