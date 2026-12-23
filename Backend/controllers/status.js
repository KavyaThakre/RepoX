const fs = require("fs").promises;
const path = require("path");

async function walkRelFiles(dirPath, baseDir = dirPath, ignores = new Set(), list = []) {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (ignores.has(entry.name)) {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      await walkRelFiles(fullPath, baseDir, ignores, list);
    } else {
      list.push(path.relative(baseDir, fullPath).replace(/\\/g, "/"));
    }
  }
  return list;
}

async function status() {
  const cwd = process.cwd();
  const repoPath = path.join(cwd, ".git");
  const stagingPath = path.join(repoPath, "staging");

  try {
    try {
      await fs.access(repoPath);
    } catch {
      console.error("Not a RepoX repository. Run `node index.js init` first.");
      return;
    }

    let stagedFiles = [];
    try {
      stagedFiles = await walkRelFiles(stagingPath);
    } catch {
      stagedFiles = [];
    }

    const workingFiles = await walkRelFiles(
      cwd,
      cwd,
      new Set([".git", "node_modules", ".env"])
    );
    const stagedSet = new Set(stagedFiles);
    const unstagedFiles = workingFiles.filter((f) => !stagedSet.has(f));

    console.log("=== Staged files ===");
    if (stagedFiles.length === 0) {
      console.log("  (none)");
    } else {
      stagedFiles.forEach((f) => console.log(`  + ${f}`));
    }

    console.log("\n=== Unstaged working tree files ===");
    if (unstagedFiles.length === 0) {
      console.log("  (none)");
    } else {
      unstagedFiles.forEach((f) => console.log(`  ? ${f}`));
    }
  } catch (err) {
    console.error("Error checking status:", err.message || err);
  }
}

module.exports = { status };
