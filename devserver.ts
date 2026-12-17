import fs from "node:fs/promises";
import path from "node:path";
import { execSync } from "node:child_process";
import http from "node:http";
import { rspack } from "@rspack/core";
import { createServer } from "vite";
import { server as wisp } from "@mercuryworkshop/wisp-js/server";
import {
	normalizeWebsocketUrl,
	warnOnUrlEscape,
	runRspack,
} from "./devlib.ts";
import rspackConfig from "./rspack.config.ts";

function safeGit(cmd: string, fallback: string): string {
	try {
		return execSync(cmd, { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).replace(
			/\r?\n|\r/g,
			""
		);
	} catch {
		return fallback;
	}
}

const commit = safeGit("git rev-parse --short HEAD", "local");
const branch = safeGit("git rev-parse --abbrev-ref HEAD", "main");
const packagejson = JSON.parse(await fs.readFile("./package.json", "utf-8"));
const version = packagejson.version;

const PORT = Number(process.env.PORT || process.env.DEMO_PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const isProd = process.argv.includes("--prod");

if (process.env.VITE_WISP_URL) {
	process.env.VITE_WISP_URL = normalizeWebsocketUrl(process.env.VITE_WISP_URL);
}

const demoBundles = rspackConfig.filter((cfg) =>
	[
		"scramjet-iife",
		"scramjet-iife-bundled",
		"scramjet-esmodule",
		"scramjet-esmodule-bundled",
		"scramjet-controller",
		"scramjet-utils-iife",
		"scramjet-utils-esmodule",
	].includes(cfg.name ?? "")
);

async function runRspackOnce(configs: typeof rspackConfig) {
	const compiler = rspack(configs);
	const stats: any = await new Promise((resolve, reject) => {
		compiler.run((err, result) => {
			compiler.close((closeErr) => {
				if (err) reject(err);
				else if (closeErr) reject(closeErr);
				else resolve(result);
			});
		});
	});
	const list: any[] = Array.isArray(stats?.stats) ? stats.stats : [stats];
	for (const stat of list) {
		if (stat.hasErrors()) {
			console.error(stat.toString({ preset: "errors-only", colors: false }));
		}
	}
}

wisp.options.allow_private_ips = true;
wisp.options.allow_loopback_ips = true;

if (isProd) {
	const distDir = path.resolve("./packages/demo/dist");
	const mimeTypes: Record<string, string> = {
		".html": "text/html; charset=utf-8",
		".js": "text/javascript; charset=utf-8",
		".mjs": "text/javascript; charset=utf-8",
		".css": "text/css; charset=utf-8",
		".json": "application/json; charset=utf-8",
		".png": "image/png",
		".svg": "image/svg+xml",
		".wasm": "application/wasm",
		".map": "application/json",
		".ttf": "font/ttf",
		".woff": "font/woff",
		".woff2": "font/woff2",
	};

	const httpServer = http.createServer(async (req, res) => {
		const urlPath = decodeURIComponent((req.url ?? "/").split("?")[0]);
		let filePath = path.join(distDir, urlPath === "/" ? "index.html" : urlPath);
		try {
			const stat = await fs.stat(filePath);
			if (stat.isDirectory()) {
				filePath = path.join(filePath, "index.html");
			}
			const data = await fs.readFile(filePath);
			const ext = path.extname(filePath).toLowerCase();
			res.writeHead(200, {
				"Content-Type": mimeTypes[ext] || "application/octet-stream",
			});
			res.end(data);
		} catch {
			try {
				const fallback = await fs.readFile(path.join(distDir, "index.html"));
				res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
				res.end(fallback);
			} catch {
				res.writeHead(404);
				res.end("Not Found");
			}
		}
	});

	httpServer.on("upgrade", (req, socket, head) => {
		wisp.routeRequest(req, socket, head);
	});

	httpServer.listen(PORT, HOST, () => {
		console.log(`Scramjet server listening on http://${HOST}:${PORT}/ [${branch} ${commit} ${version}]`);
	});
} else {
	console.log("Building Scramjet core, controller, and utils bundles...");
	await runRspackOnce(demoBundles);

	const vite = await createServer({
		configFile: "./packages/demo/vite.config.ts",
		root: "./packages/demo",
		server: {
			middlewareMode: true,
			hmr: false,
			allowedHosts: true,
		},
	});

	warnOnUrlEscape(vite);

	const httpServer = http.createServer((req, res) => {
		vite.middlewares(req, res);
	});

	httpServer.on("upgrade", (req, socket, head) => {
		wisp.routeRequest(req, socket, head);
	});

	httpServer.listen(PORT, HOST, () => {
		console.log(
			`Scramjet dev server listening on http://${HOST}:${PORT}/ (Wisp at /wisp/) [${branch} ${commit} scramjet/${version}]`
		);
	});

	runRspack(demoBundles);
}
