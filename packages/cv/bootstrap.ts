import { promises as fs } from "node:fs";
import { join } from "node:path";
import { c, CvError, log } from "./log.ts";
import { exec, which } from "./proc.ts";

async function mtime(p: string): Promise<number> {
	try {
		return (await fs.stat(p)).mtimeMs;
	} catch {
		return -1;
	}
}

async function workspaceDirs(_root: string): Promise<string[]> {
	return [];
}

/** Run `npm install` when node_modules is missing. */
export async function ensureInstalled(root: string): Promise<boolean> {
	const marker = join(root, "node_modules");
	const installedAt = await mtime(marker);
	if (installedAt >= 0) return false;

	if (!which("npm")) {
		throw new CvError("npm is required");
	}
	log.info(`${c.magenta("npm install")} ${c.dim("(no node_modules yet)")}`);
	await exec("npm", ["install"], { cwd: root, inherit: true });
	return true;
}

/** Keep the repo's pre-commit hook pointing at cv's formatter. */
export async function ensureGitHook(root: string): Promise<void> {
	if (process.env.CI) return;
	const gitDir = join(root, ".git");
	try {
		if (!(await fs.stat(gitDir)).isDirectory()) return;
	} catch {
		return;
	}
	const hook = join(gitDir, "hooks", "pre-commit");
	const content =
		"#!/bin/sh\n./cv format --no-install\ngit update-index --again\n";
	try {
		if ((await fs.readFile(hook, "utf-8")) === content) return;
	} catch {}
	try {
		await fs.mkdir(join(gitDir, "hooks"), { recursive: true });
		await fs.writeFile(hook, content, { mode: 0o755 });
	} catch {}
}
