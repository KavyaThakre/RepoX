const path = require("path");
const fs = require("fs").promises;

const DEFAULT_IGNORES = new Set([".git", "node_modules", ".env"]);

async function loadGitIgnore(cwd) {
  const ignores = new Set(DEFAULT_IGNORES);
  try {
    const raw = await fs.readFile(path.join(cwd, ".gitignore"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith("#")) {
        ignores.add(trimmed.replace(/\/+$/, ""));
      }
    }
  } catch {
    // No .gitignore present
  }
  return ignores;
}

async function copyEntryToStaging(srcPath, cwd, stagingPath, ignores, addedFiles) {
  const relPath = path.relative(cwd, srcPath);
  const parts = relPath.split(path.sep);
  if (parts.some((part) => ignores.has(part))) {
    return;
  }

  const stats = await fs.stat(srcPath);
  if (stats.isDirectory()) {
    const entries = await fs.readdir(srcPath);
    for (const entry of entries) {
      await copyEntryToStaging(
        path.join(srcPath, entry),
        cwd,
        stagingPath,
        ignores,
        addedFiles
      );
    }
    return;
  }

  const destPath = path.join(stagingPath, relPath);
  await fs.mkdir(path.dirname(destPath), { recursive: true });
  await fs.copyFile(srcPath, destPath);
  addedFiles.push(relPath);
}

async function add(filePath) {
  const cwd = process.cwd();
  const repoPath = path.resolve(cwd, ".git");
  const stagingPath = path.join(repoPath, "staging");

  try {
    try {
      await fs.access(repoPath);
    } catch {
      console.error("Not a RepoX repository. Run `node index.js init` first.");
      return;
    }

    await fs.mkdir(stagingPath, { recursive: true });
    const ignores = await loadGitIgnore(cwd);
    const targetPath = path.resolve(cwd, filePath);

    try {
      await fs.access(targetPath);
    } catch {
      console.error(`Path does not exist: ${filePath}`);
      return;
    }

    const addedFiles = [];
    if (filePath === ".") {
      const entries = await fs.readdir(cwd);
      for (const entry of entries) {
        await copyEntryToStaging(
          path.join(cwd, entry),
          cwd,
          stagingPath,
          ignores,
          addedFiles
        );
      }
    } else {
      await copyEntryToStaging(targetPath, cwd, stagingPath, ignores, addedFiles);
    }

    if (addedFiles.length === 0) {
      console.log("No files staged.");
    } else {
      for (const file of addedFiles) {
        console.log(`Staged: ${file}`);
      }
    }
  } catch (err) {
    console.error("Error adding file(s):", err.message || err);
  }
}

module.exports = { add };
